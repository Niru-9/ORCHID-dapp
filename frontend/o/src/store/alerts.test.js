import {describe,expect,it} from 'vitest';
import {readQuote,evaluateAlerts} from './alerts';

describe('DIA watchlist alerts',()=>{
  const now=1700000000000;
  const row={Symbol:'XLM',Time:new Date(now).toISOString(),Price:0.15,PriceYesterday:0.12};
  const alert={symbol:'XLM',direction:'above',target:0.15,created:now-1000};
  it('requires the expected symbol, a positive price and a recent timestamp',()=>{
    expect(readQuote(row,'XLM',now)).toEqual({price:0.15,time:now,change:25});
    expect(readQuote(row,'BTC',now)).toBeNull();
    expect(readQuote({...row,Price:0},'XLM',now)).toBeNull();
    expect(readQuote(row,'XLM',now+301000)).toBeNull();
    expect(readQuote(row,'XLM',now-61000)).toBeNull();
  });
  it('triggers once at the target and keeps the first hit',()=>{
    const prices={XLM:readQuote(row,'XLM',now)};
    const first=evaluateAlerts([alert],prices,now);
    expect(first[0].hit).toBe(now);
    expect(evaluateAlerts(first,prices,now+1000)[0]).toBe(first[0]);
  });
  it('checks falling targets independently and skips old or missing observations',()=>{
    const below={...alert,direction:'below'};
    const prices={XLM:{time:now,price:0.14}};
    const result=evaluateAlerts([alert,below],prices,now);
    expect(result[0]).toBe(alert);
    expect(result[1].hit).toBe(now);
    expect(evaluateAlerts([below],{},now)[0]).toBe(below);
    expect(evaluateAlerts([below],prices,now+301000)[0]).toBe(below);
    expect(evaluateAlerts([below],{XLM:{price:0.14,time:now-2000}},now)[0]).toBe(below);
  });
});
