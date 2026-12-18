import Swap from './Swap';
import {useState} from 'react';
import {Area, Bar, ComposedChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Bell, ChartCandlestick, ChartLine, X, RefreshCw, Search, Star} from 'lucide-react';
import {PageHeading,Switcher} from '../components/Workspace';
import {assets,periods,useHistory,useQuotes} from '../store/market';
import './markets.css';
import {useOutletContext} from 'react-router-dom';
import AlertEditor from './AlertEditor';

function Candle({x,y,width,height,payload}){
  const {high,low,open,price:close}=payload;
  const scale=high===low?0:height/(high-low);
  const color=close>=open?'#96dfc6':'#f4acbb';
  return <g>
    <line x1={x+width/2} x2={x+width/2} y1={y} y2={y+height} stroke={color}/>
    <rect fill={color} x={x} y={y+(high-Math.max(open,close))*scale}
      width={Math.max(.7,width)} height={Math.max(1,Math.abs(open-close)*scale)}/>
  </g>;
}

const storageKey='orchid.market.favorites.v1';
function savedStars(){
  try {
    const ids=JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(ids)?ids.filter(id=>assets.some(a=>a.symbol===id)):[];
  } catch { return []; }
}
const price = n => Number.isFinite(n) ? n.toLocaleString('en-US',{
  style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:n<1?6:n<100?4:2
}) : '—';
const clock = time=>new Date(time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
function Change({value}){
  if(!Number.isFinite(value)) return <span>—</span>;
  return <span className={value<0?'negative':value>0?'positive':''}>{value>0?'+':''}{value.toFixed(2)}%</span>;
}
function StarButton({asset, starred, toggle}){
  return <button className="market-star" aria-label={'Watch '+asset.name} aria-pressed={starred}
    onClick={()=>toggle(asset.symbol)}><Star size={17} fill={starred?'currentColor':'none'}/></button>;
}
function ChartTip({active,payload}){
  if (!active || !payload?.length) return null;
  const point=payload[0].payload;
  return <div className="chart-tip">{new Date(point.time).toLocaleString()}<strong>{price(point.price)}</strong>
    <div>Open {price(point.open)}<br/>High {price(point.high)}<br/>Low {price(point.low)}</div></div>;
}

function MarketChart({asset,quote,retry}){
  const [range,setRange]=useState('1D');
  const {data,failed}=useHistory(asset,periods[range],retry);
  const [candles,setCandles]=useState(true);
  const latest=data?.at(-1)?.price;
  const change=data?(latest/data[0].open-1)*100:null;
  const formatTick=t=>new Date(t).toLocaleString([],range==='1D'?{hour:'2-digit',minute:'2-digit'}:
    range==='1Y'?{month:'short',year:'2-digit'}:{month:'short',day:'numeric'});
  return <>
    <div className="market-line">
      <div>
        <div className="market-price">{price(latest)}</div>
        <div className="period-delta"><Change value={change}/> {range==='1M'?'30 days':range==='1Y'?'365 days':range==='1W'?'7 days':'24 hours'}</div>
      </div>
      <div className="chart-options">
      <div className="range-picker" role="group" aria-label="Chart type">
        <button aria-label="Line chart" aria-pressed={!candles} onClick={()=>setCandles(false)}><ChartLine size={17}/></button>
        <button aria-label="Candlesticks" aria-pressed={candles} onClick={()=>setCandles(true)}><ChartCandlestick size={17}/></button>
      </div>
      <div className="range-picker" role="group" aria-label="Chart range">
        {Object.keys(periods).map(id=><button key={id} aria-pressed={id===range} onClick={()=>setRange(id)}>{id}</button>)}
      </div>
    </div>
    </div>
    <div className="market-chart">
      {data ? <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <ComposedChart data={data} barCategoryGap="15%" margin={{left:6,right:4,top:12,bottom:0}} title={asset.name+' USD price '+range}>
          <defs><linearGradient id="market-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ba96ff" stopOpacity=".32"/>
            <stop offset="100%" stopColor="#ba96ff" stopOpacity="0"/>
          </linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#343140" strokeDasharray="3 5"/>
          <XAxis dataKey="time" tickFormatter={formatTick} minTickGap={36} tickMargin={10} axisLine={false} tickLine={false}/>
          <YAxis orientation="right" domain={['auto','auto']} tickCount={5} tickFormatter={price} width={84} axisLine={false} tickLine={false}/>
          <Tooltip content={<ChartTip/>} cursor={{stroke:'#a998c9',strokeDasharray:'4 4'}}/>
          {candles?<Bar dataKey="bounds" shape={<Candle/>} isAnimationActive={false} activeBar={false}/>:<Area dataKey="price" stroke="#c8aaff" fill="url(#market-fill)" strokeWidth={2} isAnimationActive={false} activeDot={{r:4,fill:'#d9c5ff'}}/>}
        </ComposedChart>
      </ResponsiveContainer> : <p role="status">{failed?'Price history unavailable. Try refresh.':'Loading price history…'}</p>}
    </div>
    {failed && data && <p role="status">Chart delayed. Showing the last available history.</p>}
    <p className="chart-caption">Kraken · {periods[range].interval<60?'15 min':periods[range].interval/60+'h'} intervals · Latest interval still open</p>
    <dl className="market-stats">
      <div><dt>24h low</dt><dd>{price(quote?.low)}</dd></div>
      <div><dt>24h high</dt><dd>{price(quote?.high)}</dd></div>
      <div><dt>24h volume</dt><dd>{Number.isFinite(quote?.volume)?quote.volume.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})+' '+asset.symbol:'—'}</dd></div>
    </dl>
  </>;
}

export default function Markets(){
  const [asset,setAsset]=useState(assets[0]);
  const [stars,setStars]=useState(savedStars);
  const [localOnly,setLocalOnly]=useState(false);
  const [filter,setFilter]=useState('all');
  const [search,setSearch]=useState('');
  const [retry,setRetry]=useState(0);
  const quotes=useQuotes(retry);
  const {alerts,prices,save,refresh,error,checked}=useOutletContext();
  const [editing,setEditing]=useState(null);
  const alertButton=symbol=><button className="market-star" aria-label={'Set alert for '+symbol}
    onClick={()=>setEditing(symbol)}><Bell size={17} fill={alerts.some(a=>a.symbol===symbol&&!a.hit)?'currentColor':'none'}/></button>;
  const visible=assets.filter(a=>(filter==='all'||stars.includes(a.symbol))&&
    (a.name+' '+a.symbol).toLowerCase().includes(search.trim().toLowerCase()));
  function toggle(id){
    const next=stars.includes(id)?stars.filter(s=>s!==id):[...stars,id];
    setStars(next);
    try {localStorage.setItem(storageKey,JSON.stringify(next)); setLocalOnly(false);}
    catch {setLocalOnly(true);}
  }
  return <>
    <PageHeading title="Markets" action={<button className="feed-time" onClick={()=>{refresh();setRetry(n=>n+1)}} aria-label="Refresh market data">
      <RefreshCw size={15}/>{quotes.time?'Updated '+clock(quotes.time):'Refresh'}</button>}>
      Kraken trade history · DIA reference prices for alerts
    </PageHeading>
    {quotes.failed && <p className="feed-warning" role="alert">{quotes.time?'Quotes delayed. Showing the last successful update.':'Live quotes unavailable. Retrying automatically.'}</p>}
    <section className="market-plot">
      <div className="market-name"><h2>{asset.name}</h2><span>{asset.symbol} / USD</span>
        <StarButton asset={asset} starred={stars.includes(asset.symbol)} toggle={toggle}/>
        <button className="market-alert" onClick={()=>setEditing(asset.symbol)}><Bell size={15}/> Add alert</button>
        <Swap/>
      </div>
      <MarketChart asset={asset} quote={quotes.data?.[asset.symbol]} retry={retry}/>
    </section>
    <div className="market-tools">
      <Switcher label="Market list" value={filter} onChange={setFilter} items={[[ 'all','All assets'],['stars','Watchlist · '+stars.length]]}/>
      <label><Search size={16}/><input type="search" aria-label="Search assets" value={search} placeholder="Search assets" onChange={e=>setSearch(e.target.value)}/></label>
    </div>
    {localOnly && <p role="status">Watchlist changes will last until you leave this page. Browser storage is unavailable.</p>}
    {editing && <AlertEditor symbol={editing} quote={prices[editing]} onClose={()=>setEditing(null)} onSave={a=>{
      if(!stars.includes(editing)) toggle(editing);
      save([...alerts,a]);
      setEditing(null);
      setFilter('stars');
      setSearch('');
    }}/>}
    {error && <p role="status">Browser storage unavailable. Alerts will expire on reload.</p>}
    {alerts.length>0 && <section className="alert-list">
      <h3>Price alerts</h3>
      {alerts.map(a=><div key={a.created}>
        <b>{a.symbol}</b><span>{a.direction==='above'?'≥':'≤'} ${a.target}</span>
        <small>{a.hit?'Reached '+new Date(a.hit).toLocaleString():prices[a.symbol]?'Watching':'Waiting for price'}</small>
        <button aria-label={'Remove '+a.symbol+' alert at '+a.target} onClick={()=>save(alerts.filter(item=>item!==a))}><X size={16}/></button>
      </div>)}
    </section>}
    <p className="chart-caption">DIA oracle data · USD · Checked every minute while visible</p>
    {checked && visible.some(a=>!prices[a.symbol]) && <p className="feed-warning" role="status">Some prices are missing or over five minutes old. Those alerts are paused.</p>}
    <div className="market-row market-columns"><span>Asset</span><span>Reference</span><span>24h</span></div>
    {visible.map(a=><div key={a.symbol} className="asset-line">
      <StarButton asset={a} starred={stars.includes(a.symbol)} toggle={toggle}/>
      <button className="market-row" aria-pressed={asset===a} onClick={()=>{
        setAsset(a);
        document.querySelector('.market-plot')?.scrollIntoView({block:'start'});
      }}>
        <span>{a.name} <small>{a.symbol}</small></span>
        <span>{price(prices[a.symbol]?.price)}{prices[a.symbol]&&<small className="quote-time">{clock(prices[a.symbol].time)}</small>}</span>
        <Change value={prices[a.symbol]?.change}/>
      </button>
      {alertButton(a.symbol)}
    </div>)}
    {!visible.length && <p className="market-empty">{filter==='stars'&&!stars.length?'Star an asset to follow it here.':'No matching assets.'}</p>}
  </>;
}
