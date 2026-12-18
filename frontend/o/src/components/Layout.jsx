import {useAlerts} from '../store/alerts';
import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useWalletStore } from '../store/wallet';
import { useNetworkStats } from '../store/networkStats';
import Sidebar from '../components/Sidebar';
import ToastContainer from '../components/Toast';
import { Menu } from 'lucide-react';

export default function Layout() {
  const { pathname } = useLocation();
  const { address, fetchBalance } = useWalletStore();
  const { registerNode, seedLiquidityFromChain, fetchSettlementTime } = useNetworkStats();

  // Controls whether the sidebar drawer is open on mobile
  // (On desktop the sidebar is always visible via CSS)
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Once a wallet is connected, kick off background data fetching
  useEffect(() => {
    if (!address) return;

    // Register this wallet as an active node in the network stats
    registerNode(address);

    // Pull initial on-chain liquidity and settlement time
    seedLiquidityFromChain();
    fetchBalance();
    fetchSettlementTime();

    // Keep the balance fresh every 30 seconds
    const balanceInterval = setInterval(fetchBalance, 30000);

    // Refresh settlement time every 60 seconds
    // (was 10s — caused Horizon rate limits)
    const settlementInterval = setInterval(fetchSettlementTime, 60000);

    // Clean up intervals when the component unmounts or the wallet changes
    return () => {
      clearInterval(balanceInterval);
      clearInterval(settlementInterval);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  useEffect(() => {
    document.querySelector('.main-view')?.scrollTo?.(0, 0);
    setSidebarOpen(false);
  }, [pathname]);

  const market=useAlerts(Boolean(address) && pathname==="/markets");
  // Auth guard — if no wallet is connected, redirect to the landing page
  if (!address) return <Navigate to="/app" replace />;

  return (
    <div className="app-layout">
      <div className="desktop-rail"><Sidebar onClose={() => setSidebarOpen(false)}/></div>
      <div className="main-view">
        <div className="mobile-topbar">
          <Dialog.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <Dialog.Trigger className="hamburger-btn" aria-label="Open menu"><Menu size={22}/></Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="review-shade"/>
              <Dialog.Popup className="mobile-menu">
                <Dialog.Title className="sr-label">Workspace menu</Dialog.Title>
                <Sidebar onClose={()=>setSidebarOpen(false)}/>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>

        </div>
        {/* React Router renders the matched child route here */}
        <main className="workspace" data-page={pathname.slice(1)}>
          {import.meta.env.MODE === 'model' && <div className="model-note">Design preview · Sample wallet · Signing disabled <a href="/app">Replay entry</a></div>}
          <Outlet context={market}/>
        </main>
      </div>

      {/* Global toast notification container — floats over all content */}
      <ToastContainer />
    </div>
  );
}
