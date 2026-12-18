import { create } from 'zustand';

const noop = () => {};
export async function blocked() { throw Error('Design preview only. No transaction was submitted.'); }
const address = 'GDEMO0000000000000000000000000000000000000000000000ORCHID';
const transactions = [78,230,95,480,58,345,204,190,420,163,210,86,350,72,110,240,334,198,176,345,192,282,152,130,270,120,111,189,265,102].map((amount,i) => ({
  id:i+1, amount:amount+' XLM', status:'Completed', recipients:3,
  type:['Transfer','Bulk Payout','Routed Payment'][i%3],
  time:new Date(Date.now()-i*86400000).toISOString()
}));

export const sample = {
  knownAddresses:[], nodeCount:32, successCount:85, failCount:1, totalVolume:52810,
  loans:[],
  deposits:[{id:'D12',amount:3250,asset:'XLM',apy:5.2,time:transactions[12].time,status:'Active'}],
  fixedDeposits:[], poolBalance:12840, poolUtilization:46,
  escrowBalance:3450, creditScore:738, settlementTime:5, eventLog:[],
  fetchPoolBalance:noop, tickPenalties:noop, registerNode:noop, seedLiquidityFromChain:noop,
  fetchSettlementTime:noop, fetchBackendMetrics:noop, fetchBalances:noop, indexFromHorizon:noop,
  getHealthFactor:async()=>null, getCollateral:async()=>9500000000, getMaxBorrow:async()=>0,
  getEscrowsForUser:async()=>['Funded','Delivered'].map((status,i)=>({
    escrow_id:42+i,buyer:address,seller:'GEXAMPLE000000000000000000000000000000000000000000000ABCD',
    amount:(i+1)*1200000000,status,arbitrators:i ? ["A","B","C"] : []
  })),
  contractGetArbiters:async()=>[], contractGetActiveEscrows:async()=>[],
};

export const useWalletStore = create((set,get)=>({
  address:['/','/app','/docs'].includes(location.pathname)?null:address, balance:'12480.75', transactions,
  sampleOperations:transactions.map(tx=>({type:'payment', source_account:address, created_at:tx.time,
    amount:parseFloat(tx.amount), asset_type:'native', to:'GEXAMPLE000000000000000000000000000000000000000000000ABCD'})),
  savedRouteTemplates:[{name:'Design team',splits:[{address:'GEXAMPLE…ABCD',percentage:60},{address:'GEXAMPLE…WXYZ',percentage:40}]}],
  connect:()=>set({address}), disconnect:()=>location.assign('/'), fetchBalance:noop,
  checkEscrowExpiry:noop, sendTransaction:blocked, routePayment:blocked, batchPayment:blocked,
  supplyLendingPool:blocked, withdrawSupply:blocked, depositCollateral:blocked, borrowFunds:blocked,
  createFixedDeposit:blocked, repayLoan:blocked, createEscrow:blocked,
  saveRouteTemplate:(name,splits)=>set({savedRouteTemplates:[...get().savedRouteTemplates,{name,splits}]}),
  deleteRouteTemplate:name=>set({savedRouteTemplates:get().savedRouteTemplates.filter(t=>t.name!==name)})
}));
