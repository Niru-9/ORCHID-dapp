import { PageHeading } from '../components/Workspace';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useWalletStore } from '../store/wallet';
import { useToast } from '../components/Toast';
import { AlertTriangle, Zap, RefreshCw, ExternalLink } from 'lucide-react';

export default function Liquidation() {
  const { address } = useWalletStore();
  const toast = useToast();
  const [positions, setPositions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [liquidatingId, setLiquidatingId] = useState(null);
  const [borrowerInput, setBorrowerInput] = useState('');

  const fetchPosition = async (borrowerAddr) => {
    if (!borrowerAddr || borrowerAddr.length < 10) return;
    setLoading(true);
    try {
      setPositions([]);
      const { getHealthFactor, getUserLoans, liquidationQuote } = await import('../store/pool_contract.js');
      const [health,loans]=await Promise.all([getHealthFactor(borrowerAddr),getUserLoans(borrowerAddr)]);
      if(health==null || !loans)throw Error('This market cannot quote bounded liquidations.');
      const now=BigInt(Math.floor(Date.now()/1000));
      const eligible=loans.filter(l=>l.status[0]==='Active' && now>=l.originated_at+300n &&
        (health<10000n || now>=l.due_date+604800n));
      if(!eligible.length)toast.info('No loans eligible for settlement.');
      for(const loan of eligible){
        const quote=await liquidationQuote(address,borrowerAddr,loan.id);
        setPositions(rows=>[...rows,{...quote,healthFactor:Number(health)/10000}]);
      }
    } catch (err) {
      toast.error(`Failed to fetch position: ${err.message}`);
    }
    setLoading(false);
  };

  const handleLiquidate = async (position) => {
    if (!address) { toast.error('Connect your wallet first'); return; }
    setLiquidatingId(position.borrower);
    try {
      const { poolLiquidate } = await import('../store/pool_contract.js');
      const result = await poolLiquidate(address, position);
      toast.txSuccess(
        'Settlement confirmed. See the transaction for the exact USDC received.',
        result.hash
      );
      setPositions(prev => prev.filter(p => p.borrower !== position.borrower));
    } catch (err) {
      toast.error(`Liquidation failed: ${err.message}`);
    }
    setLiquidatingId(null);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <PageHeading title="Liquidation">Check a borrower’s collateral and outstanding debt before deciding whether to repay a loan.</PageHeading>
      <details className="guide"><summary>How liquidation works</summary>
        <p>A health factor below 1 signals an undercollateralized loan. A loan seven days overdue also qualifies. Quotes expire after 45 seconds. Review the debt you would repay and the collateral you would receive before signing.</p>
      </details>
      {/* Search */}
      <div className="card" style={{ marginBottom: '2rem' }}>
        <h3 className="card-title">Check a Position</h3>
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
          <input
            type="text"
            value={borrowerInput}
            onChange={e => setBorrowerInput(e.target.value)}
            placeholder="Enter borrower wallet address (G...)"
            className="form-input mono"
            style={{ flex: 1 }}
            onKeyDown={e => e.key === 'Enter' && fetchPosition(borrowerInput.trim())}
          />
          <button
            onClick={() => fetchPosition(borrowerInput.trim())}
            disabled={loading || !borrowerInput}
            className="action-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem' }}
          >
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            {loading ? 'Checking...' : 'Check'}
          </button>
        </div>
      </div>

      {/* Liquidatable positions */}
      {positions.length > 0 ? (
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '1rem' }}>Liquidatable Positions ({positions.length})</h3>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Health Factor</th>
                  <th>Loan</th>
                  <th>Maximum paid</th>
                  <th>Minimum received</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((pos, i) => (
                  <tr key={i}>
                    <td className="mono" style={{ fontSize: '0.72rem' }}>
                      <a href={`https://stellar.expert/explorer/testnet/account/${pos.borrower}`} target="_blank" rel="noreferrer"
                        style={{ color: 'var(--accent-glow)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                        {pos.borrower.slice(0, 8)}...{pos.borrower.slice(-6)} <ExternalLink size={10} />
                      </a>
                    </td>
                    <td>
                      <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '1rem' }}>
                        {pos.healthFactor.toFixed(3)}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '4px' }}>/ 1.0</span>
                    </td>
                    <td style={{ fontWeight: 600, color: '#f59e0b' }}>#{String(pos.loanId)}</td>
                    <td style={{ fontWeight: 600, color: '#ef4444' }}>{pos.cap} XLM</td>
                    <td style={{ fontWeight: 700, color: '#10b981' }}>{pos.minimum} USDC</td>
                    <td>
                      <button
                        onClick={() => handleLiquidate(pos)}
                        disabled={liquidatingId === pos.borrower}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.4rem',
                          padding: '0.4rem 0.875rem', borderRadius: '6px', border: 'none',
                          background: liquidatingId === pos.borrower ? 'rgba(239,68,68,0.3)' : '#ef4444',
                          color: '#fff', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700,
                        }}
                      >
                        <Zap size={13} />
                        {liquidatingId === pos.borrower ? 'Processing...' : 'Liquidate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="empty-state">
            <Zap size={40} color="var(--text-muted)" />
            <div className="empty-state-title">No positions loaded</div>
            <div className="empty-state-desc">Enter a borrower wallet address above to check if their position is eligible for liquidation. Positions with a health factor below 1.0 can be liquidated.</div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
