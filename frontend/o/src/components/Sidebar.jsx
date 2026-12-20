import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useWalletStore } from '../store/wallet';
import { Brand } from './Brand';
import { House, LayoutDashboard, Send, LockKeyhole, TrendingUp, X, LogOut, Copy, Check,
  ChartPie, ChartCandlestick, Activity, Scale, Gauge, Landmark } from 'lucide-react';

const groups = [
  ['Wallet', [['dashboard','Dashboard',LayoutDashboard],['payment-hub','Payment hub',Send],
    ['escrow','Escrow',LockKeyhole],['activity','Activity',Activity]]],
  ['Finance', [['markets','Markets',ChartCandlestick],['lending','Lending',TrendingUp],['credit-score','Credit score',Gauge],
    ['liquidation','Liquidation',Landmark]]],
  ['Protocol', [['arbitration','Arbitration',Scale],['overview','Analytics',ChartPie]]],
];

export default function Sidebar({ onClose }) {
  const { address, disconnect } = useWalletStore();
  const [status, setStatus] = useState('');
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setStatus('Copied');
    } catch {
      setStatus(address);
    }
    setTimeout(() => setStatus(''), 4000);
  }

  return <aside className="sidebar">
    <div className="sidebar-header">
      <Brand/>
      <button className="sidebar-close-btn" onClick={onClose} aria-label="Close menu"><X/></button>
    </div>
    <nav aria-label="Workspace">
      {groups.map(([section,items]) => <section key={section}>
        <h2>{section}</h2>
        {items.map(([path,label,Icon]) =>
          <NavLink className="nav-item" title={label} aria-label={label} key={path} to={'/' + path} onClick={onClose}>
            <Icon size={18}/><span>{label}</span>
          </NavLink>)}
      </section>)}
      <a className="nav-item" href="/" title="Services" aria-label="Services"><House size={18}/><span>Services</span></a>
    </nav>
    <div className="sidebar-footer">


      <button onClick={copyAddress} title={address} aria-label="Copy wallet address">
        <span>{address.slice(0,6)}…{address.slice(-5)}</span> {status === 'Copied' ? <Check size={16}/> : <Copy size={16}/>}
      </button>
      {status && <small role="status">{status}</small>}
      <button aria-label="Disconnect" title="Disconnect" onClick={disconnect}><LogOut size={16}/><span>Disconnect</span></button>
    </div>
  </aside>;
}
