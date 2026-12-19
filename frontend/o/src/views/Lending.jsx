import {useLoanQuotes} from '../store/useLoanQuotes';
import {collateralUnit} from '../store/stellarMarket';
import {circleLine,availableUsdc,decimal,issuer} from '../store/dex';
import {termPool} from '../store/testnetContracts';
import { motion } from 'framer-motion';
import { Status, PageHeading, Switcher, Metrics } from '../components/Workspace';
/**
 * Lending.jsx — Earn & Borrow view.
 * Three tabs: Supply (deposit XLM to earn APY), Borrow (take a loan against collateral),
 * Fixed Deposit (lock XLM for a term at guaranteed APY).
 * All operations call the Soroban pool contract directly — no custody wallet.
 */
import { useState, useEffect } from 'react';
import { useWalletStore } from '../store/wallet';
import { useLendingStore, FD_APY, CREDIT_GATE, calcRepayAmount, calcFdPayout } from '../store/lending';
import { useToast } from '../components/Toast';

const MS_PER_DAY = 86_400_000;
const TERM_LABELS = { 30:'30 Days', 90:'90 Days', 180:'6 Months', 365:'1 Year', 1095:'3 Years', 1825:'5 Years' };

function daysUntil(iso) {
  const diff = new Date(iso) - Date.now();
  if (diff <= 0) return 'Overdue';
  const d = Math.floor(diff / MS_PER_DAY);
  const h = Math.floor((diff % MS_PER_DAY) / 3_600_000);
  return d > 0 ? `${d}d ${h}h` : `${h}h`;
}

function daysLateNow(iso) {
  const diff = Date.now() - new Date(iso);
  return diff > 0 ? Math.ceil(diff / MS_PER_DAY) : 0;
}

export default function Lending() {
  const { supplyLendingPool, withdrawSupply, depositCollateral, borrowFunds, createFixedDeposit, repayLoan, address } = useWalletStore();
  const { loans: history, deposits:localDeposits, positions, positionWallet, positionError, fixedDeposits:localFixed, creditScore, borrowRate, supplyApy, poolBalance, poolFree, poolUtilization, fetchPoolBalance, claimFd } = useLendingStore();
  const legacy=termPool || import.meta.env.MODE==='sample';
  const deposits=legacy?localDeposits:(positionWallet===address ? positions||[] : []);
  const fixedDeposits=legacy?localFixed:[];
  const toast = useToast();
  const {balances,balanceOwner,enableUsdc,fetchBalance}=useWalletStore();
  const line=circleLine(balances);
  const ready=balanceOwner===address && !!address;
  const available=ready?availableUsdc(line):0n;
  const [checking,setChecking]=useState(false);
  async function checkUsdc(){
    setChecking(true);
    try{
      if(ready && !line)await enableUsdc();
      else await fetchBalance();
    }catch(e){toast.error(e.message);}
    finally{setChecking(false);}
  }
  const loans = history.filter(l=>l.borrower===address && l.pool===import.meta.env.VITE_POOL_CONTRACT_ID);
  const {quotes} = useLoanQuotes(history,address);
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(location.search).get('tab');
    return (termPool ? ['borrow','fixed-deposit'] : ['borrow']).includes(requested) ? requested : 'supply';
  });
  const [supplyAmt, setSupplyAmt] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('');
  const [supplyAsset, setSupplyAsset] = useState('XLM');
  const [isSupplying, setIsSupplying] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [collateralAmt, setCollateralAmt] = useState('');
  const [isDepositingCollateral, setIsDepositingCollateral] = useState(false);
  const [onChainCollateral, setOnChainCollateral] = useState(null);
  const [onChainHealth, setOnChainHealth] = useState(null);
  const [onChainMaxBorrow, setOnChainMaxBorrow] = useState(null);
  const [borrowAmt, setBorrowAmt] = useState('');
  const [borrowTerm, setBorrowTerm] = useState(30);
  const paymentType = 'One-Time Payment';
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [repayingId, setRepayingId] = useState(null);
  const [partialAmt, setPartialAmt] = useState('');
  const [fdAmt, setFdAmt] = useState('');
  const [fdAsset, setFdAsset] = useState('XLM');
  const [fdTerm, setFdTerm] = useState(365);
  const [isDepositing, setIsDepositing] = useState(false);

  useEffect(() => {
    fetchPoolBalance();
    const t = setInterval(fetchPoolBalance, 60_000);
    return () => clearInterval(t);
  }, [fetchPoolBalance]);

  // Fetch on-chain collateral, health factor, max borrow when address changes
  useEffect(() => {
    if (!address) return;
    const fetchOnChain = async () => {
      try {
        const { getCollateral, getHealthFactor, getMaxBorrow } = await import('../store/pool_contract.js');
        const [col, health, maxB] = await Promise.all([
          getCollateral(address),
          getHealthFactor(address),
          getMaxBorrow(address),
        ]);
        setOnChainCollateral(col !== null ? Number(col) / 1e7 : 0);
        setOnChainHealth(health !== null ? Number(health) / 10000 : null);
        setOnChainMaxBorrow(maxB !== null ? Number(maxB) / 1e7 : 0);
      } catch (_) {}
    };
    fetchOnChain();
    const t = setInterval(fetchOnChain, 30_000);
    return () => clearInterval(t);
  }, [address]);

  const baseBorrowApy = borrowRate;
  const borrowRateColor = baseBorrowApy >= 20 ? '#ef4444' : baseBorrowApy >= 16 ? '#eab308' : '#22c55e';
  const borrowPreview = borrowAmt && baseBorrowApy != null ? calcRepayAmount(parseFloat(borrowAmt) || 0, baseBorrowApy, borrowTerm, 0) : null;
  const fdApy = FD_APY[fdTerm] ?? 5.7;
  const fdPayout = fdAmt ? calcFdPayout(parseFloat(fdAmt) || 0, fdApy, fdTerm) : null;
  const activeLoans = loans.filter(l => l.status === 'Active' || l.status === 'Partial');

  const handleSupply = async (e) => {
    e.preventDefault(); setIsSupplying(true);
    try { const h = await supplyLendingPool(supplyAmt, supplyAsset); toast.txSuccess(`Supplied ${supplyAmt} XLM to pool!`, h); setSupplyAmt(''); }
    catch (err) { toast.error(err.message); } finally { setIsSupplying(false); }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault(); setIsWithdrawing(true);
    try { const h = await withdrawSupply(withdrawAmt); toast.txSuccess(`Withdrawn ${withdrawAmt} XLM + interest!`, h); setWithdrawAmt(''); }
    catch (err) { toast.error(err.message); } finally { setIsWithdrawing(false); }
  };

  const handleDepositCollateral = async (e) => {
    e.preventDefault(); setIsDepositingCollateral(true);
    try {
      const h = await depositCollateral(collateralAmt);
      toast.txSuccess(`${collateralAmt} ${collateralUnit} collateral deposited!`, h);
      setCollateralAmt('');
      // Refresh on-chain values
      const { getCollateral, getHealthFactor, getMaxBorrow } = await import('../store/pool_contract.js');
      const [col, health, maxB] = await Promise.all([getCollateral(address), getHealthFactor(address), getMaxBorrow(address)]);
      setOnChainCollateral(col !== null ? Number(col) / 1e7 : 0);
      setOnChainHealth(health !== null ? Number(health) / 10000 : null);
      setOnChainMaxBorrow(maxB !== null ? Number(maxB) / 1e7 : 0);
    } catch (err) { toast.error(err.message); } finally { setIsDepositingCollateral(false); }
  };

  const handleBorrow = async (e) => {
    e.preventDefault(); setIsBorrowing(true);
    try {
      const id = await borrowFunds(borrowAmt, 'XLM', borrowTerm, paymentType);
      toast.success(`Loan approved. Check the current payoff before repayment.`);
      setBorrowAmt('');
    } catch (err) { toast.error(err.message); } finally { setIsBorrowing(false); }
  };

  const handleRepay = async (loanId, partial) => {
    setRepayingId(loanId);
    try {
      const r = await repayLoan(loanId, partial || undefined);
      r.pendingRefresh ? toast.txSuccess('Payment confirmed. Refresh to check the balance.',r.hash) : r.isFullyRepaid
        ? toast.txSuccess('Loan repaid.', r.hash)
        : toast.txSuccess('Partial repayment recorded.', r.hash);
      setPartialAmt('');
    } catch (err) { toast.error(err.message); } finally { setRepayingId(null); }
  };

  const handleFd = async (e) => {
    e.preventDefault(); setIsDepositing(true);
    try { const h = await createFixedDeposit(fdAmt, fdAsset, fdTerm, fdApy); toast.txSuccess(`FD locked! Payout at maturity: ${fdPayout} ${fdAsset}`, h); setFdAmt(''); }
    catch (err) { toast.error(err.message); } finally { setIsDepositing(false); }
  };

  const handleClaimFd = async (fdId) => {
    const { address } = useWalletStore.getState();
    try {
      const p = await claimFd(fdId, address);
      toast.success(`FD payout of ${p} XLM sent to your wallet!`);
    } catch (err) { toast.error(err.message); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeading title="Lending" action={
        <a href={`https://stellar.expert/explorer/testnet/contract/${import.meta.env.VITE_POOL_CONTRACT_ID}`} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-glow)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none', border: '1px solid rgba(168,85,247,0.2)', padding: '0.5rem 1rem', borderRadius: '0.5rem', flexShrink: 0 }}>
          View Contract ↗
        </a>}>
        {termPool ? 'Legacy pool · Repayments and withdrawals only.' : 'Supply XLM or borrow XLM against '+collateralUnit+'.'}
      </PageHeading>
      <Metrics items={[
        ['Total supplied',poolBalance != null ? poolBalance.toLocaleString(undefined,{maximumFractionDigits:2})+' XLM' : '—'],
        ['Utilization',poolUtilization == null ? '—' : poolUtilization+'%'],['Est. supply APR',supplyApy == null ? '—' : supplyApy+'%'],['Credit score',creditScore ?? '—']
      ]}/>
      {activeLoans.some(l => daysLateNow(l.dueDate) > 0) && (
        <div style={{ padding: '0.75rem 1rem', marginBottom: '1.5rem', borderRadius: '8px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', fontSize: '0.85rem', color: '#ef4444' }}>
          ⚠ A saved loan is past due. Check the current payoff before signing.
        </div>
      )}

      {creditScore != null && creditScore < CREDIT_GATE && (
        <div style={{ padding: '0.75rem 1rem', marginBottom: '1.5rem', borderRadius: '8px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', fontSize: '0.85rem', color: '#ef4444' }}>
          🚫 Credit score too low ({creditScore}/{CREDIT_GATE} minimum). Repay existing loans to restore borrowing access.
        </div>
      )}

      <Switcher label="Lending action" items={[[ 'supply','Supply'],['borrow','Borrow'],...(termPool ? [['fixed-deposit','Fixed deposit']] : [])]} value={tab} onChange={setTab}/>
      {/* SUPPLY */}
      {tab === 'supply' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">Supply XLM</div>
              <p className="card-subtitle">Suppliers share 80% of interest paid. Idle funds earn no interest. Withdrawals depend on available liquidity.{poolFree != null && ' Available now · '+poolFree.toLocaleString(undefined,{maximumFractionDigits:7})+' XLM'}</p>
              <form onSubmit={handleSupply} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="form-group">
                  <label className="form-label">Amount</label>
                  <div className="input-wrapper">
                    <input type="number" step="0.01" min="0.01" aria-label="Supply amount" value={supplyAmt} onChange={e => setSupplyAmt(e.target.value)} placeholder="0.00" className="form-input large" required disabled={isSupplying} />
                    <select className="input-suffix" style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-main)' }} aria-label="Supply asset" value={supplyAsset} onChange={e => setSupplyAsset(e.target.value)}><option value="XLM">XLM</option></select>
                  </div>
                </div>
                <button type="submit" disabled={isSupplying || !supplyAmt || termPool} className="submit-btn">{isSupplying ? 'Supplying...' : 'Supply'}</button>
              </form>
            </div>

            <div className="card">
              <div className="card-title">Withdraw XLM</div>
              <div className="card-subtitle">
                Withdraw from your share of the pool, including accrued interest.
              </div>
              <form onSubmit={handleWithdraw} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="form-group">
                  <label className="form-label">Amount</label>
                  <input type="number" step="0.0000001" min="0.0000001" aria-label="Withdrawal amount" value={withdrawAmt} onChange={e => setWithdrawAmt(e.target.value)} placeholder="0.00" className="form-input large" required disabled={isWithdrawing} />
                </div>
                <button type="submit" disabled={isWithdrawing || !withdrawAmt} className="submit-btn" style={{ backgroundImage: 'linear-gradient(45deg,var(--primary),#0ea5e9)' }}>
                  {isWithdrawing ? 'Withdrawing...' : 'Withdraw'}
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">{legacy?'Supply history':'Current supply position'}</h3>
            <div className="table-container">
              <table>
                <thead><tr><th>ID</th><th>Amount</th><th>Entry APR</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {deposits.length > 0 ? deposits.map((d, i) => (
                    <tr key={i}>
                      <td className="mono" style={{ fontSize: '0.75rem' }}>{d.hash ? <a href={`https://stellar.expert/explorer/testnet/tx/${d.hash}`} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-glow)' }}>{d.id}</a> : d.id}</td>
                      <td style={{ color: 'var(--text-main)', fontWeight: 600 }}>{d.amount} {d.asset}</td>
                      <td style={{ color: 'var(--primary)' }}>{d.apy == null ? '—' : d.apy+'%'}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(d.time).toLocaleDateString()}</td>
                      <td><Status>{d.status}</Status></td>
                    </tr>
                  )) : <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No supplies yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* BORROW */}
      {tab === 'borrow' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* Collateral Panel */}
          <div className="card" style={{ border: '1px solid rgba(168,85,247,0.2)', background: 'rgba(168,85,247,0.04)' }}>
            <h3 className="card-title" style={{ marginBottom: '1rem' }}>Collateral</h3>
            {collateralUnit==="USDC" && <>
              <p className="quiet">Deposit Circle USDC from your Stellar Testnet wallet. Borrow up to 66% of its value in XLM, subject to pool liquidity.</p>
              <details className="guide"><summary>Collateral and liquidation</summary>
                <p>Reflector prices both tokens. Above 75% loan-to-value, a liquidator can repay debt in exchange for USDC plus an incentive, even if payments are current. The pool aims to restore a health factor of 1.10.</p>
                <p style={{overflowWrap:'anywhere'}}>Circle test issuer · {issuer}</p>
              </details>
              <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:12,margin:'1rem 0'}}>
                <strong>Available · {ready?decimal(available).replace(/\.?0+$/,''):'—'} USDC</strong>
                <button className="action-btn" disabled={checking} onClick={checkUsdc}>{ready&&!line?'Enable USDC':'Refresh balance'}</button>
                {ready&&line&&available===0n&&<a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Get test USDC ↗</a>}
              </div>
              {ready&&!line&&<p className="quiet">Enabling USDC opens a trustline. A Stellar reserve and network fee apply.</p>}
              {ready&&line&&!line.is_authorized&&<p role="alert">This USDC trustline is not authorized.</p>}
            </>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Collateral Locked</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--primary)', marginTop: '0.25rem' }}>
                  {onChainCollateral !== null ? `${onChainCollateral.toFixed(2)} ${collateralUnit}` : 'Loading...'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Health Factor</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 700, marginTop: '0.25rem',
                  color: onChainHealth === null ? 'var(--text-muted)' : onChainHealth >= 1.5 ? 'var(--text-main)' : onChainHealth >= 1.1 ? '#f59e0b' : '#ef4444' }}>
                  {onChainHealth !== null ? (onChainHealth > 1e20 ? 'No debt' : onChainHealth.toFixed(2)) : '—'}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Liquidation below 1.0</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Max Borrow</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--primary)', marginTop: '0.25rem' }}>
                  {onChainMaxBorrow !== null ? `${onChainMaxBorrow.toFixed(2)} XLM` : 'Loading...'}
                </div>
              </div>
            </div>
            <form onSubmit={handleDepositCollateral} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <label className="form-label">Collateral in {collateralUnit}</label>
                <input type="number" step="0.0000001" min="0.0000001" max={legacy?undefined:decimal(available)} aria-label="Collateral amount" value={collateralAmt} onChange={e => setCollateralAmt(e.target.value)}
                  placeholder="0.00" className="form-input" style={{ marginTop: '0.5rem' }} disabled={isDepositingCollateral} />
              </div>
              <button type="submit" disabled={isDepositingCollateral || !collateralAmt || termPool || (!legacy&&!available)} className="action-btn"
                style={{ background: 'rgba(168,85,247,0.1)', borderColor: 'rgba(168,85,247,0.3)', color: 'var(--primary)', padding: '0.75rem 1.25rem', marginBottom: '0' }}>
                {isDepositingCollateral ? 'Depositing...' : 'Add Collateral'}
              </button>
            </form>
            {/* Withdraw collateral — only shown when user has collateral on-chain */}
            {onChainCollateral > 0 && (
              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '0.75rem', alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}>
                  <label className="form-label" style={{ color: '#f59e0b' }}>Withdrawal in {collateralUnit}</label>
                  <input type="number" step="0.0000001" min="0.0000001" id="withdraw-collateral-input"
                    placeholder={`Max: ${onChainCollateral.toFixed(2)}`} className="form-input" style={{ marginTop: '0.5rem' }} />
                </div>
                <button className="action-btn" style={{ borderColor: 'rgba(245,158,11,0.3)', color: '#f59e0b', padding: '0.75rem 1.25rem' }}
                  onClick={async () => {
                    const amt = document.getElementById('withdraw-collateral-input')?.value;
                    if (!amt || parseFloat(amt) <= 0) return;
                    try {
                      const { poolWithdrawCollateral } = await import('../store/pool_contract.js');
                      const result = await poolWithdrawCollateral(address, amt);
                      toast.txSuccess(`${amt} ${collateralUnit} collateral withdrawn!`, result.hash);
                      document.getElementById('withdraw-collateral-input').value = '';
                      const { getCollateral, getHealthFactor, getMaxBorrow } = await import('../store/pool_contract.js');
                      const [col, health, maxB] = await Promise.all([getCollateral(address), getHealthFactor(address), getMaxBorrow(address)]);
                      setOnChainCollateral(col !== null ? Number(col) / 1e7 : 0);
                      setOnChainHealth(health !== null ? Number(health) / 10000 : null);
                      setOnChainMaxBorrow(maxB !== null ? Number(maxB) / 1e7 : 0);
                    } catch (err) { toast.error(err.message); }
                  }}>
                  Withdraw
                </button>
              </div>
            )}
          </div>

          <div className="grid-2">
          <div className="card">
            <div className="card-title">Borrow XLM</div>
            <div className="card-subtitle">
              Rates vary with pool use. Add collateral before borrowing. {termPool
                ? 'The current testnet pool charges 1.5% of the original principal for each full two days overdue.'
                : 'Late loans incur an extra 10 percentage points annually for seven days, then 15. A liquidator can settle overdue debt after seven days or an unhealthy position earlier.'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <div style={{ padding: '0.75rem', background: 'rgba(0,0,0,0.2)', borderRadius: '10px', border: `1px solid ${borrowRateColor}33` }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Borrow Rate</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: borrowRateColor }}>{baseBorrowApy == null ? '—' : baseBorrowApy+'% APR'}</div>
              </div>
              <div style={{ padding: '0.75rem', background: 'rgba(168,85,247,0.06)', borderRadius: '10px', border: '1px solid rgba(168,85,247,0.12)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Max Borrow</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>{onChainMaxBorrow == null ? '—' : onChainMaxBorrow.toFixed(2)+' XLM'}</div>
              </div>
            </div>
            <form onSubmit={handleBorrow} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Amount (XLM)</label>
                  <input type="number" step="0.01" min="0.01" aria-label="Loan amount" value={borrowAmt} onChange={e => setBorrowAmt(e.target.value)} placeholder="0.00" className="form-input" style={{ marginTop: '0.5rem' }} required disabled={isBorrowing} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Term</label>
                  <select className="form-input" style={{ marginTop: '0.5rem' }} value={borrowTerm} onChange={e => setBorrowTerm(parseInt(e.target.value))} disabled={isBorrowing}>
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={180}>180 Days</option>
                  </select>
                </div>
              </div>

              {borrowPreview && (
                <div style={{ padding: '0.75rem 1rem', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Estimated at current rate</span>
                  <span style={{ fontWeight: 700 }}>{borrowPreview} XLM</span>
                </div>
              )}
              <button type="submit" disabled={isBorrowing || !borrowAmt || termPool || !onChainMaxBorrow} className="submit-btn">
                {isBorrowing ? 'Processing...' : 'Request Loan'}
              </button>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Loan history</h3>
            <p className="quiet">{!termPool && "Full repayment allows up to 0.01% plus one stroop for accrued interest. The contract returns any unused amount immediately. "}{legacy?'Legacy history only includes verified local records.':positionError?'Could not refresh positions. Saved records may be outdated.':'Loan records refresh from Stellar every minute.'}</p>
            <div className="table-container" style={{ maxHeight: '480px', overflowY: 'auto' }}>
              <table>
                <thead><tr><th>ID</th><th>Amount</th><th>Opening rate</th><th>Due</th><th>Remaining</th><th>Action</th></tr></thead>
                <tbody>
                  {loans.length > 0 ? loans.map((loan, i) => {
                    const late = daysLateNow(loan.dueDate);

                    const remaining = quotes[loan.id];
                    const isActive = loan.status === 'Active' || loan.status === 'Partial';
                    const effectiveRate = loan.apy;
                    return (
                      <tr key={i}>
                        <td className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent-glow)' }}>{loan.contract_loan_id || loan.id.slice(-8)}</td>
                        <td style={{ fontWeight: 600 }}>{loan.amount} {loan.asset}</td>
                        <td style={{ color: late > 0 ? '#ef4444' : '#eab308' }}>{effectiveRate.toFixed(1)}%{late > 0 ? '⚠' : ''}</td>
                        <td style={{ fontSize: '0.8rem', color: late > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: late > 0 ? 700 : 400 }}>
                          {!isActive ? new Date(loan.dueDate).toLocaleDateString() : late > 0 ? `${late}d late` : daysUntil(loan.dueDate)}
                        </td>
                        <td style={{ fontSize: '0.85rem', fontWeight: 600 }}>{!isActive ? '0 XLM' : remaining == null ? '—' : remaining+' XLM'}</td>
                        <td>
                          {isActive ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                              <button onClick={() => handleRepay(loan.id)} disabled={repayingId === loan.id}
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', border: 'none', background: 'var(--accent-glow)', color: '#fff', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600 }}>
                                {repayingId === loan.id ? '...' : 'Full Repay'}
                              </button>
                              <div style={{ display: 'flex', gap: '0.25rem' }}>
                                <input type="number" step="0.01" placeholder="Partial XLM" aria-label="Partial repayment" value={partialAmt} onChange={e => setPartialAmt(e.target.value)}
                                  style={{ width: '80px', padding: '0.25rem 0.4rem', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'rgba(0,0,0,0.3)', color: '#fff', fontSize: '0.7rem' }} />
                                <button onClick={() => handleRepay(loan.id, partialAmt)} disabled={!partialAmt || repayingId === loan.id}
                                  style={{ padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.7rem' }}>
                                  Partial
                                </button>
                              </div>
                            </div>
                          ) : (
                            <Status>{loan.status}</Status>
                          )}
                        </td>
                      </tr>
                    );
                  }) : <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No loans yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* FIXED DEPOSIT */}
      {tab === 'fixed-deposit' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">New deposit</h3>
            <p style={{ fontSize: '0.875rem', marginBottom: '1.5rem', color: 'var(--text-muted)' }}>Lock funds for a fixed term. Principal + interest released at maturity.</p>
            <div style={{ padding: '1rem', background: 'rgba(34,197,94,0.05)', borderRadius: '12px', border: '1px solid rgba(34,197,94,0.1)', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fixed APY</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#22c55e' }}>{fdApy}%</div>
            </div>
            <form onSubmit={handleFd} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label">Amount</label>
                <div className="input-wrapper">
                  <input type="number" step="0.01" min="0.01" aria-label="Deposit amount" value={fdAmt} onChange={e => setFdAmt(e.target.value)} placeholder="0.00" className="form-input large" required disabled={isDepositing} />
                  <select className="input-suffix" style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-main)' }} value={fdAsset} onChange={e => setFdAsset(e.target.value)}><option value="XLM">XLM</option></select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Lock Term</label>
                <select className="form-input" value={fdTerm} onChange={e => setFdTerm(parseInt(e.target.value))} disabled={isDepositing}>
                  {Object.entries(TERM_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              {fdPayout && (
                <div style={{ padding: '0.75rem 1rem', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Payout at maturity</span>
                  <span style={{ fontWeight: 700, color: '#22c55e' }}>{fdPayout} {fdAsset}</span>
                </div>
              )}
              <button type="submit" disabled={isDepositing || !fdAmt || termPool} className="submit-btn" style={{ backgroundImage: 'linear-gradient(45deg,#22c55e,#16a34a)' }}>
                {isDepositing ? 'Locking...' : 'Lock in Fixed Deposit'}
              </button>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">My Fixed Deposits</h3>
            <div className="table-container" style={{ maxHeight: '480px', overflowY: 'auto' }}>
              <table>
                <thead><tr><th>ID</th><th>Locked</th><th>Term</th><th>APY</th><th>Payout</th><th>Matures</th><th></th></tr></thead>
                <tbody>
                  {fixedDeposits.length > 0 ? fixedDeposits.map((fd, i) => {
                    const matured = new Date(fd.maturesAt) <= new Date();
                    return (
                      <tr key={i}>
                        <td className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent-glow)' }}>
                          {fd.hash ? <a href={`https://stellar.expert/explorer/testnet/tx/${fd.hash}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{fd.id.slice(-8)}</a> : fd.id.slice(-8)}
                        </td>
                        <td style={{ fontWeight: 600, color: '#22c55e' }}>{fd.amount} {fd.asset}</td>
                        <td style={{ fontSize: '0.8rem' }}>{TERM_LABELS[fd.term] || `${fd.term}d`}</td>
                        <td style={{ color: '#22c55e' }}>{fd.apy}%</td>
                        <td style={{ fontWeight: 600 }}>{fd.payout} {fd.asset}</td>
                        <td style={{ fontSize: '0.8rem', color: matured ? 'var(--text-main)' : 'var(--text-muted)' }}>{matured ? 'Matured ✓' : daysUntil(fd.maturesAt)}</td>
                        <td>
                          {fd.status === 'Active' && matured
                            ? <button onClick={() => handleClaimFd(fd.id)} style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', border: 'none', background: '#22c55e', color: '#fff', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600 }}>Claim</button>
                            : <Status>{fd.status}</Status>}
                        </td>
                      </tr>
                    );
                  }) : <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No fixed deposits yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
