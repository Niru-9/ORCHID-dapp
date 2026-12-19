const {Address, Networks, StrKey, TransactionBuilder, scValToNative} = require('@stellar/stellar-sdk');

// A successful direct invocation is already authorized by Stellar. Relayers may
// report a hash, but only the source of the inner operation receives credit.
function matchResolution(receipt, hash, contract, id, caller) {
  if (receipt.status !== 'SUCCESS') return null;
  const outer = TransactionBuilder.fromXDR(receipt.envelopeXdr, Networks.TESTNET);
  if (outer.hash().toString('hex') !== hash) return null;
  const tx = outer.innerTransaction ?? outer;
  if (tx.operations.length !== 1) return null;
  const op = tx.operations[0];
  if ((op.source ?? tx.source) !== caller || op.type !== 'invokeHostFunction' ||
      op.func.switch().name !== 'hostFunctionTypeInvokeContract') return null;
  const call = op.func.invokeContract();
  if (Address.fromScAddress(call.contractAddress()).toString() !== contract) return null;
  const method = call.functionName().toString();
  const args = call.args();
  const modular = method === 'resolve_dispute';
  if (!modular && method !== 'finalize' && method !== 'force_finalize') return null;
  if (args.length !== (modular ? 2 : 1) || args.at(-1).switch().name !== 'scvU64' ||
      scValToNative(args.at(-1)) !== BigInt(id)) return null;
  if (modular && (args[0].switch().name !== 'scvAddress' || scValToNative(args[0]) !== caller)) return null;

  const events = receipt.events?.contractEventsXdr?.[0] ?? [];
  for (const event of events) {
    if (event.type().name !== 'contract' || !event.contractId() ||
        StrKey.encodeContract(event.contractId()) !== contract) continue;
    const fields = event.body().v0().topics();
    if (fields.length !== 2 || fields[0].switch().name !== 'scvSymbol' ||
        fields[1].switch().name !== 'scvU64' || scValToNative(fields[1]) !== BigInt(id)) continue;
    const topic = scValToNative(fields[0]);
    const value = scValToNative(event.body().v0().data());
    let outcome;
    if (modular && topic === 'dispute_resolved' && Array.isArray(value) && value.length === 4) {
      outcome = value[0];
    } else if (value === BigInt(id)) {
      if (method === 'finalize' && topic === 'arbitrated_release') outcome = 'release';
      if (method === 'finalize' && topic === 'arbitrated_refund') outcome = 'refund';
      if (method === 'force_finalize' && topic === 'force_finalized') outcome = 'refund';
    }
    if (outcome === 'release' || outcome === 'refund') {
      return {tx_hash:hash, contract, ledger:receipt.ledger, escrow_id:id, resolved_by:caller, method, outcome};
    }
  }
  return null;
}

// Read and validate before the first write. Never expire the credit marker.
const creditScript = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
local stats = cjson.decode(redis.call('GET', KEYS[2]) or ARGV[2])
local receipt = cjson.decode(ARGV[1])
local bond = cjson.decode(redis.call('GET', KEYS[3]) or '{}')
stats.successful_resolutions = (stats.successful_resolutions or 0) + 1
if bond.escrow_id == receipt.escrow_id then
  bond.bond_reserved = false
  bond.intent_active = false
  bond.released_at = receipt.resolved_at
  bond.bond_lost = math.max(0, (bond.bond_lost or 0) - 1)
  redis.call('SET', KEYS[3], cjson.encode(bond), 'EX', 604800)
end
redis.call('SET', KEYS[2], cjson.encode(stats), 'EX', 2592000)
redis.call('SET', KEYS[1], ARGV[1])
redis.call('DEL', KEYS[4], KEYS[5], KEYS[6])
return 1`;
async function credit(redis, keys, receipt) {
  const initial = {total_intents:0,successful_resolutions:0,failed_resolutions:0,abandoned_intents:0,last_intent_timestamp:0};
  return redis.eval(creditScript, keys, [JSON.stringify({...receipt,resolved_at:Date.now()}),JSON.stringify(initial)]);
}
module.exports = {matchResolution, credit};
