import {useCallback, useEffect, useState} from 'react';
import {toast} from 'sonner';
import {assets} from './market';

const key='orchid.market.alerts.v1';
const symbols=assets.map(a=>a.symbol);
const lifetime=300000;
export function readQuote(row,symbol,now){
  const time=Date.parse(row?.Time);
  if(row?.Symbol!==symbol || !Number.isFinite(row.Price) || row.Price<=0 ||
    !Number.isFinite(time) || time>now+30000 || now-time>lifetime) return null;
  return {price:row.Price,time,change:row.PriceYesterday>0?(row.Price/row.PriceYesterday-1)*100:null};
}

export function evaluateAlerts(alerts,prices,now){
  return alerts.map(a=>{
    const q=prices[a.symbol];
    if(a.hit || !q || now-q.time>lifetime || q.time<a.created) return a;
    const hit=a.direction==='above'?q.price>=a.target:q.price<=a.target;
    return hit?{...a,hit:q.time,observed:q.price}:a;
  });
}

function savedAlerts(){
  try {
    return JSON.parse(localStorage.getItem(key)).filter(a=>symbols.includes(a.symbol) &&
      ['above','below'].includes(a.direction) && Number.isFinite(a.target) && a.target>0 && Number.isFinite(a.created));
  } catch { return []; }
}

export function useAlerts(onMarkets){
  const [alerts,setAlerts]=useState(savedAlerts);
  const [prices,setPrices]=useState({});
  const [error,setError]=useState(false);
  const [revision,setRevision]=useState(0);
  const [checked,setChecked]=useState(false);
  const save=useCallback(next=>{
    setAlerts(next);
    try { localStorage.setItem(key,JSON.stringify(next)); setError(false); }
    catch { setError(true); }
  },[]);
  const requested=symbols.filter(s=>onMarkets || alerts.some(a=>a.symbol===s&&!a.hit)).join(',');
  useEffect(()=>{
    if(!requested) return;
    let stopped=false,timer,controller;
    async function check(){
      if(document.hidden || controller) return;
      clearTimeout(timer);
      controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),12000);
      const result={};
      await Promise.all(requested.split(',').map(async symbol=>{
        try {
          const response=await fetch('https://api.diadata.org/v1/quotation/'+symbol,
            {signal:controller.signal,cache:'no-store',credentials:'omit'});
          if(!response.ok) return;
          const quote=readQuote(await response.json(),symbol,Date.now());
          if(quote) result[symbol]=quote;
        } catch { /* An unavailable asset stays blank until the next poll. */ }
      }));
      clearTimeout(timeout);
      controller=null;
      if(stopped) return;
      setPrices(result);
      setChecked(true);
      timer=setTimeout(check,60000);
    }
    timer=setTimeout(check,0);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      stopped=true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange',check);
    };
  },[requested,revision]);
  useEffect(()=>{
    const next=evaluateAlerts(alerts,prices,Date.now());
    const hits=next.filter((a,i)=>a!==alerts[i]);
    if(!hits.length) return;
    save(next);
    hits.forEach(a=>toast('DIA · '+a.symbol+' reached $'+Number(a.observed.toPrecision(8)),
      {id:String(a.created),description:'Target $'+a.target,duration:12000}));
  },[prices,alerts,save]);
  return {alerts,save,prices,error,checked,refresh:()=>setRevision(n=>n+1)};
}
