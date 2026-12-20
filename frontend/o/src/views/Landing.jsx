import { useState, useRef } from 'react';
import { useWalletStore } from '../store/wallet';
import { ArrowRight, ArrowUpRight, Play, Wallet, ShieldCheck, ArrowLeft, BookOpen, ArrowUp, Menu, X, Plus } from 'lucide-react';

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
    <a href="/Orchid.docx" download>Research paper <ArrowUpRight size={15}/></a>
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

function PaymentTour(){
  const player = useRef(null);
  return <>
    <button className="tour-trigger" onClick={() => {
      player.current.showModal();
      const video = player.current.querySelector('video');
      video.play().catch(()=>video.focus());
    }}><Play size={16}/> Watch a payment <small>30s</small></button>
    <dialog ref={player} className="payment-tour" aria-label="Test payment walkthrough"
      onClose={e=>e.target.querySelector('video').pause()}>
      <div><strong>Your first test payment</strong>
        <button aria-label="Close video" onClick={()=>player.current.close()}><X size={21}/></button>
      </div>
      <video controls playsInline preload="none" aria-label="Silent payment walkthrough with on-screen instructions">
        <source media="(max-width: 600px)" src="/first-payment-mobile.mp4" type="video/mp4"/>
        <source src="/first-payment.mp4" type="video/mp4"/>
      </video>
      <a href="#guide" onClick={()=>player.current.close()}>Read the steps <ArrowRight size={15}/></a>
    </dialog>
  </>;
}

export function Services(){
  const launch=<a className="orchid-connect" href="/app">Open app <ArrowUpRight size={17}/></a>;
  return <PublicPage home>
    <section className="service-hero" {...motionProps}>
      <div className="orbit" aria-hidden="true"><LivingOrchid className="orbit-flower"/><i/><i/><i/></div>
      <div>
        <h1>Pay your team.<br/><span>Try it with test funds.</span></h1>
        <p>Practice sending money, holding a payment until work is delivered, or borrowing against a deposit. Orchid runs on Stellar’s practice network. No bank account or real money needed.</p>
        <div className="intro-cta">{launch}<PaymentTour/></div>
      </div>
    </section>
        <section id="products" className="learn">
          <div><h2>Services</h2><a className="guide-link" href="/docs">Read the guides <ArrowRight size={16}/></a></div>
          <div>
            <details open><summary>Payments <Plus/></summary><p>Pay one person from Dashboard, or split a budget in Payment Hub. For example, divide 100 test XLM between two teammates at 60% and 40%. For separate invoices, enter a fixed amount per person instead.</p></details>
            <details><summary><h3>Smart escrow</h3><Plus/></summary><p>Hiring a designer? Lock the payment with a deadline. The designer marks the work delivered, then you approve the release. Choose arbitration when you need independent reviewers to settle a disagreement.</p></details>
            <details><summary>Lending <Plus/></summary><p>Supply test XLM to a shared pool or deposit test USDC to borrow XLM. Interest changes as more of the pool is borrowed. A price change can put part of your deposit at risk even if you pay on time.</p></details>
            <details><summary>Markets <Plus/></summary><p>Star assets to track their USD prices. Set a target and keep Orchid visible to receive an in-app alert. Charts show exchange trades. Use Swap XLM to exchange test XLM and USDC on the Stellar testnet. Review the minimum receipt before signing.</p></details>
            <details><summary>Portfolio <Plus/></summary><p>Compare your spendable balance with funds in the pool, collateral and outstanding debt. Open Activity to find a payment receipt and verify the result on Stellar.</p></details>
          </div>
        </section>
        <section id="guide" className="learn">
          <div><h2>How it works</h2><p className="guide-summary">Follow a 1 XLM payment from setup to receipt. XLM is the unit used to pay on Stellar.</p>
            <a href="/docs#start" className="guide-link">First-time setup <ArrowRight size={16}/></a></div>
          <ol>
            <li>Set up a practice account.<p>A wallet is an app that lets you approve payments. Create a separate test account in a supported wallet, select Stellar Testnet and get free test XLM. Keep the recovery phrase private.</p></li>
            <li>Choose your wallet in Orchid.<p>Open the app and select your wallet. Connecting lets Orchid see your public address and look up your balance. No money moves at this step.</p></li>
            <li>Try a small payment.<p>In Dashboard, paste the recipient’s full Testnet address, enter 1 XLM and select Review payment. Check the amount, address and fee before you sign in your wallet.</p></li>
            <li>Find the receipt.<p>Open Activity → My history. Follow the transaction link to check the result on Stellar before you try again.</p></li>
          </ol>
        </section>
        <section id="faq" className="learn">
          <h2>FAQ</h2>
          <div>
            <details><summary>Do I need a wallet to look around?<Plus/></summary><p>You can watch the walkthrough and read the guides without an account. To send a test payment, use a Stellar wallet. Orchid never needs your bank login, card number or secret key.</p></details>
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

            <a className="services-back" href="/"><ArrowLeft size={16}/> Back to services</a>
            <h1>Choose a wallet<br/><span>for Testnet.</span></h1>
            <p>Connect a separate practice account to see its balance and try a payment. Your wallet shares a public address. Your keys stay with you.</p>
            <div className="intro-cta">
              <button className="orchid-connect" onClick={connect} disabled={isConnecting}>
                <Wallet size={19}/>{isConnecting ? 'Connecting…' : import.meta.env.MODE === 'sample' ? 'Use sample wallet' : 'Connect wallet'} <ArrowRight size={20}/>
              </button>
              <a href="/docs#start">I need a wallet <ArrowRight size={16}/></a>
            </div>
            <div className="wallet-note"><ShieldCheck size={18}/> You approve each payment in your wallet.</div>
            {(error || isConnecting) && <div role="status">{error || 'Choose a wallet to continue.'} <button onClick={resetConnection}>{error ? 'Dismiss' : 'Reset'}</button></div>}
          </div>
        </section>
  </PublicPage>;
}
