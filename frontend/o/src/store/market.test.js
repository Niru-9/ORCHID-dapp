import {describe,expect,it} from 'vitest';
import {quotes,history,assets} from './market';

describe('Kraken market data',()=>{
  it('uses USD last trade, UTC open and rolling high and low',()=>{
    const data=quotes({XXLMZUSD:{c:['0.125'],o:'0.1',h:['0.13','0.14'],l:['0.1','0.09'],v:['10','20']}});
    expect(data.XLM).toEqual({price:0.125,change:25,high:0.14,low:0.09,volume:20});
    expect(data.BTC).toBeUndefined();
  });
  it('limits candles to the selected interval count',()=>{
    const rows=[1,2,3].map(i=>[i,'1','3','1',String(i)]);
    const points=history({XXLMZUSD:rows},assets[0],{count:2});
    expect(points.map(p=>[p.time,p.price])).toEqual([[2000,2],[3000,3]]);
  });
  it('rejects missing feeds instead of showing zero prices',()=>{
    expect(()=>quotes({})).toThrow();
    expect(()=>history({},assets[0],{count:2})).toThrow();
  });
});
