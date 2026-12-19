import {namedPanel,panelAddresses,settlement} from '../store/testnetContracts';
import { Status, PageHeading, Switcher } from '../components/Workspace';
/**
 * Escrow.jsx — Escrow Contracts View
 *
 * This page lets buyers and sellers create and manage on-chain escrow contracts.
 *
 * What you can do here:
 *   - Create a new escrow (lock XLM in the Soroban contract)
 *   - Choose Mode A (trust-minimized, no arbitration) or Mode B (arbiter panel)
 *   - Mode B is required for amounts ≥ 500 XLM
 *   - Seller marks delivery on-chain → buyer confirms → funds released
 *   - Buyer can cancel before the deadline for a full refund
 *   - Either party can raise a dispute (Mode B only) → arbiter panel votes
 *   - Anyone can force-resolve after the dispute deadline passes
 *   - Register as an arbiter by staking XLM (redirects to Arbitration page)
 *
 * On-chain escrows (from the contract) are shown alongside local transaction records.
 * Both buyer and seller can see the same escrow — fetched by wallet address.
 */
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useWalletStore } from '../store/wallet';
import { useToast } from '../components/Toast';
import { 
  getEscrowsForUser, 
  contractMarkDelivered, 
  contractConfirmDelivery,
  contractVote,
  contractResolveDispute,
  contractGetVotes,
  contractGetRole,
  contractDispute,
  contractRegisterArbiter,
  contractGetArbiters, contractEntryStake,
} from '../store/escrow_contract';
import ConfirmModal from '../components/ConfirmModal';

export default function Escrow() {
  const { createEscrow, releaseEscrow, refundEscrow, disputeEscrow, autoReleaseEscrow, checkEscrowExpiry, transactions, address } = useWalletStore();
  const toast = useToast();
  
  const [seller, setSeller] = useState('');
  const [amount, setAmount] = useState('');
  const asset = 'XLM';
  const [description, setDescription] = useState('');
  const [expiryDays, setExpiryDays] = useState('7');
  const [panel,setPanel]=useState('');
  const [escrowMode, setEscrowMode] = useState(namedPanel?'B':'A'); // 'A' = trust-minimized, 'B' = arbitration

  // 500 XLM threshold — matches contract MODE_B_THRESHOLD
  const MODE_B_THRESHOLD_XLM = 500;
  const [isCreating, setIsCreating] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  // On-chain escrows visible to this user (as buyer OR seller OR arbitrator)
  const [onChainEscrows, setOnChainEscrows] = useState([]);
  const [loadingOnChain, setLoadingOnChain] = useState(false);
  const [votingEscrow, setVotingEscrow] = useState(null);
  const [voteDecision, setVoteDecision] = useState('Release');
  const [entryStake,setEntryStake] = useState(null);
  useEffect(()=>{ if (!namedPanel) contractEntryStake().then(setEntryStake).catch(()=>setEntryStake(null)); },[]);
  const [arbiterStake, setArbiterStake] = useState('');
  const [isRegisteringArbiter, setIsRegisteringArbiter] = useState(false);
  const [availableArbiters, setAvailableArbiters] = useState([]);
  const [tab, setTab] = useState('escrows');
  const [confirmModal, setConfirmModal] = useState(null);

  // Auto-switch to Mode B when amount exceeds threshold
  useEffect(() => {
    if (parseFloat(amount) >= MODE_B_THRESHOLD_XLM && escrowMode === 'A') {
      setEscrowMode('B');
    }
  }, [amount]);

  // Fetch available arbiters on load
  useEffect(() => {
    const fetchArbiters = async () => {
      try {
        const list = await contractGetArbiters();
        setAvailableArbiters(list || []);
      } catch (_) {}
    };
    fetchArbiters();
    const t = setInterval(fetchArbiters, 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    checkEscrowExpiry();
    const interval = setInterval(checkEscrowExpiry, 60000);
    return () => clearInterval(interval);
  }, [checkEscrowExpiry]);

  // Fetch on-chain escrows for this user (both buyer and seller roles)
  useEffect(() => {
    if (!address) return;
    const fetchOnChain = async () => {
      setLoadingOnChain(true);
      try {
        const escrows = await getEscrowsForUser(address);
        setOnChainEscrows(escrows || []);
      } catch (_) {}
      setLoadingOnChain(false);
    };
    fetchOnChain();
    const t = setInterval(fetchOnChain, 30_000);
    return () => clearInterval(t);
  }, [address]);

  const handleCreateEscrow = async (e) => {
    e.preventDefault();
    if (!seller || !amount) return;

    // Hard block: contract will reject Mode A above threshold — catch it early
    if (escrowMode === 'A' && parseFloat(amount) >= MODE_B_THRESHOLD_XLM) {
      toast.error(`Amounts ≥ ${MODE_B_THRESHOLD_XLM} XLM require Mode B. Switch mode above.`);
      return;
    }

    setIsCreating(true);
    try {
      const useArbitration = escrowMode === 'B';
      const hash = await createEscrow(seller, amount, asset, description, expiryDays, useArbitration, namedPanel?panelAddresses(panel,address,seller):[]);
      toast.txSuccess(namedPanel?'Escrow funded':useArbitration ? 'Escrow created — arbitrators assigned by protocol at dispute time' : 'Trust-minimized escrow created', hash);
      setPanel(''); setSeller(''); setAmount(''); setDescription('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleVote = async (escrowId, decision) => {
    setProcessingId(escrowId);
    try {
      await contractVote(address, escrowId, decision);
      toast.success(`Vote cast: ${decision}`);
      // Refresh escrows
      const updated = await getEscrowsForUser(address);
      setOnChainEscrows(updated || []);
      setVotingEscrow(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleFinalize = async (escrowId) => {
    setProcessingId(escrowId);
    try {
      await contractResolveDispute(address, escrowId);
      toast.txSuccess('Dispute resolved!', '');
      const updated = await getEscrowsForUser(address);
      setOnChainEscrows(updated || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleForceFinalize = async (escrowId) => {
    setConfirmModal({
      title: 'Force Resolve',
      message: 'The voting deadline has passed. This will refund the buyer.',
      confirmLabel: 'Force Resolve',
      danger: true,
      onConfirm: async () => {
        setProcessingId(escrowId);
        try {
          await contractResolveDispute(address, escrowId, true);
          toast.txSuccess('Dispute resolved!', '');
          const updated = await getEscrowsForUser(address);
          setOnChainEscrows(updated || []);
        } catch (err) {
          toast.error(err.message);
        } finally {
          setProcessingId(null);
        }
      },
    });
  };

  const handleDispute = async (escrowId) => {
    setConfirmModal({
      title: 'Raise a Dispute',
      message: namedPanel?'This will pause settlement and ask the named arbiters to vote.':'This will pause the escrow and require the arbitrator panel to vote.\n\nA dispute fee will be charged. Only raise a dispute if there is a genuine issue.',
      confirmLabel: 'Raise Dispute',
      danger: true,
      onConfirm: async () => {
        setProcessingId(escrowId);
        try {
          await contractDispute(address, escrowId);
          toast.success('Dispute raised! Arbitrators will vote.');
          const updated = await getEscrowsForUser(address);
          setOnChainEscrows(updated || []);
        } catch (err) {
          toast.error(err.message);
        } finally {
          setProcessingId(null);
        }
      },
    });
  };

  const handleRegisterArbiter = async (e) => {
    e.preventDefault();
    if (!arbiterStake) return;
    setIsRegisteringArbiter(true);
    try {
      await contractRegisterArbiter(address, arbiterStake);
      toast.success(`Registered as arbiter with ${arbiterStake} XLM stake!`);
      setArbiterStake('');
      const list = await contractGetArbiters();
      setAvailableArbiters(list || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsRegisteringArbiter(false);
    }
  };

  const handleMarkDelivered = async (id) => {
    const tx = transactions.find(t => t.id === id);
    if (!tx) return;
    setConfirmModal({
      title: 'Confirm Delivery & Release Payment',
      message: `Marking as delivered will immediately release:\n\nAmount: ${tx.amount}\nTo: ${tx.merchant}\n\nThis is irreversible. Funds will be sent to the seller now.`,
      confirmLabel: 'Release Payment',
      danger: false,
      onConfirm: async () => {
        setProcessingId(id);
        try {
          const hash = await releaseEscrow(id);
          toast.txSuccess('Delivery confirmed! Payment sent to seller.', hash);
        } catch (err) {
          toast.error(err.message);
        } finally {
          setProcessingId(null);
        }
      },
    });
  };

  const handleRefund = async (id) => {
    const tx = transactions.find(t => t.id === id);
    if (!tx) return;
    setConfirmModal({
      title: 'Refund Authorization',
      message: `Funds will be returned to your wallet:\n\nAmount: ${tx.amount}\n\nThis action is irreversible.`,
      confirmLabel: 'Refund',
      danger: true,
      onConfirm: async () => {
        setProcessingId(id);
        try {
          const hash = await refundEscrow(id);
          toast.txSuccess('Funds refunded to your wallet!', hash);
        } catch (err) {
          toast.error(err.message);
        } finally {
          setProcessingId(null);
        }
      },
    });
  };

  const getTimeRemaining = (expiresAt) => {
    if (!expiresAt) return 'N/A';
    const diff = new Date(expiresAt).getTime() - new Date().getTime();
    if (diff <= 0) return 'Expired';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${days}d ${hours}h`;
    return `${hours}h`;
  };

  const escrowTxs = transactions.filter(t => t.type === 'Create Escrow');

  const requiredPanel = Number(amount) >= 2000 ? 7 : Number(amount) >= MODE_B_THRESHOLD_XLM ? 5 : 3;
  const needsPanel = Number(amount) >= MODE_B_THRESHOLD_XLM;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <ConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />
      <PageHeading title="Escrow" action={
        <a href={`https://stellar.expert/explorer/testnet/contract/${import.meta.env.VITE_ESCROW_CONTRACT_ID}`} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-glow)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none', border: '1px solid rgba(168,85,247,0.2)', padding: '0.5rem 1rem', borderRadius: '0.5rem', flexShrink: 0 }}>
          View Contract ↗
        </a>}>
        Hold XLM until delivery. Check deadlines and review dispute terms before funding.
      </PageHeading>
      <Switcher label="Escrow" items={[[ 'escrows','Contracts'],['arbiters','Arbiters'],...(namedPanel?[]:[['become-arbiter','Register as arbiter']])]} value={tab} onChange={setTab}/>

      {/* ── BECOME ARBITER ── */}
      {tab === 'become-arbiter' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">Register as Arbiter</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Arbiters earn a share of dispute fees for majority votes. Missing a vote or voting with the minority can reduce your stake.
            </p>
            <div style={{ padding: '1rem', background: 'rgba(168,85,247,0.05)', borderRadius: '10px', border: '1px solid rgba(168,85,247,0.15)', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Minimum Stake</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#a855f7', marginTop: '0.25rem' }}>{entryStake == null ? '—' : entryStake+' XLM'}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{entryStake === 50 && 'Below 500 XLM, you can serve on one case at a time worth up to 50 XLM.'}</div>
            </div>
            <form onSubmit={handleRegisterArbiter} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label">Stake Amount (XLM)</label>
                <input type="number" step="1" min={entryStake ?? undefined} value={arbiterStake} onChange={e => setArbiterStake(e.target.value)}
                  placeholder={String(entryStake ?? "")} className="form-input" required disabled={isRegisteringArbiter} />
              </div>
              <button type="submit" disabled={!entryStake || isRegisteringArbiter || !arbiterStake} className="submit-btn">
                {isRegisteringArbiter ? 'Registering...' : 'Register as Arbiter'}
              </button>
            </form>
          </div>
          <div className="card">
            <h3 className="card-title">How Arbitration Works</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
              {[
                ['01', 'Register', 'Stake XLM to join the arbiter pool. Your address becomes eligible for protocol assignment based on stake, reputation and availability.'],
                ['02', 'Get Assigned', 'The contract checks panel availability before funding and chooses arbiters when a dispute opens.'],
                ['03', 'Vote', 'If a dispute is raised, you vote Release (pay seller) or Refund (pay buyer). One vote per escrow.'],
                ['04', 'Finalize', 'Once majority is reached, anyone calls finalize. The contract executes — no override possible.'],
              ].map(([step, title, desc]) => (
                <div key={step} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--accent-glow)', fontWeight: 700, minWidth: '2rem', paddingTop: '0.1rem' }}>STEP {step}</div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.25rem' }}>{title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── AVAILABLE ARBITERS ── */}
      {tab === 'arbiters' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 className="card-title" style={{ margin: 0 }}>Registered Arbiters</h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{availableArbiters.length} registered</div>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
            {namedPanel?'The buyer names the panel before funding. Confirm the addresses with the seller first. Registration does not lock XLM on this version.':'The protocol selects eligible arbiters at dispute time.'}
          </p>
          {availableArbiters.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No arbiters registered yet.
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead><tr><th>#</th><th>Address</th><th>Status</th></tr></thead>
                <tbody>
                  {availableArbiters.map((arb, i) => (
                    <tr key={i}>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{i + 1}</td>
                      <td className="mono" style={{ fontSize: '0.78rem' }}>{arb}</td>
                      <td>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#4ade80', background: 'rgba(34,197,94,0.1)', padding: '0.2rem 0.5rem', borderRadius: '6px' }}>
                          Eligible
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── ESCROW CONTRACTS ── */}
      {tab === 'escrows' && (<>

      <div className="escrow-desk">
        <div className="card">
          <h3 className="card-title">New contract</h3>
          <form onSubmit={handleCreateEscrow} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="escrow-recipient">Recipient</label>
              <input type="text" id="escrow-recipient" value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="Stellar address (G…)" className="form-input mono" required disabled={isCreating} />
            </div>
            
            <div className="form-group" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label className="form-label">Amount</label>
                <div className="input-wrapper" style={{ marginTop: '0.5rem' }}>
                  <input type="number" step="0.01" aria-label="Amount" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="form-input" required disabled={isCreating} />
                  <span className="input-suffix">XLM</span>
                </div>
              </div>
              <div>
                <label className="form-label">Expiry</label>
                <select className="form-input" style={{ width: '100%', marginTop: '0.5rem' }} aria-label="Expiry in days" value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} disabled={isCreating}>
                  <option value="1">24 Hours</option>
                  <option value="2">48 Hours</option>
                  <option value="7">7 Days</option>
                  <option value="30">30 Days</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="escrow-description">Description</label>
              <input type="text" id="escrow-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this payment for?" className="form-input" disabled={isCreating} />
            </div>
            {namedPanel?<div className="form-group">
              <label htmlFor="arbiter-panel" className="form-label">Arbiters</label>
              <textarea id="arbiter-panel" className="form-input" rows={3} required value={panel} disabled={isCreating}
                onChange={e=>setPanel(e.target.value)} placeholder="G…"/>
              <p className="quiet">Agree on 1, 3, 5 or 7 independent addresses with the seller. Enter one per line. A majority decides disputes.</p>
            </div>:<fieldset className="settlement">
              <legend>Settlement</legend>
              <div>
                {[['A','Deadline'],['B','Arbitration']].map(([id,label])=>
                  <label key={id}><input type="radio" name="settlement" value={id} checked={escrowMode===id}
                    disabled={isCreating || (needsPanel && id==='A')} onChange={()=>setEscrowMode(id)}/>{label}</label>)}
              </div>
              <p aria-live="polite">{escrowMode==='A'
                ? 'No arbitrator reviews this contract. Missing the deadline can affect who receives the funds.'
                : (needsPanel ? 'Arbitration is required for 500 XLM or more. ' : '') +
                  'If disputed, the contract selects ' + requiredPanel + ' arbiters.'}</p>
              {escrowMode==='B' && <p>{availableArbiters.length} registered. {availableArbiters.length < requiredPanel && 'The contract may reject this payment if too few arbiters qualify.'}</p>}
            </fieldset>}
            <button type="submit" disabled={isCreating || !seller || !amount} className="submit-btn" style={{ marginTop: '0.5rem' }}>
              {isCreating ? 'Locking funds…' : 'Lock funds'}
            </button>
          </form>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 className="card-title" style={{ margin: 0 }}>Your contracts</h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {loadingOnChain ? 'Syncing from chain...' : `${onChainEscrows.length} on-chain`}
            </div>
          </div>
          {!loadingOnChain && !onChainEscrows.length && !escrowTxs.length && <p className="quiet">Contracts you fund or receive will appear here.</p>}
          {escrowTxs.length > 0 && <details className="local-history" open={!onChainEscrows.length}>
            <summary>Created on this device · {escrowTxs.length}</summary>
          <div className="table-container" style={{ maxHeight: '500px', overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Amount</th>
                  <th>Seller</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {escrowTxs.length > 0 ? (
                  escrowTxs.map((tx, i) => {

                    return (
                      <tr key={i}>
                        <td className="mono" style={{ fontSize: '0.75rem' }}>
                          {tx.hash ? (
                            <a href={`https://stellar.expert/explorer/testnet/tx/${tx.hash}`} target="_blank" rel="noreferrer" style={{color: 'inherit'}}>
                              {tx.id}
                            </a>
                          ) : tx.id}
                        </td>
                        <td className="stat-value">{tx.amount}</td>
                        <td className="mono" style={{ fontSize: '0.7rem' }}>{tx.merchant ? `${tx.merchant.slice(0,4)}...${tx.merchant.slice(-4)}` : 'N/A'}</td>
                        <td style={{ fontSize: '0.8rem', color: getTimeRemaining(tx.expiresAt) === 'Expired' ? '#ef4444' : 'var(--text-muted)' }}>
                          {getTimeRemaining(tx.expiresAt)}
                        </td>
                        <td>
                          <Status>{tx.status}</Status>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {tx.status === 'Funded' && (
                              <>
                                {tx.escrow_id ? (
                                  <button
                                    className="action-btn"
                                    style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', background: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)', color: '#10b981' }}
                                    onClick={() => handleMarkDelivered(tx.id)}
                                    disabled={processingId === tx.id}
                                  >
                                    {processingId === tx.id ? 'Processing...' : 'Mark Delivered'}
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Legacy escrow</span>
                                )}
                                {/* Seller can request refund via contract */}
                                {tx.escrow_id && (
                                  <button className="action-btn" style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }}
                                    disabled={processingId === tx.id}
                                    onClick={async () => {
                                      setConfirmModal({
                                        title: 'Request Refund',
                                        message: 'Request a refund? The buyer will need to approve it on-chain.',
                                        confirmLabel: 'Request Refund',
                                        danger: false,
                                        onConfirm: async () => {
                                          setProcessingId(tx.id);
                                          try {
                                            await useWalletStore.getState().requestEscrowRefund(tx.id);
                                            toast.success('Refund requested. Awaiting buyer approval.');
                                          } catch (err) { toast.error(err.message); }
                                          finally { setProcessingId(null); }
                                        },
                                      });
                                    }}>
                                    Request Refund
                                  </button>
                                )}
                              </>
                            )}
                            {tx.status === 'Delivered' && (
                              <span style={{ fontSize: '0.7rem', color: '#10b981' }}>Payment sent ✓</span>
                            )}
                            {tx.status === 'Disputed' && (
                              <button
                                className="action-btn"
                                style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }}
                                onClick={() => handleRefund(tx.id)}
                                disabled={processingId === tx.id}
                              >
                                {processingId === tx.id ? 'Processing...' : 'Force Refund'}
                              </button>
                            )}
                            {!namedPanel && tx.status === 'Expired' && (
                              <button
                                className="action-btn"
                                style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(249,115,22,0.3)', color: '#f97316' }}
                                onClick={() => {
                                  setProcessingId(tx.id);
                                  autoReleaseEscrow(tx.id)
                                    .then(hash => toast.txSuccess('Auto-released to seller!', hash))
                                    .catch(err => toast.error(err.message))
                                    .finally(() => setProcessingId(null));
                                }}
                                disabled={processingId === tx.id}
                              >
                                {processingId === tx.id ? 'Processing...' : 'Auto Release'}
                              </button>
                            )}
                            {(tx.status === 'Released' || tx.status === 'Refunded' || tx.status?.includes('Refunded')) && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Settled</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No escrow contracts created yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {escrowTxs.some(tx => tx.description) && (
            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--text-main)' }}>Description</strong> {escrowTxs.find(tx => tx.description)?.description}
            </div>
          )}

          </details>}
          <div className="contracts">
                    {onChainEscrows.map((e, i) => {
                      const isBuyer = e.buyer === address;
                      const refundDue = namedPanel && e.status==='Funded' && Date.now()/1000>=Number(e.deadline);
                      const releaseDue = namedPanel && e.status==='Delivered' && Date.now()/1000>=Number(e.delivery_deadline);
                      const role = isBuyer ? 'Buyer' : 'Seller';
                      const counterparty = isBuyer ? e.seller : e.buyer;
                      const amountXlm = (Number(e.amount) / 1e7).toFixed(2);
                      return (
                        <article key={e.escrow_id ?? i}>
                          <div className="line">
                            <strong>{amountXlm} XLM</strong>
                            <Status>{e.status}</Status>
                          </div>
                          <div className="contract-meta">
                            <a href={`https://stellar.expert/explorer/testnet/contract/${import.meta.env.VITE_ESCROW_CONTRACT_ID}`} target="_blank" rel="noreferrer">#{e.escrow_id}</a>
                            <span>{role}</span>
                            <span>{e.arbitrators?.length ? 'Arbitration' : 'Deadline'}</span>
                          </div>
                          <p className="quiet">{isBuyer?'Seller':'Buyer'} <code title={counterparty}>{counterparty ? counterparty.slice(0,6)+'…'+counterparty.slice(-4) : '—'}</code></p>
                          <div className="contract-actions">
                              {(refundDue || releaseDue) && <button className="action-btn" disabled={processingId===e.escrow_id} onClick={()=>setConfirmModal({
                                title:refundDue?'Refund buyer':'Release to seller',confirmLabel:'Confirm',
                                message:'The deadline for agreement #'+e.escrow_id+' has passed. This settles '+amountXlm+' XLM.',
                                onConfirm:async()=>{
                                  setProcessingId(e.escrow_id);
                                  try{
                                    const api=await import('../store/escrow_contract');
                                    const settle=refundDue?api.contractRefundAfterDeadline:api.contractAutoReleaseAfterDelivery;
                                    const result=await settle(address,e.escrow_id);
                                    toast.txSuccess('Agreement settled',result.hash);
                                    setOnChainEscrows(await getEscrowsForUser(address));
                                  }catch(err){toast.error(err.message);}
                                  finally{setProcessingId(null);}
                                }
                              })}>{refundDue?'Refund buyer':'Release to seller'}</button>}
                              {/* Seller: mark delivered */}
                              {!isBuyer && !refundDue && e.status === 'Funded' && (
                                <button
                                  className="action-btn"
                                  style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', background: 'rgba(245,158,11,0.1)', borderColor: 'rgba(245,158,11,0.3)', color: '#f59e0b' }}
                                  disabled={processingId === e.escrow_id}
                                  onClick={async () => {
                                    setProcessingId(e.escrow_id);
                                    try {
                                      await contractMarkDelivered(address, e.escrow_id);
                                      toast.success('Delivery marked! Buyer can now confirm.');
                                      const updated = await getEscrowsForUser(address);
                                      setOnChainEscrows(updated || []);
                                    } catch (err) { toast.error(err.message); }
                                    setProcessingId(null);
                                  }}
                                >
                                  {processingId === e.escrow_id ? '...' : 'Mark Delivered'}
                                </button>
                              )}
                              {/* Buyer: cancel while Funded */}
                              {isBuyer && !refundDue && e.status === 'Funded' && (
                                <button
                                  className="action-btn"
                                  style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }}
                                  disabled={processingId === e.escrow_id}
                                  onClick={() => setConfirmModal({
                                    title: 'Cancel Escrow',
                                    message: 'Cancel this escrow and refund your wallet. Only possible before seller marks delivered.',
                                    confirmLabel: 'Cancel & Refund',
                                    danger: true,
                                    onConfirm: async () => {
                                      setProcessingId(e.escrow_id);
                                      try {
                                        const { contractCancel } = await import('../store/escrow_contract.js');
                                        await contractCancel(address, e.escrow_id);
                                        toast.txSuccess('Escrow cancelled. Funds refunded.', '');
                                        const updated = await getEscrowsForUser(address);
                                        setOnChainEscrows(updated || []);
                                      } catch (err) { toast.error(err.message); }
                                      setProcessingId(null);
                                    },
                                  })}
                                >
                                  Cancel
                                </button>
                              )}
                              {/* Buyer: confirm delivery */}
                              {isBuyer && !releaseDue && e.status === 'Delivered' && (
                                <button
                                  className="action-btn"
                                  style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', background: 'rgba(34,197,94,0.1)', borderColor: 'rgba(34,197,94,0.3)', color: '#4ade80' }}
                                  disabled={processingId === e.escrow_id}
                                  onClick={async () => {
                                    setProcessingId(e.escrow_id);
                                    try {
                                      await contractConfirmDelivery(address, e.escrow_id);
                                      toast.txSuccess('Payment released to seller!', '');
                                      const updated = await getEscrowsForUser(address);
                                      setOnChainEscrows(updated || []);
                                    } catch (err) { toast.error(err.message); }
                                    setProcessingId(null);
                                  }}
                                >
                                  {processingId === e.escrow_id ? '...' : 'Confirm & Pay'}
                                </button>
                              )}
                              {/* Either party: dispute while Funded or Delivered */}
                              {!refundDue && !releaseDue && (e.status === 'Funded' || e.status === 'Delivered') && (
                                <button
                                  className="action-btn"
                                  style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(239,68,68,0.2)', color: '#f87171' }}
                                  disabled={processingId === e.escrow_id}
                                  onClick={() => handleDispute(e.escrow_id)}
                                >
                                  Dispute
                                </button>
                              )}
                              {/* Arbitrator: vote on disputed escrow */}
                              {e.status === 'Disputed' && e.arbitrators?.includes(address) && !settlement(e) && (
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                  <button className="action-btn" style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', background: 'rgba(34,197,94,0.1)', borderColor: 'rgba(34,197,94,0.3)', color: '#4ade80' }}
                                    disabled={processingId === e.escrow_id}
                                    onClick={() => handleVote(e.escrow_id, 'Release')}>
                                    Vote Release
                                  </button>
                                  <button className="action-btn" style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }}
                                    disabled={processingId === e.escrow_id}
                                    onClick={() => handleVote(e.escrow_id, 'Refund')}>
                                    Vote Refund
                                  </button>
                                </div>
                              )}
                              {namedPanel && settlement(e)==='force_finalize' && <button className="action-btn" disabled={processingId===e.escrow_id} onClick={()=>handleForceFinalize(e.escrow_id)}>Refund after vote deadline</button>}
                              {/* Anyone: finalize after majority */}
                              {e.status === 'Disputed' && (namedPanel ? settlement(e)==='finalize' : (e.votes_release > 0 || e.votes_refund > 0)) && (
                                <button className="action-btn" style={{ fontSize: '0.7rem', padding: '0.3rem 0.5rem', background: 'rgba(168,85,247,0.1)', borderColor: 'rgba(168,85,247,0.3)', color: '#a855f7' }}
                                  disabled={processingId === e.escrow_id}
                                  onClick={() => handleFinalize(e.escrow_id)}>
                                  Finalize
                                </button>
                              )}
                          </div>
                        </article>
                      );
                    })}
          </div>
        </div>
      </div>
      </>)}
    </motion.div>
  );
}
