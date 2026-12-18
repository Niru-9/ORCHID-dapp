import {useCallback, useEffect, useState} from 'react';

export const assets = [
  ['XLM','Stellar','XXLMZUSD'], ['BTC','Bitcoin','XXBTZUSD'],
  ['ETH','Ethereum','XETHZUSD'], ['SOL','Solana','SOLUSD'],
  ['XRP','XRP','XXRPZUSD'], ['ADA','Cardano','ADAUSD'],
  ['LINK','Chainlink','LINKUSD'], ['DOT','Polkadot','DOTUSD']
].map(([symbol,name,key])=>({symbol,name,key,pair:(symbol==='BTC'?'XBT':symbol)+'USD'}));

export const periods = {
  '1D': {interval:15, count:96},
  '1W': {interval:60, count:168},
  '1M': {interval:240, count:180},
  '1Y': {interval:1440, count:365}
};

const api = 'https://api.kraken.com/0/public/';
const ticker = 'Ticker?pair='+assets.map(a=>a.pair).join(',');

export function quotes(result) {
  const data = {};
  for (const {key,symbol} of assets) {
    const row = result[key];
    if (!(Number(row?.c?.[0])>0 && Number(row.o)>0)) continue;
    data[symbol] = {
      price:Number(row.c[0]), change:(row.c[0]/row.o-1)*100,
      low:Number(row.l?.[1]), high:Number(row.h?.[1]), volume:Number(row.v?.[1])
    };
  }
  if (!Object.keys(data).length) throw Error('No prices returned');
  return data;
}

export function history(result,asset,period) {
  const rows = result[asset.key];
  if (!Array.isArray(rows)) throw Error('No candles returned');
  const points = rows.slice(-period.count).map(row=>({
    time:Number(row[0])*1000,price:Number(row[4]),open:Number(row[1]),
    high:Number(row[2]),low:Number(row[3]),bounds:[Number(row[3]),Number(row[2])]
  })).filter(p=>Number.isFinite(p.time) && Number.isFinite(p.high) && p.low>0 && p.low<=Math.min(p.open,p.price) && p.high>=Math.max(p.open,p.price));
  if (points.length < 2) throw Error('Incomplete history');
  return points;
}

// Keep successful data during refreshes, but never display another pair's history.
function useFeed(path, milliseconds, parse, retry) {
  const [feed,setFeed] = useState({});
  useEffect(()=>{
    let stopped=false;
    let timer, request;
    async function load() {
      if (document.hidden || request) return;
      clearTimeout(timer);
      request = new AbortController();
      const timeout=setTimeout(()=>request?.abort(),12000);
      try {
        const response=await fetch(api+path,{signal:request.signal,cache:'no-store',credentials:'omit'});
        if (!response.ok) throw Error('Market feed unavailable');
        const body=await response.json();
        if (body.error?.length) throw Error('Exchange error');
        const data=parse(body.result);
        if (!stopped) setFeed({path,data,time:Date.now()});
      } catch {
        if (!stopped) setFeed(prev=>({...(prev.path===path?prev:{}),path,failed:true}));
      } finally {
        clearTimeout(timeout);
        request=null;
        if (!stopped) timer=setTimeout(load,milliseconds);
      }
    }
    timer=setTimeout(load,0);
    document.addEventListener('visibilitychange',load);
    return ()=>{
      stopped=true;
      document.removeEventListener('visibilitychange',load);
      request?.abort();
      clearTimeout(timer);
    };
  },[path,milliseconds,parse,retry]);
  return feed.path===path?feed:{};
}

export function useQuotes(retry) {
  return useFeed(ticker,30000,quotes,retry);
}
export function useHistory(asset,period,retry) {
  const parser = useCallback(result=>history(result,asset,period),[asset,period]);
  return useFeed('OHLC?pair='+asset.pair+'&interval='+period.interval,30000,parser,retry);
}
