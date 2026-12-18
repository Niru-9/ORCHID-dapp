import {Link} from 'react-router-dom';
import {ArrowUpRight, CalendarClock, CheckCircle2, Landmark} from 'lucide-react';
import {useLendingStore, CREDIT_GATE} from '../store/lending';
import {PageHeading,Status} from '../components/Workspace';
import './credit.css';

const bands = [[300,'Very poor'],[400,'Poor'],[540,'Fair'],[640,'Good'],[720,'Excellent']];
const date = value => new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});

export default function CreditScore(){
  const {creditScore,loans}=useLendingStore();
  const score=Number.isFinite(creditScore)?creditScore:null;
  const current=bands.findLast(([floor])=>score>=floor);
  const active=loans.filter(l=>['Active','Partial'].includes(l.status));
  const overdue=active.filter(l=>new Date(l.dueDate)<new Date());
  const paid=loans.filter(l=>l.status==='Completed');
  const onTime=paid.filter(l=>l.paidAt && new Date(l.paidAt)<=new Date(l.dueDate));
  const eligible=score>=CREDIT_GATE;
  return <>
    <PageHeading title="Credit score" action={<Link to="/lending?tab=borrow">Lending <ArrowUpRight size={16}/></Link>}>
      Your Orchid score and repayment history on this device.
    </PageHeading>
    <section className="credit-sheet">
      <div className="score-summary">
        <h2>Orchid score</h2>
        <div className="score-number">{score ?? '—'} <small>/ 800</small><span>{current?.[1]}</span></div>
        <div className="score-scale" aria-hidden="true">
          <div>{bands.map(([floor],i)=><span key={floor} style={{flex:(bands[i+1]?.[0]??800)-floor}}/>)}</div>
          {score!=null && <i style={{left:Math.max(0,Math.min(100,(score-300)/5))+'%'}}/>}
        </div>
        <div className="line quiet"><span>300</span><span>800</span></div>
        <p className="quiet">{score==null?'Score unavailable.':eligible?'You meet the score requirement for borrowing.':(CREDIT_GATE-score)+' more points needed to meet the borrowing threshold.'} Minimum score: {CREDIT_GATE}.</p>
      </div>
      <section>
        <h2>Repayment record</h2>
        {[[Landmark,'Active loans',active.length],[CheckCircle2,'Completed',paid.length],[CalendarClock,'Overdue',overdue.length]].map(([Icon,label,count])=>
          <div key={label} className="position"><span><Icon size={17}/>{label}</span><strong>{count}</strong></div>)}
        {paid.length>0 && <p className="quiet">{onTime.length} of {paid.length} completed loans recorded as paid by the due date.</p>}
      </section>
    </section>
    {overdue.length>0 && <Link className="position-warning" to="/lending?tab=borrow">Review overdue loans in Lending →</Link>}
    <details className="credit-guide">
      <summary>How your score works</summary>
      <p className="quiet">Opening a loan reduces the local score by five points. Early and on-time repayments can raise it. Overdue loans can lower it. Collateral and available liquidity also affect borrowing.</p>
      {bands.map(([floor,label],i)=><div className="position" key={floor}><span>{label}</span><strong>{floor}–{i===bands.length-1?800:bands[i+1][0]-1}</strong></div>)}
    </details>
    <section className="credit-history">
      <h2>Loan history</h2>
      {!loans.length && <p className="quiet">No loans recorded on this device.</p>}
      {loans.map(l=><article key={l.id}>
        <div className="line"><strong>{l.amount} {l.asset}</strong><Status>{l.status}</Status></div>
        <p className="quiet">{l.id} · Opened {date(l.time)} · Due {date(l.dueDate)}</p>
        {l.paidAt && <p className="quiet">Last payment {date(l.paidAt)} · {l.daysLate>0?l.daysLate+' days late':'On time'}</p>}
        {l.hash && <a href={'https://stellar.expert/explorer/testnet/tx/'+l.hash} target="_blank" rel="noreferrer">View transaction ↗</a>}
      </article>)}
    </section>
  </>;
}
