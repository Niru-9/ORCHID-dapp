import {referenceRate,deviation} from '../store/stellarMarket';
import {useEffect,useState} from 'react';
import {Dialog} from '@base-ui/react/dialog';
import {ArrowLeftRight,ArrowUpRight} from 'lucide-react';
import {useWalletStore} from '../store/wallet';
import {issuer,requestSwap} from '../store/dex';

const preview=import.meta.env.MODE==='sample';
const enabled=import.meta.env.VITE_STELLAR_NETWORK==='TESTNET';

function SwapForm(){
  const {address,submitSwap}=useWalletStore();
  const [sellXlm,setSellXlm]=useState(true);
  const [amount,setAmount]=useState('');
  const [quote,setQuote]=useState(null);
  const [seconds,setSeconds]=useState(0);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState(null);
  const from=sellXlm?'XLM':'USDC',to=sellXlm?'USDC':'XLM';
  const [ack,setAck]=useState(false);
  const warn=quote && (quote.diff==null || Math.abs(quote.diff)>5);
  function clear(){setAck(false);setQuote(null);setError('');}
  useEffect(()=>{
    if(!quote) return;
    const timer=setInterval(()=>setSeconds(Math.max(0,quote.expires-Math.floor(Date.now()/1000))),1000);
    return ()=>clearInterval(timer);
  },[quote]);

  async function review(event){
    event.preventDefault();
    if(busy) return;
    clear();
    setBusy('Finding a route…');
    try{
      const [next,rate]=await Promise.all([requestSwap(amount,sellXlm,address,preview),referenceRate().catch(()=>null)]);
      setSeconds(Math.max(0,next.expires-Math.floor(Date.now()/1000)));
      setQuote({...next,diff:deviation(next,rate)});
    }catch(e){
      setError(e.response?.status===404?'Account unavailable. Fund your testnet wallet first.':
        e.response?'Horizon could not quote this trade. Try again.':e.message);
    }finally{setBusy('');}
  }
  async function confirm(){
    if((warn && !ack) || busy || preview || !enabled || !quote?.tx || !seconds) return;
    setBusy('Check your wallet and wait for confirmation…');
    try{setReceipt(await submitSwap(quote));}
    catch(e){clear();setError(e.message||'Swap cancelled.');}
    finally{setBusy('');}
  }
  return <Dialog.Root onOpenChange={(open,event)=>{
    if(!open && busy) event.cancel();
    else if(!open){clear();setReceipt(null);setAmount('');}
  }}>
    <Dialog.Trigger className="swap-trigger"><ArrowLeftRight size={16}/> Swap XLM</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="review-shade"/>
      <Dialog.Popup className="review-sheet swap-sheet">
        <Dialog.Title>{receipt?(receipt.unknown?'Check transaction status':'Swap confirmed'):'Swap on Stellar'}</Dialog.Title>
        <Dialog.Description>Testnet only · Test assets have no monetary value.</Dialog.Description>
        {receipt?<div className="swap-result" role="status">
          <p>{receipt.unknown?'Submission status is unknown. Check the hash before trying again.':'Sent '+quote.amount+' '+from+'. See the transaction for the final '+to+' amount.'}</p>
          <a href={'https://stellar.expert/explorer/testnet/tx/'+receipt.hash} target="_blank" rel="noreferrer">View transaction <ArrowUpRight size={16}/></a>
          <Dialog.Close className="action-btn">Close</Dialog.Close>
        </div>:<form className="target-form" onSubmit={review}>
          <div className="swap-direction">
            <strong>{from} → {to}</strong>
            <button type="button" disabled={!!busy} onClick={()=>{setSellXlm(!sellXlm);clear();setAmount('')}}><ArrowLeftRight size={16}/> Reverse</button>
          </div>
          <label>You send · {from}
            <input value={amount} disabled={!!busy} inputMode="decimal" required maxLength={20}
              placeholder="0.00" onChange={e=>{clear();setAmount(e.target.value)}}/>
          </label>
          {quote && <dl className="swap-review">
            <div><dt>Route</dt><dd>{[from,...quote.path.map(a=>a.getCode()),to].join(" → ")}</dd></div>
            <div><dt>Estimated receipt</dt><dd>{quote.expected} {to}</dd></div>
            <div><dt>Minimum · 0.5% slippage</dt><dd>{quote.minimum} {to}</dd></div>
            {quote.fee && <div><dt>Network fee cap</dt><dd>{quote.fee} XLM</dd></div>}
            {quote.extraReserve && <div><dt>New USDC trustline reserve</dt><dd>{quote.extraReserve} XLM</dd></div>}
            <div><dt>Quote expires</dt><dd>{seconds?seconds+'s':'Expired'}</dd></div>
          </dl>}
          {quote?.extraReserve && <p>This transaction also opens a USDC trustline. Its reserve stays in your wallet while the line is open.</p>}
          {quote && <p>{quote.diff==null ? "Reflector price unavailable." : "Quoted output vs Reflector · "+quote.diff.toFixed(2)+"%"}</p>}
          {warn && !preview && <label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> I understand this testnet rate differs from the reference by over 5% or cannot be verified.</label>}
          <p>Stellar DEX quote, independent of the USD chart. Both sides of the swap use your wallet.</p>
          <details><summary>Asset and account</summary>Testnet USDC issuer<br/>{issuer}{quote?.path.map((a,i)=><div key={i}>{a.getCode()} {a.getIssuer()}</div>)}{!preview && <><br/>Recipient<br/>{address}</>}</details>
          {preview && <p>Live quotes only in preview. Signing is disabled.</p>}
          {error && <p role="alert">{error}</p>}
          {busy && <p role="status">{busy}</p>}
          <div className="review-actions">
            <Dialog.Close type="button" className="action-btn" disabled={!!busy}>Cancel</Dialog.Close>
            {quote && seconds>0 && !preview?
              <button key="confirm" type="button" className="submit-btn" disabled={!!busy || (warn && !ack)} onClick={confirm}>Sign swap</button>:
              <button key="quote" className="submit-btn" disabled={!!busy||!amount}>{quote?'Refresh quote':'Get quote'}</button>}
          </div>
        </form>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

export default function Swap(){
  const {address}=useWalletStore();
  return enabled || preview?<SwapForm key={address}/>:null;
}
