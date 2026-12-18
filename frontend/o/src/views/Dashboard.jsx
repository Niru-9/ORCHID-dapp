import { ReviewDialog } from '../components/ConfirmModal';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Eye, EyeOff, Send, CheckCircle2, AlertCircle, ArrowRight, CornerUpRight, Layers, Split } from 'lucide-react';
import { useWalletStore } from '../store/wallet';
import { useAnalytics } from '../store/analytics';
import { useLendingStore } from '../store/lending';
import { Status, PageHeading } from '../components/Workspace';

const paymentTypes = ['Transfer', 'Routed Payment', 'Bulk Payout'];
const format = value => Number(value).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:7});

function Outflow({transactions}) {
  const [period,setPeriod] = useState(14);
  const [selected,setSelected] = useState(null);
  const days = Array.from({length:period}, (_,i) => {
    const day = new Date();
    day.setDate(day.getDate() - period + i + 1);
    return { date: day, label: day.toLocaleDateString(undefined,{month:'short',day:'numeric'}), amount:0 };
  });
  for (const tx of transactions) {
    if (tx.status !== 'Completed' || !paymentTypes.includes(tx.type)) continue;
    const day = days.find(d => d.date.toDateString() === new Date(tx.time).toDateString());
    if (day) day.amount += parseFloat(tx.amount) || 0;
  }
  const max = Math.max(...days.map(d => d.amount));
  const total = days.reduce((sum,d) => sum + d.amount,0);
  return <section className="outflow">
    <div className="line">
      <h2>Payments sent</h2>
      <select aria-label="Payment period" value={period} onChange={e => {setPeriod(Number(e.target.value));setSelected(null)}}>
        {[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}
      </select>
    </div>
    {max ? <>
      <p className="period-amount"><strong>{format(days[selected]?.amount ?? total)} XLM</strong> {days[selected]?.label || 'in this period'}</p>
      <div className="bars" onMouseLeave={()=>setSelected(null)}>
        {days.map((d,i)=><button key={i} aria-label={d.label + ', ' + format(d.amount) + ' XLM'}
          onFocus={()=>setSelected(i)} onBlur={()=>setSelected(null)} onMouseEnter={()=>setSelected(i)}
          onClick={()=>setSelected(i)} aria-pressed={selected===i}>
          <span style={{height:d.amount/max*100+'%'}}/>
        </button>)}
      </div>
      <div className="line"><small>{days[0].label}</small><small>This browser</small><small>Today</small></div>
    </> : <p>No completed payments recorded here in this period.</p>}
  </section>;
}

export default function Dashboard() {
  const { balance, sendTransaction, transactions } = useWalletStore();
  const { creditScore, loans } = useLendingStore();
  const { fetchBalances, fetchBackendMetrics } = useAnalytics();


  const [destination, setDestination] = useState('');
  const [amount, setAmount] = useState('');
  const [txHash, setTxHash] = useState(null);
  const [txStatus, setTxStatus] = useState('idle');
  const [txError, setTxError] = useState(null);

  useEffect(() => {
    fetchBalances(); fetchBackendMetrics();
    const t1 = setInterval(fetchBalances, 30_000);
    const t2 = setInterval(fetchBackendMetrics, 60_000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [fetchBalances, fetchBackendMetrics]);

  const [review,setReview] = useState(false);
  const handleSend = async () => {
    setReview(false);
    setTxStatus('pending'); setTxError(null); setTxHash(null);
    try {
      const res = await sendTransaction(destination, amount);
      setTxHash(res?.hash || res);
      setTxStatus('success');
      setDestination(''); setAmount('');
    } catch (err) {
      setTxStatus('error');
      setTxError(err.message || 'Something went wrong');
    }
  };


  const [hidden,setHidden] = useState(false);
  const active = loans.filter(l => ['Active','Partial'].includes(l.status)).length;
  return <>
    <PageHeading title="Dashboard" action={<Link to="/overview">Portfolio <ArrowUpRight size={16}/></Link>}/>
    <div className="desk">
      <div>
        <section className="cash">
          <button onClick={()=>setHidden(!hidden)} aria-label={hidden?'Show balance':'Hide balance'}>
            Wallet balance {hidden?<EyeOff size={17}/>:<Eye size={17}/>}
          </button>
          <h2>{hidden?'••••••':balance == null?'—':format(balance)} <small>XLM</small></h2>
          <Link to="/payment-hub">Split or send in bulk <ArrowRight size={16}/></Link>
        </section>
        <Outflow transactions={transactions || []}/>
      </div>
      <div>
        <div className="quick">
          <h2>Send XLM <CornerUpRight size={20}/></h2>
          <form id="quick-send" onSubmit={event => { event.preventDefault(); setReview(true); }} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label htmlFor="recipient" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, display: 'block', marginBottom: '0.5rem' }}>
                Recipient address
              </label>
              <input
                id="recipient" type="text"
                value={destination}
                onChange={e => setDestination(e.target.value)}
                placeholder="G… Stellar public key"
                className="form-input mono"
                required
                style={{ fontSize: '0.875rem' }}
              />
            </div>
            <div>
              <label htmlFor="send-amount" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, display: 'block', marginBottom: '0.5rem' }}>
                Amount
              </label>
              <div className="input-wrapper">
                <input
                  id="send-amount" type="number" min="0.0000001"
                  step="0.0000001"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="form-input large"
                  required
                />
                <div className="input-suffix">XLM</div>
              </div>
            </div>
            <button
              type="submit"
              disabled={txStatus === 'pending' || !destination || !amount}
              className="submit-btn"
              style={{ marginTop: '0.25rem' }}
            >
              {txStatus === 'pending' ? <div className="spinner" /> : <><Send size={15} /> Review payment</>}
            </button>
          </form>
          <ReviewDialog open={review} onClose={()=>setReview(false)} title="Review payment">
            <p>Send <strong>{amount} XLM</strong> to</p>
            <code className="payee">{destination}</code>
            <p>Check the recipient and fee in your wallet before signing.</p>
            <div className="review-actions">
              <button type="button" className="action-btn" onClick={()=>setReview(false)}>Edit</button>
              <button type="button" className="submit-btn" onClick={handleSend}>Continue to wallet</button>
            </div>
          </ReviewDialog>

          {txStatus === 'success' && (
            <div role="status" className="tx-status success" style={{ marginTop: '1rem' }}>
              <div className="status-flex"><CheckCircle2 size={15} /> Payment sent</div>
              <a href={`https://stellar.expert/explorer/testnet/tx/${txHash}`} target="_blank" rel="noreferrer" className="status-link">
                View on explorer ↗
              </a>
            </div>
          )}
          {txStatus === 'error' && (
            <div role="alert" className="tx-status error" style={{ marginTop: '1rem' }}>
              <div className="status-flex start">
                <AlertCircle size={15} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>Payment failed</div>
                  <div style={{ fontSize: '0.8rem', opacity: 0.85, marginTop: '0.2rem' }}>{txError}</div>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="account-links">
          <Link to="/lending?tab=borrow">Active loans <b>{active} <ArrowUpRight size={16}/></b></Link>
          <Link to="/credit-score">Credit score <b>{creditScore ?? '—'} <ArrowUpRight size={16}/></b></Link>
        </div>
      </div>
    </div>
    <section className="recent">
      <div className="line"><h2>Recent activity</h2><Link to="/activity">View all <ArrowRight size={15}/></Link></div>
      {!transactions?.length && <p>Your latest wallet actions will appear here.</p>}
      {transactions?.slice(0,5).map((tx,i)=>{
        const Icon = tx.type==='Bulk Payout'?Layers:tx.type==='Routed Payment'?Split:ArrowUpRight;
        return <div className="entry" key={tx.hash || i}><Icon size={18}/><strong>{tx.type}</strong>
          <time>{new Date(tx.time).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>
          <small><Status>{tx.status}</Status></small><b>{tx.amount}</b></div>;
      })}
    </section>
  </>;
}
