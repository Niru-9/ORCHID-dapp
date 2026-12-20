import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import App from './App';

const session = vi.hoisted(() => ({ address: null, connect: vi.fn() }));
vi.mock('./store/wallet', () => ({
  useWalletStore: () => ({
    address: session.address, fetchBalance: vi.fn(),
    balance: null,
    isConnecting: false,
    error: null,
    connect: session.connect,
    disconnect: vi.fn(),
    sendTransaction: vi.fn(),
    resetConnection: vi.fn(),
  }),
}));

const sync = vi.hoisted(() => vi.fn());
vi.mock('./store/analytics', async importOriginal => ({
  newestFirst: (await importOriginal()).newestFirst,
  useAnalytics: () => ({
    indexFromHorizon: sync,
    eventLog: [
      {txHash:'earlier',submittedAt:'2026-12-19T18:37:55Z',success:true},
      {txHash:'latest',submittedAt:'2026-12-19T18:40:22Z',success:true},
    ],
    totalVolume: 0,
    successCount: 0,
    failCount: 0,
    nodeCount: 0, registerNode: vi.fn(), seedLiquidityFromChain: vi.fn(),
    backendAccuracy: null,
    fetchBalances: vi.fn(),
    fetchBackendMetrics: vi.fn(),
    fetchSettlementTime: vi.fn(),
  }),
}));

vi.mock('./store/networkStats', () => ({
  useNetworkStats: () => ({
    knownAddresses: [],
    nodeCount: 0, registerNode: vi.fn(), seedLiquidityFromChain: vi.fn(),
    settlementTime: null,
    networkColor: '#10b981',
    fetchSettlementTime: vi.fn(),
  }),
}));

describe('App Component', () => {
  it('opens network activity newest first and requests a fresh sync', async () => {
    window.history.replaceState({}, '', '/activity?tab=network');
    session.address = 'GTESTACCOUNT';
    try {
      render(<App />);
      const button = await screen.findByRole('button', {name:'Sync'});
      expect(screen.getAllByRole('row')[1]).toHaveTextContent('latest');
      fireEvent.click(button);
      expect(sync).toHaveBeenCalledWith({force:true});
      expect(screen.getByRole('link', {name:'Services'})).toHaveAttribute('href','/');
    } finally {
      session.address = null;
      window.history.replaceState({}, '', '/');
    }
  });

  it('renders the ORCHID brand name', () => {
    render(<App />);
    expect(screen.getAllByText(/ORCHID/i).length).toBeGreaterThan(0);
  });

  it('keeps wallet connection on the app entry page', () => {
    window.history.replaceState({}, '', '/app');
    render(<App />);
    expect(session.connect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Connect wallet' }));
    expect(session.connect).toHaveBeenCalledTimes(1);
    window.history.replaceState({}, '', '/');
  });

  it('explains escrow before connecting', () => {
    render(<App />);
    expect(screen.queryByText(/Connect wallet/i)).toBeNull();
    expect(screen.getByRole('link',{name:'Open app'})).toHaveAttribute('href','/app');
    expect(screen.getByRole('link',{name:'Docs'})).toHaveAttribute('href','/docs');
    const heading = screen.getByRole('heading', { name: 'Smart escrow' });
    heading.click();
    expect(heading.closest('details')).toHaveAttribute('open');
  });
  it('opens public documentation without wallet actions',()=>{
    window.history.replaceState({}, '', '/docs');
    try {
      render(<App/>);
      expect(screen.getByRole('heading',{name:'Orchid documentation'})).toBeInTheDocument();
      expect(screen.queryByRole('button',{name:/connect wallet/i})).toBeNull();
      expect(screen.queryByRole('link',{name:'Open app'})).toBeNull();
      expect(screen.getByRole('link',{name:/^06.*Smart contracts/})).toHaveAttribute('href','#contracts');
    } finally { window.history.replaceState({}, '', '/'); }
  });
  it('shows the connected dashboard and labelled transfer fields', async () => {
    window.history.replaceState({}, '', '/app');
    session.address = 'GTESTADDRESS';
    try {
      render(<App />);
      expect(await screen.findByLabelText('Recipient address')).toBeInTheDocument();
      expect(screen.getByLabelText('Amount')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Review payment' })).toBeDisabled();
      expect(screen.getByRole('combobox', { name: 'Payment period' })).toBeInTheDocument();
      expect(screen.queryByRole('link', {name:'System status'})).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Recipient address'),{target:{value:'GRECIPIENT'}});
      fireEvent.change(screen.getByLabelText('Amount'),{target:{value:'25'}});
      fireEvent.click(screen.getByRole('button',{name:'Review payment'}));
      expect(await screen.findByRole('dialog',{name:'Review payment'})).toHaveTextContent('GRECIPIENT');
      fireEvent.click(screen.getByRole('button',{name:'Edit'}));
      expect(screen.getByLabelText('Amount')).toHaveValue(25);
      expect(screen.getByRole('link', { name: 'Credit score' })).toHaveAttribute('href', '/credit-score');
    } finally {
      session.address = null;
      window.history.replaceState({}, '', '/');
    }
  });
});
