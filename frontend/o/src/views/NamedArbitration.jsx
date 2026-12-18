import {useEffect,useState} from 'react';
import {useWalletStore} from '../store/wallet';
import {contractGetActiveEscrows,contractVote,contractResolveDispute} from '../store/escrow_contract';
import {settlement} from '../store/testnetContracts';
import {PageHeading,Switcher} from '../components/Workspace';
import ConfirmModal from '../components/ConfirmModal';
import {useToast} from '../components/Toast';

export default function NamedArbitration(){
  const {address}=useWalletStore();
  const [cases,setCases]=useState([]);
  const [state,setState]=useState('Loading disputes…');
  const [filter,setFilter]=useState('mine');
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState(null);
  const [revision,refresh]=useState(0);
  const toast=useToast();
  useEffect(()=>{
    let stopped=false;
    async function load(){
      const rows=await contractGetActiveEscrows().catch(()=>null);
      if(stopped) return;
      setState(rows?'':'Disputes unavailable. Retrying automatically.');
      setCases((rows||[]).filter(e=>e.status==='Disputed'));
    }
    load();
    const timer=setInterval(load,30000);
    return ()=>{stopped=true;clearInterval(timer)};
  },[revision]);
  function ask(e,action){
    const vote=['Release','Refund'].includes(action);
    const refund=action==='force_finalize'||action==='Refund'||(!vote&&e.votes_refund>e.votes_release);
    const title=vote?'Vote to '+action.toLowerCase():refund?'Refund buyer':'Release to seller';
    setReview({title,confirmLabel:title,message:'Agreement #'+e.escrow_id+' · '+(Number(e.amount)/1e7)+' XLM. '+
      (vote?'You can vote once.':action==='force_finalize'?'The deadline has passed. This sends the funds back to the buyer.':'This executes the panel decision.'),
      onConfirm:async()=>{
        setBusy(true);
        try{
          const result=vote?await contractVote(address,e.escrow_id,action):
            await contractResolveDispute(address,e.escrow_id,action==='force_finalize');
          toast.txSuccess(vote?'Vote recorded':'Agreement settled',result.hash);
          refresh(n=>n+1);
        }catch(err){toast.error(err.message);}
        finally{setBusy(false);}
      }});
  }
  const assigned=e=>e.arbitrators.includes(address);
  const visible=filter==='mine'?cases.filter(assigned):cases;
  return <>
    <PageHeading title="Arbitration">Buyers name the panel before funding. A majority decides whether to release or refund the payment.</PageHeading>
    <Switcher label="Disputes" items={[[ 'mine','Assigned to me'],['all','All disputes']]} value={filter} onChange={setFilter}/>
    {state?<p role="status">{state}</p>:!visible.length?<p className="quiet">No open disputes in this view.</p>:null}
    <div className="contracts">{visible.map(e=>{
      const result=settlement(e);
      return <article key={String(e.escrow_id)}>
        <h3>Agreement #{String(e.escrow_id)} · {Number(e.amount)/1e7} XLM</h3>
        <p className="quiet">Release {e.votes_release} · Refund {e.votes_refund} · {e.arbitrators.length} arbiters</p>
        <p>Voting deadline · {new Date(Number(e.dispute_deadline)*1000).toLocaleString()}</p>
        <details style={{overflowWrap:'anywhere'}}><summary>Participants</summary>Buyer · {e.buyer}<br/>Seller · {e.seller}</details>
        <div className="contract-actions">
          {result?<button className="action-btn" disabled={busy} onClick={()=>ask(e,result)}>{result==='finalize'?'Review decision':'Review deadline refund'}</button>:
            assigned(e)&&['Release','Refund'].map(action=><button key={action} className="action-btn" disabled={busy} onClick={()=>ask(e,action)}>Vote {action.toLowerCase()}</button>)}
        </div>
      </article>;
    })}</div>
    <ConfirmModal modal={review} onClose={()=>setReview(null)}/>
  </>;
}
