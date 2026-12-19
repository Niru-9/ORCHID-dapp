import {useEffect, useMemo, useState} from 'react';
import {calcRepayAmount} from './lending';

export function useLoanQuotes(loans, address) {
  const activeLoans = useMemo(() => loans.filter(l => l.borrower === address &&
    l.pool === import.meta.env.VITE_POOL_CONTRACT_ID && ['Active','Partial'].includes(l.status)), [loans,address]);
  const [snapshot,setSnapshot] = useState(null);
  useEffect(() => {
    if (!address || !activeLoans.length) return;
    let cancelled = false;
    async function refresh() {
      const {loanPayoff} = await import('./pool_contract');
      const pairs = await Promise.all(activeLoans.map(async loan => {
        if (import.meta.env.MODE === 'sample') {
          const days = Math.max(0, Math.ceil((Date.now()-new Date(loan.dueDate))/86400000));
          return [loan.id,String(calcRepayAmount(loan.amount,loan.apy,loan.term,days)-loan.amountRepaid)];
        }
        if (loan.contract_loan_id == null) return [loan.id,null];
        const quote = await loanPayoff(address,loan.contract_loan_id).catch(() => null);
        return [loan.id,quote];
      }));
      if (!cancelled) setSnapshot({activeLoans,quotes:Object.fromEntries(pairs)});
    }
    refresh();
    const timer = setInterval(refresh,60000);
    return () => { cancelled = true; clearInterval(timer); };
  },[activeLoans,address]);
  const quotes = snapshot?.activeLoans === activeLoans ? snapshot.quotes : {};
  const totalBorrowed = activeLoans.some(l=>quotes[l.id]==null) ? null :
    activeLoans.reduce((sum,l)=>sum+Number(quotes[l.id]),0);
  return {activeLoans, quotes, totalBorrowed};
}
