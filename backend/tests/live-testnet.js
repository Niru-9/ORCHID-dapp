// Opt-in, disposable Stellar Testnet accounts. No local wallet secrets or Redis.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const S = require('@stellar/stellar-sdk');
const rpc = new S.rpc.Server('https://soroban-testnet.stellar.org');
const network = S.Networks.TESTNET;
const token = S.Asset.native().contractId(network);
const escrow = 'CDHKURQV7T4AWP2O5RSAG7BNU7PG7JG5K2XLMIHSJPH4NEMJ7HVWAWTI';
const pool = 'CDRHK4ODEDWHK64XMPLUVH6DWS7A3KNNDIQDZFANKPSXEHV2C54AT4PE';
process.env.SOROBAN_RPC_URL='https://soroban-testnet.stellar.org';
process.env.ESCROW_CONTRACT_ID=escrow;
const soroban = require('../soroban');
const val = (v,type='u64')=>S.nativeToScVal(v,{type});
const addr = a=>new S.Address(a).toScVal();
const out = (tag,data)=>console.log(tag,JSON.stringify(data,(_,v)=>typeof v==='bigint'?v.toString():v));
const pause = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const [payer,seller,...panel]=Array.from({length:5},()=>S.Keypair.random());
const buyer=payer.publicKey();
function build(account,ops) {
  const b = new S.TransactionBuilder(account,{fee:'1000',networkPassphrase:network});
  ops.forEach(op=>b.addOperation(op));
  return b.setTimeout(120).build();
}
async function submit(tx,key,name) {
  assert.equal(tx.source,key.publicKey());
  assert.ok(Number(tx.fee)<250000000);
  tx.sign(key);
  const hash=tx.hash().toString('hex');
  const result=await rpc.sendTransaction(tx);
  out(name,{hash,status:result.status});
  assert.ok(['PENDING','DUPLICATE'].includes(result.status));
  for(let i=0;i<50;i++){
    await pause(1700);
    const receipt=await rpc.getTransaction(hash);
    if(receipt.status==='NOT_FOUND') continue;
    assert.equal(receipt.status,'SUCCESS');
    out(name,{ledger:receipt.ledger,fee:receipt.resultXdr.feeCharged().toString()});
    return {hash,receipt};
  }
  throw Error('Confirmation timeout '+hash);
}
async function simulate(id,method,args=[],key=null) {
  const source=key?await rpc.getAccount(key.publicKey()):new S.Account(buyer,'0');
  const tx=build(source,[new S.Contract(id).call(method,...args)]);
  const sim=await rpc.simulateTransaction(tx);
  if(sim.error) throw Error(method+' '+sim.error.slice(0,280));
  if(!sim.result || sim.restorePreamble) throw Error(method+' requires restoration or has no result');
  const resources=sim.transactionData.build().resources();
  out('simulation',{method,ledger:sim.latestLedger,instructions:resources.instructions(),
    writes:resources.footprint().readWrite().length,reads:resources.footprint().readOnly().length,
    readBytes:resources.diskReadBytes(),writeBytes:resources.writeBytes(),resourceFee:sim.minResourceFee});
  return {tx,sim,result:S.scValToNative(sim.result.retval)};
}
async function write(key,method,args) {
  const {tx,sim}=await simulate(escrow,method,args,key);
  return submit(S.rpc.assembleTransaction(tx,sim).build(),key,method);
}
const balance=async a=>(await simulate(token,'balance',[addr(a)])).result;
async function main() {
  if(!process.argv.includes('--funded-testnet')) throw Error('Use --funded-testnet explicitly');
  assert.equal((await rpc.getNetwork()).passphrase,network);
  for (const [id,hash] of [[escrow,'cdf25d8ae2cb8b36d6702482a952777294745ad7c747b9bb542bd705a63393c3'],[pool,'ff0ce6d05bed7c61ad453bdbb57b099f3d5155d8d6ca05a7a1e0e718e4d3ac62']]) {
    assert.equal(createHash('sha256').update(await rpc.getContractWasmByContractId(id)).digest('hex'),hash);
  }
  const stats=(await simulate(pool,'get_pool_stats')).result;
  const held=await balance(pool);
  out('pool',{stats,held,residual:held-stats.total_supplied+stats.total_borrowed});
  const before=await balance(escrow);
  const fee=BigInt((await simulate(escrow,'get_fee_bps')).result);
  out('escrow',{before,fee});
  await rpc.requestAirdrop(buyer,'https://friendbot.stellar.org/');
  out('funded',{buyer,balance:await balance(buyer)});
  await simulate(pool,'deposit',[addr(buyer),val(10000000n,'i128')],payer);
  await simulate(pool,'deposit_collateral',[addr(buyer),val(10000000n,'i128')],payer);
  await submit(build(await rpc.getAccount(buyer),[seller,...panel].map(k=>S.Operation.createAccount({
    destination:k.publicKey(),startingBalance:'40'
  }))),payer,'test-accounts');
  const amount=10000000n;
  const start=await balance(seller.publicKey());
  const ledger=await rpc.getLatestLedger();
  const deadline=BigInt(ledger.closeTime)+86400n;
  const creation=await write(payer,'create_escrow',[addr(buyer),addr(seller.publicKey()),
    S.xdr.ScVal.scvVec(panel.map(k=>addr(k.publicKey()))),addr(token),val(amount,'i128'),val(deadline),val(3600n)]);
  const id=S.scValToNative(creation.receipt.returnValue);
  out('escrow-created',{id});
  const state=(await simulate(escrow,'get_escrow',[val(id)])).result;
  assert.equal(state.buyer,buyer);
  assert.equal(state.seller,seller.publicKey());
  assert.equal(state.amount,amount);
  assert.deepEqual(state.arbitrators,panel.map(k=>k.publicKey()));
  await write(payer,'dispute',[val(id),addr(buyer)]);
  const decision=S.xdr.ScVal.scvVec([S.xdr.ScVal.scvSymbol('Release')]);
  for (const arb of panel.slice(0,2)) await write(arb,'vote',[val(id),addr(arb.publicKey()),decision]);
  const votes=(await simulate(escrow,'get_votes',[val(id)])).result;
  out('votes',votes);
  const {hash}=await write(payer,'finalize',[val(id)]);
  const proof=await soroban.resolutionReceipt(Number(id),buyer,hash);
  out('verified',proof);
  assert.equal(proof?.outcome,'release');
  const paid=(await balance(seller.publicKey()))-start;
  const retained=(await balance(escrow))-before;
  out('reconciliation',{paid,retained,fee:amount*fee/10000n});
  assert.equal(paid,amount-amount*fee/10000n);
  assert.equal(retained,1000000n);
}
main().catch(err=>{console.error(err.message);process.exitCode=1});
