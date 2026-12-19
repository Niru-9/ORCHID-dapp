/**
 * Soroban Contract Integration (Backend)
 * ────────────────────────────────────────
 * Read-only contract queries used by the backend to verify on-chain escrow state.
 * The backend never signs or submits transactions — it only reads.
 *
 * Used for:
 *  - Confirming an escrow has been resolved before updating Redis
 *  - Checking transaction receipts and panel membership
 */

const StellarSdk = require('@stellar/stellar-sdk');
const { Account, Contract, TransactionBuilder, Networks, BASE_FEE, nativeToScVal, scValToNative } = StellarSdk;

// Soroban RPC endpoint — the gateway for smart contract reads on Stellar
const SOROBAN_RPC_URL = process.env.SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';
const ESCROW_CONTRACT_ID = process.env.ESCROW_CONTRACT_ID;
const NETWORK_PASSPHRASE = Networks.TESTNET;

// Connect to the Soroban RPC node — all contract reads go through here
const simulationSource = () => new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF', '0');
function terminalStatus(value) {
  return ['Released','AutoReleased','Refunded','Cancelled'].includes(Array.isArray(value) ? value[0] : value);
}
const server = new StellarSdk.rpc.Server(SOROBAN_RPC_URL);

/**
 * getEscrowState — reads the full state of an escrow from the contract.
 * This is a simulation (read-only) — no gas cost, no signing required.
 *
 * @param {number} escrowId - on-chain escrow ID to query
 * @returns {{ success, resolved?, status?, escrow?, error? }}
 */
async function getEscrowState(escrowId) {
  try {
    // Reference the deployed escrow contract by its on-chain address
    const contract = new Contract(ESCROW_CONTRACT_ID);

    // Convert the JS number to a Soroban-compatible u64 ScVal
    const escrowIdScVal = nativeToScVal(escrowId, { type: 'u64' });

    const sourceAccount = simulationSource();
    // Build a transaction that calls `get_escrow` on the contract
    let transaction = new TransactionBuilder(sourceAccount, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call('get_escrow', escrowIdScVal))
      .setTimeout(30)
      .build();

    // Simulate — reads contract state without spending gas or submitting to the network
    const simulated = await server.simulateTransaction(transaction);
    
    // If simulation errored, the escrow likely doesn't exist or the call failed
    if (StellarSdk.rpc.Api.isSimulationError(simulated)) {
      console.error(`Escrow ${escrowId} simulation failed:`, simulated.error);
      return { success: false, error: `Simulation failed: ${simulated.error}` };
    }

    const result = simulated.result?.retval;
    if (result) {
      // Convert the raw Soroban ScVal back into a plain JS object
      const escrow = scValToNative(result);
      
      if (!escrow) return { success: false, error: 'Escrow unavailable' };
      return { success: true, resolved: terminalStatus(escrow.status), status: escrow.status, escrow };
    }

    return { success: false, error: 'No result returned' };
  } catch (error) {
    console.error(`Error getting escrow ${escrowId} state:`, error.message);
    return { success: false, error: error.message };
  }
}

async function readAmount(address, method, arg) {
  const tx = new TransactionBuilder(simulationSource(), {
    fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE,
  }).addOperation(new Contract(address).call(method,arg)).setTimeout(30).build();
  const response = await server.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationError(response) || !response.result?.retval) throw Error('Read failed');
  const value = scValToNative(response.result.retval);
  if (typeof value !== 'bigint' || value < 0n) throw Error('Invalid amount');
  return value;
}

// Advisory coordination only. Derive every priority input from contract reads.
async function getIntentContext(escrowId, caller) {
  const state = await module.exports.getEscrowState(escrowId);
  if (!state.success || !Array.isArray(state.escrow?.arbitrators)) return null;
  if (state.resolved) return {resolved:true};
  const status = Array.isArray(state.status) ? state.status[0] : state.status;
  if (status !== 'Disputed') return {inactive:true};
  const assigned = state.escrow.arbitrators.includes(caller);
  const wallet = new StellarSdk.Address(caller).toScVal();
  try {
    const [balance,stake,pool] = await Promise.all([
      readAmount(StellarSdk.Asset.native().contractId(NETWORK_PASSPHRASE),'balance',wallet),
      assigned ? readAmount(ESCROW_CONTRACT_ID,'get_arbiter_stake',wallet) : 0n,
      state.escrow.use_arbitration === true
        ? readAmount(ESCROW_CONTRACT_ID,'get_dispute_fee_pool',nativeToScVal(escrowId,{type:'u64'})) : 0n,
    ]);
    const reward = pool < 500000n ? pool : (pool / 20n > 500000n ? pool / 20n : 500000n);
    if (stake > BigInt(Number.MAX_SAFE_INTEGER) || reward > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return {assigned, stake:Number(stake), balance:balance.toString(), reward:Number(reward)};
  } catch {
    return null;
  }
}
async function resolutionReceipt(id, caller, hash) {
  const tx = await server.getTransaction(hash);
  if (tx.status === 'NOT_FOUND') return {pending:true};
  const proof = require('./resolution').matchResolution(tx, hash, ESCROW_CONTRACT_ID, id, caller);
  if (!proof) return null;
  const state = await module.exports.getEscrowState(id);
  if (!state.success) throw Error('State unavailable');
  const status = Array.isArray(state.status) ? state.status[0] : state.status;
  if (status !== (proof.outcome === 'release' ? 'Released' : 'Refunded')) return null;
  return proof;
}

module.exports = { resolutionReceipt, getIntentContext, terminalStatus, getEscrowState };
