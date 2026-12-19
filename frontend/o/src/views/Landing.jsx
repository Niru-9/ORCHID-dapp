import { useState } from 'react';
import { useWalletStore } from '../store/wallet';
import { ArrowRight, ArrowUpRight, ArrowDown, BookOpen, ArrowUp, Menu, X, Plus } from 'lucide-react';

import { LivingOrchid } from '../components/LivingOrchid';
import { Brand } from '../components/Brand';

// Keep the page still for touch scrolling and reduced-motion preferences.
function followPointer(event) {
  if(event.pointerType!=='mouse' || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const hero=event.currentTarget;
  const bounds=hero.getBoundingClientRect();
  hero.style.setProperty('--drift-x', ((event.clientX-bounds.left)/bounds.width-.5)*24+'px');
  hero.style.setProperty('--drift-y', ((event.clientY-bounds.top)/bounds.height-.5)*18+'px');
}
function resetDrift(event) {
  event.currentTarget.style.removeProperty('--drift-x');
  event.currentTarget.style.removeProperty('--drift-y');
}
const motionProps={onPointerMove:followPointer,onPointerLeave:resetDrift};

export function PublicPage({children,home=false,docs=false}) {
  const [open,setOpen]=useState(false);
  const links = <>
    <a href="/#products">Services</a>
    <a href="/#guide">How it works</a>
    <a href="/#faq">FAQ</a>
    <a href="/Orchid_Whitepaper.docx" download>Whitepaper <ArrowUpRight size={15}/></a>
  </>;
  return (
    <div className={home?"welcome services":"welcome"} id="top" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <header>
        <div className="frame">
          <a href="/"><Brand/></a>
          <nav aria-label="Main">{links}</nav>
          <a href="/docs" className="docs-link" aria-current={docs?'page':undefined}><BookOpen size={17}/> Docs</a>
          <button className="welcome-menu" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X/> : <Menu/>}
          </button>
        </div>
        {open && <nav className="small-nav" onClick={() => setOpen(false)}>{links}</nav>}
      </header>
      <main className="frame">
        {children}
      </main>
      <footer className="frame public-end">
        <a href={docs?'/':'/docs'}>{docs?'Services':'Documentation'} <ArrowUpRight size={16}/></a>
        <a href="#top">Back to top <ArrowUp size={16}/></a>
      </footer>
    </div>
  );
}

export function Services(){
  const launch=<a className="orchid-connect" href="/app">Open app <ArrowUpRight size={17}/></a>;
  return <PublicPage home>
    <section className="service-hero" {...motionProps}>
      <div className="orbit" aria-hidden="true"><LivingOrchid className="orbit-flower"/><i/><i/><i/></div>
      <div>
        <h1>Pay your team.<br/><span>Manage your XLM.</span></h1>
        <p>Orchid brings payments, escrow and lending together in one place on Stellar.</p>
        <div className="intro-cta">{launch}</div>
      </div>
    </section>
        <section id="products" className="learn">
          <div><h2>Services</h2><a className="guide-link" href="/docs">Read the guides <ArrowRight size={16}/></a></div>
          <div>
            <details open><summary>Payments <Plus/></summary><p>Send XLM to one address, split an amount by percentage, or pay a list of recipients. In Payment Hub, review each address and the total before signing.</p></details>
            <details><summary><h3>Smart escrow</h3><Plus/></summary><p>Set a deadline and agree on delivery before releasing funds. Agree on the arbiters before funding.</p></details>
            <details><summary>Lending <Plus/></summary><p>Supply XLM to a lending pool, open a fixed deposit, or borrow against collateral.</p></details>
            <details><summary>Markets <Plus/></summary><p>Star assets to track their USD prices. Set a target and keep Orchid visible to receive an in-app alert. Charts show exchange trades. Use Swap XLM to exchange test XLM and USDC on the Stellar testnet. Review the minimum receipt before signing.</p></details>
            <details><summary>Portfolio <Plus/></summary><p>See how much XLM is available, supplied or held as collateral. Open Activity to check individual payments.</p></details>
          </div>
        </section>
        <section id="guide" className="learn">
          <h2>How it works</h2>
          <ol>
            <li>Connect your Stellar wallet.<p>Choose a supported wallet such as Varial (formerly Freighter) and check the network.</p></li>
            <li>Choose an action.<p>Send a payment, set up escrow, or explore lending terms.</p></li>
            <li>Review and sign.<p>Check the details in your wallet, approve the transaction, then follow its status in Activity.</p></li>
          </ol>
        </section>
        <section id="faq" className="learn">
          <h2>FAQ</h2>
          <div>
            <details><summary>What is Stellar Testnet?<Plus/></summary><p>It’s a practice network. Test XLM has no monetary value. Use a test wallet when exploring Testnet.</p></details>
            <details><summary>Does connecting move my funds?<Plus/></summary><p>Connecting shares your public address. You review and sign transactions separately in your wallet.</p></details>
            <details><summary>Where can I check a payment?<Plus/></summary><p>Open Activity after connecting to view your transactions and follow the explorer links for details.</p></details>
          </div>
        </section>
  </PublicPage>;
}

export default function Landing() {
  const { isConnecting, error, connect, resetConnection } = useWalletStore();
  return <PublicPage>
        <section className="bloom" {...motionProps}>
          <LivingOrchid className="flower"/>
          <div className="intro">

            <h1>Global payments<br/>on Stellar.</h1>
            <p>Pay one person or a whole team, hold funds in escrow, and manage your XLM.</p>
            <div className="intro-cta">
              <button className="orchid-connect" onClick={connect} disabled={isConnecting}>
                {isConnecting ? 'Connecting…' : import.meta.env.MODE === 'sample' ? 'Use sample wallet' : 'Connect wallet'} <ArrowRight size={20}/>
              </button>
              <a href="/#products">Explore products <ArrowDown size={17}/></a>
            </div>
            {(error || isConnecting) && <div role="status">{error || 'Choose a wallet to continue.'} <button onClick={resetConnection}>{error ? 'Dismiss' : 'Reset'}</button></div>}
          </div>
        </section>
  </PublicPage>;
}
