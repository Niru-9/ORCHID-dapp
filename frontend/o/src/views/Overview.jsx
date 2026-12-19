import {useLoanQuotes} from '../store/useLoanQuotes';
import {termPool} from '../store/testnetContracts';
import {collateralUnit} from '../store/stellarMarket';
import {useState, useEffect} from 'react';
import {Link} from 'react-router-dom';
import {PieChart, Pie, Cell} from 'recharts';
import {Wallet, ArrowUpRight, Landmark, LockKeyhole, Shield, CalendarDays} from 'lucide-react';
import {useAnalytics} from '../store/analytics';
import {useNetworkStats} from '../store/networkStats';
import {useWalletStore} from '../store/wallet';
import {useLendingStore} from '../store/lending';
import {PageHeading, Switcher, Metrics} from '../components/Workspace';

const xlm = n => n == null ? '—' : Number(n).toLocaleString(undefined,{maximumFractionDigits:7})+' XLM';
function Row({icon:Icon,label,value,to,color,share}) {
  const content = <><span>{Icon && <Icon size={17} style={{color}}/>}{label}{share != null && <small className="asset-share">{share.toFixed(1)}%</small>}</span><strong>{value}{to && <ArrowUpRight size={15}/>}</strong></>;
  return to ? <Link to={to} className="position">{content}</Link> : <div className="position">{content}</div>;
}

function MyPortfolio() {
  const { address, balance } = useWalletStore();
  const { loans, deposits:localDeposits, positions, positionWallet, positionError, fixedDeposits:localFixed, creditScore, fetchPoolBalance } = useLendingStore();
  const legacy=termPool || import.meta.env.MODE==='sample';
  const deposits=legacy?localDeposits:(positionWallet===address ? positions||[] : []);
  const fixedDeposits=legacy?localFixed:[];

  const [onChainCollateral, setOnChainCollateral] = useState(null);
  const [onChainHealth, setOnChainHealth] = useState(null);
  const [loading, setLoading] = useState(true);


  useEffect(() => {
    fetchPoolBalance();
    if (!address) return;
    const load = async () => {
      setLoading(true);
      try {
        const { getCollateral, getHealthFactor } = await import('../store/pool_contract.js');
        const [col, health] = await Promise.all([getCollateral(address), getHealthFactor(address)]);
        setOnChainCollateral(col !== null ? Number(col) / 1e7 : null);
        setOnChainHealth(health !== null ? Number(health) / 10000 : null);
      } catch { setOnChainHealth(null); setOnChainCollateral(null); }
      setLoading(false);
    };
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [address, fetchPoolBalance]);

  const totalSupplied   = deposits.reduce((a, d) => a + d.amount, 0);
  const {activeLoans,quotes,totalBorrowed} = useLoanQuotes(loans,address);
  const activeFDs       = fixedDeposits.filter(f => f.status === 'Active');
  const totalFDLocked   = activeFDs.reduce((a, f) => a + f.amount, 0);
  const maturedFDs      = activeFDs.filter(f => new Date(f.maturesAt) <= new Date());
  const netPosition     = totalBorrowed == null ? null : totalSupplied + totalFDLocked - totalBorrowed;
  const collateral = collateralUnit==="XLM" ? onChainCollateral : null;
  const hf              = onChainHealth;


  const assets = [
    {name:'Wallet',value:Number(balance),color:'#d9c7ff',icon:Wallet,to:'/dashboard'},
    {name:'Supplied',value:totalSupplied,color:'#9365e9',icon:Landmark,to:'/lending'},
    {name:'Fixed deposits',value:totalFDLocked,color:'#f2aedb',icon:CalendarDays,to:'/lending?tab=fixed-deposit'},
    {name:'Collateral',value:collateral,color:'#91a5bd',icon:Shield,to:'/lending?tab=borrow'}
  ];
  const held = assets.filter(asset=>asset.value>0);
  const gross = held.reduce((sum,item)=>sum+item.value,0);
  return <>
    <div className="portfolio-sheet">
      <section>
        <h2>Asset allocation</h2>{collateralUnit==="USDC" && <p className="quiet">Chart percentages cover XLM only. USDC is shown separately.</p>}
        <div className="allocation-chart">
          {held.length>0 && <PieChart width={144} height={144} aria-hidden="true">
            <Pie data={held} dataKey="value" innerRadius={55} outerRadius={68} startAngle={90} endAngle={-270} stroke="none" paddingAngle={2} isAnimationActive={false}>
              {held.map(a=><Cell key={a.name} fill={a.color}/>)}
            </Pie>
          </PieChart>}
          <div>{assets.map(a=><Row key={a.name} label={a.name} icon={a.icon} color={a.color} share={gross && a.value != null ? a.value/gross*100 : null} value={a.name==="Collateral" && collateralUnit==="USDC" && onChainCollateral!=null ? onChainCollateral+" USDC" : xlm(a.value)} to={a.to}/>)}</div>
        </div>
      </section>
      <section>
        <h2>Lending position</h2>
        <p className="net-value">{xlm(netPosition)}</p>
        <p className="quiet">Supply and fixed deposits less outstanding debt</p>
        <Row label="Debt" value={xlm(totalBorrowed)} to="/lending?tab=borrow"/>
        <Row label="Health factor" value={loading?'Checking…':hf == null?'—':hf.toFixed(2)}/>
        <Row label="Credit score" value={(creditScore ?? '—')+' / 800'} to="/credit-score"/>
      </section>
    </div>
    {hf != null && hf < 1.5 && activeLoans.length>0 && <p role="alert" className="position-warning">{hf < 1.1?'Liquidation risk.':'Low health factor.'} Review collateral and repayments.</p>}
    <section className="maturities">
      <h2>Upcoming and overdue</h2>
      {!activeLoans.length && !activeFDs.length && <p className="quiet">No loan repayments or deposit maturities are due.</p>}
      {[...activeLoans.map(l=>({date:l.dueDate,label:'Loan repayment',amount:quotes[l.id],tab:'borrow'})),
        ...activeFDs.map(f=>({date:f.maturesAt,label:'Fixed deposit',amount:f.amount,tab:'fixed-deposit'}))]
        .sort((a,b)=>new Date(a.date)-new Date(b.date)).map((item,i)=>
          <Row key={i} icon={item.tab==='borrow'?CalendarDays:LockKeyhole} label={item.label+' · '+new Date(item.date).toLocaleDateString()}
            value={xlm(item.amount)} to={'/lending?tab='+item.tab}/>)}
      {maturedFDs.length>0 && <Link to="/lending?tab=fixed-deposit">Review matured deposits →</Link>}
    </section>
  </>;
}

function NetworkStatsTab() {
  const { totalVolume, nodeCount, successCount, failCount, poolBalance, escrowBalance, ledgerSettlementSec, networkStatus, networkColor, fetchBalances, fetchSettlementTime, fetchBackendMetrics, backendAccuracy } = useAnalytics();
  const { settlementTime } = useNetworkStats();

  useEffect(() => {
    fetchBalances(); fetchSettlementTime(); fetchBackendMetrics();
    const t1 = setInterval(fetchBalances, 30_000);
    const t2 = setInterval(fetchBackendMetrics, 60_000);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [fetchBalances, fetchSettlementTime, fetchBackendMetrics]);

  const totalAttempted  = successCount + failCount;
  const accuracy        = backendAccuracy !== null && backendAccuracy !== undefined
    ? backendAccuracy.toFixed(1)
    : totalAttempted > 0 ? ((successCount / totalAttempted) * 100).toFixed(1) : '—';

  const seconds = ledgerSettlementSec || settlementTime;
  return <>
    <Metrics items={[[ 'Success rate',accuracy === '—' ? '—' : accuracy+'%'],['Ledger close',seconds ? seconds+' s' : '—'],['Wallets',nodeCount || '—']]}/>
    <section className="maturities">
      <h2>Protocol balances and volume</h2>
      <Row icon={Landmark} label="Pool liquidity" value={xlm(poolBalance)}/>
      <Row icon={LockKeyhole} label="Escrow contract incl. stakes" value={xlm(escrowBalance)}/>
      <Row icon={Wallet} label="Payment volume" value={xlm(totalVolume)}/>
    </section>
  </>;
}

export default function Overview(){
  const [tab,setTab] = useState(location.search.includes('tab=network')?'network':'portfolio');
  return <>
    <PageHeading title="Analytics" action={<Link to="/markets">Markets <ArrowUpRight size={16}/></Link>}>{tab==='portfolio'?'Track your holdings, debt and upcoming payments.':'Review Orchid activity and contract balances.'}</PageHeading>
    <Switcher label="Analytics" items={[[ 'portfolio','Portfolio'],['network','Network']]} value={tab} onChange={setTab}/>
    {tab==='portfolio'?<MyPortfolio/>:<NetworkStatsTab/>}
  </>;
}
