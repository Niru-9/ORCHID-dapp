import {expect,it} from 'vitest';
import {checkMarket,decodePrice,deviation,oracleId,usdcId,xlmId} from './stellarMarket';
it('binds native debt to Circle test USDC and Reflector',()=>{
  expect(()=>checkMarket(xlmId,usdcId,[oracleId,'USDC'])).not.toThrow();
  expect(()=>checkMarket(xlmId,xlmId,[oracleId,'USDC'])).toThrow();
  expect(()=>checkMarket(xlmId,usdcId,['unknown','USDC'])).toThrow();
});
it('rejects stale, missing and future observations',()=>{
  const price=100000000000000n;
  expect(decodePrice({timestamp:640n,price},1000n)).toBe(1);
  for(const timestamp of [639n,1001n])expect(()=>decodePrice({timestamp,price},1000n)).toThrow();
  expect(()=>decodePrice(null,1000n)).toThrow();
});
it('checks the output deviation in either direction',()=>{
  expect(deviation({amount:'10',expected:'2',sellXlm:true},0.1)).toBe(100);
  expect(deviation({amount:'1',expected:'5',sellXlm:false},0.1)).toBe(-50);
});
