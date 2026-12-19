import {it,expect} from 'vitest';
import {loanSnapshot,supplySnapshot} from './positions';
it('recovers a partial loan without mixing wallets',()=>{
 const loan={id:7n,principal:20000000n,amount_repaid:10000000n,borrower:'a',status:['Active'],late_secs_at:0n,due_date:86401n,originated_at:1n,apy_bps:550n};
 const rows=loanSnapshot([{borrower:'b'}],'a','pool',[loan]);
 expect(rows[0]).toMatchObject({amount:2,amountRepaid:1,term:1,apy:5.5,status:'Partial',contract_loan_id:'7'});
 expect(rows[1].borrower).toBe('b');
 expect(()=>loanSnapshot([],'b','pool',[loan])).toThrow();
});
it('uses LP shares to derive supplied assets',()=>{
 expect(supplySnapshot({lp_shares:1n,apy_snapshot:300n,deposited_at:1n},{total_lp_shares:2n,total_supplied:30000000n})[0].amount).toBe(1.5);
 expect(supplySnapshot(undefined,{})).toEqual([]);
 expect(()=>supplySnapshot(null,{})).toThrow();
});
