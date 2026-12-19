// RPC snapshots are scoped to a wallet and deployment. Keep the local transaction IDs.
export function loanSnapshot(history,wallet,pool,rows){
  if(!Array.isArray(rows))throw Error('Loan data unavailable');
  const matches=l=>l.borrower===wallet && l.pool===pool;
  const ids=new Set();
  const restored=rows.map(l=>{
    const id=String(l.id);
    if(l.borrower!==wallet||!/^\d+$/.test(id)||ids.has(id))throw Error('Unexpected loan record');
    ids.add(id);
    const old=history.find(x=>matches(x)&&String(x.contract_loan_id)===id);
    const status={Active:l.amount_repaid>0n?'Partial':'Active',Repaid:'Completed',Liquidated:'Liquidated'}[l.status[0]];
    if(!status)throw Error('Unknown loan status');
    return {...old,id:old?.id||[wallet,pool,id].join('/'),borrower:wallet,pool,contract_loan_id:id,
      amount:Number(l.principal)/1e7,amountRepaid:Number(l.amount_repaid)/1e7,asset:'XLM',type:'Borrow',
      apy:Number(l.apy_bps)/100,term:Number(l.due_date-l.originated_at)/86400,
      dueDate:new Date(Number(l.due_date)*1000).toISOString(),time:new Date(Number(l.originated_at)*1000).toISOString(),
      daysLate:Math.ceil(Number(l.late_secs_at)/86400),liquidated:l.liquidated,status};
  });
  return [...restored.reverse(),...history.filter(x=>!matches(x))];
}
export function supplySnapshot(position,state){
  if(!state || position===null)throw Error('Position unavailable');
  if(position===undefined)return [];
  if(!state.total_lp_shares || position.lp_shares>state.total_lp_shares)throw Error('Inconsistent share balance');
  const value=position.lp_shares*state.total_supplied/state.total_lp_shares;
  return [{id:'Pool shares',asset:'XLM',status:'Active',amount:Number(value)/1e7,
    time:new Date(Number(position.deposited_at)*1000).toISOString(),apy:Number(position.apy_snapshot)/100}];
}
