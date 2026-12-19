import {Account,Networks,TransactionBuilder} from '@stellar/stellar-sdk';
import {it,expect} from 'vitest';
import {units,issuer,routeQuote,prepareSwap,circleLine,availableUsdc} from './dex';

const address='GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const route={source_asset_type:'native',source_amount:'1.0000000',destination_asset_code:'USDC',
  destination_asset_issuer:issuer,path:[],destination_amount:'1.1234567'};
const quote=routeQuote([route],'1',true);
const ledger={base_fee_in_stroops:100,base_reserve_in_stroops:5000000};
const account=(xlm='10',line=false)=>Object.assign(new Account(address,'12'),{
  subentry_count:line?1:0,balances:[{asset_type:'native',balance:xlm},...(line?[{
    asset_code:'USDC',asset_issuer:issuer,balance:'4',limit:'100',is_authorized:true
  }]:[])]
});
const expires=2000000000;
it('accepts only authorized Circle USDC net of open offers for collateral',()=>{
  const real=account('10',true).balances[1];
  const fake={...real,asset_issuer:address};
  expect(circleLine([fake])).toBeUndefined();
  expect(availableUsdc(circleLine([fake,{...real,selling_liabilities:'1.0000001'}]))).toBe(29999999n);
  expect(availableUsdc({...real,is_authorized:false})).toBe(0n);
});
it('rejects invalid precision, overflow, wrong issuers and malformed routes',()=>{
  for(const value of ['1e3','-1','0.00000001','922337203685.4775808']) expect(()=>units(value)).toThrow();
  expect(()=>routeQuote([{...route,path:[{}]},{...route,destination_asset_issuer:address}],'1',true)).toThrow();
  expect(quote.minimum).toBe('1.1178395');
});
it('round-trips a bounded self-swap with a new trustline through testnet XDR',()=>{
  const swap=prepareSwap(account(),ledger,quote,expires);
  const tx=TransactionBuilder.fromXDR(swap.tx.toXDR(),Networks.TESTNET);
  expect(tx.timeBounds.maxTime).toBe(String(expires));
  expect(tx.fee).toBe('200');
  expect(tx.operations.map(o=>o.type)).toEqual(['changeTrust','pathPaymentStrictSend']);
  expect(tx.operations[1]).toMatchObject({destination:address,sendAmount:quote.amount,destMin:quote.minimum});
  expect(tx.operations[1].destAsset.getIssuer()).toBe(issuer);
});
it('checks native reserves and USDC availability in both directions',()=>{
  expect(()=>prepareSwap(account('2.5'),ledger,quote,expires)).toThrow(/reserves/);
  const reverse={...quote,sellXlm:false};
  expect(()=>prepareSwap(account(),ledger,reverse,expires)).toThrow(/USDC/);
  const tx=prepareSwap(account('5',true),ledger,reverse,expires).tx;
  expect(tx.operations).toHaveLength(1);
  expect(tx.operations[0].destAsset.isNative()).toBe(true);
  expect(tx.operations[0].sendAsset.getIssuer()).toBe(issuer);
  expect(()=>prepareSwap(account('5',true),ledger,{...reverse,amount:'5'},expires)).toThrow(/USDC/);
});

it('retains the quoted Stellar route including intermediate issuers',()=>{
  const path=[{asset_type:'credit_alphanum4',asset_code:'EUR',asset_issuer:issuer}];
  const routed=routeQuote([route,{...route,destination_amount:'2',path}],'1',true);
  const op=prepareSwap(account(),ledger,routed,expires).tx.operations.at(-1);
  expect(op.path[0].getCode()).toBe('EUR');
  expect(op.path[0].getIssuer()).toBe(issuer);
});
