import {expect,it} from 'vitest';
import {panelAddresses,normalizeRecord,settlement} from './testnetContracts';

const arbiter='GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
it('requires an odd panel of unique independent Stellar addresses',()=>{
  expect(panelAddresses(' '+arbiter+' ','buyer','seller')).toEqual([arbiter]);
  for(const input of ['',arbiter+','+arbiter,[arbiter,arbiter,arbiter].join('\n'),'invalid'])
    expect(()=>panelAddresses(input,'buyer','seller')).toThrow();
  expect(()=>panelAddresses(arbiter,arbiter,'seller')).toThrow();
});
it('decodes the contract status and only offers a deadline refund without a majority',()=>{
  const e=normalizeRecord({status:['Disputed'],arbitrators:['a','b','c'],votes_release:1,votes_refund:0,dispute_deadline:100n});
  expect(e.status).toBe('Disputed');
  expect(settlement(e,99)).toBeNull();
  expect(settlement(e,100)).toBe('force_finalize');
  expect(settlement({...e,votes_release:2},101)).toBe('finalize');
  expect(settlement({...e,votes_refund:2},99)).toBe('finalize');
  expect(settlement({...e,status:'Released'},101)).toBeNull();
});
