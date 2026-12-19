import {useEffect,useState} from 'react';
import {ArrowRight, ArrowDown, BookOpen} from 'lucide-react';
import {PublicPage} from './Landing';
import './documentation.css';

const chapters=[
  ['start','Getting started',<>
    <p>Orchid helps you send Stellar’s native asset, XLM, to one person or a group. Start with a small test payment before using an escrow or borrowing against collateral.</p>
    <ol>
      <li>Choose <b>Open app</b> on the services page. Select a supported wallet such as Varial (formerly Freighter) and check that it is set to Stellar Testnet.</li>
      <li>Check the public address and available XLM in Dashboard. Leave room for the account reserve and transaction fees.</li>
      <li>Review the operation in your wallet. After signing, check Activity for the transaction hash.</li>
    </ol>
    <aside>Testnet assets have no monetary value. The design preview uses a sample wallet and cannot sign transactions.</aside>
  </>],
  ['payments','Payments and payouts',<>
    <p>Use Dashboard for a single recipient. In Payment Hub, choose a percentage split for a shared budget or a bulk payment for individually specified amounts.</p>
    <h3>Example · A 100 XLM payout</h3>
    <p>A 60% and 40% split sends 60 XLM and 40 XLM. The sender also needs enough XLM for the network fee. Check every address, including the first and last characters, and compare the total with your intended budget.</p>
    <p>If confirmation is delayed, look up the hash before trying again. An operation can reach the network even when the browser loses its connection.</p>
  </>],
  ['escrow','Escrow and disputes',<>
    <p>The buyer chooses a seller, amount and deadline. Funding locks the agreed amount. The seller marks delivery and the buyer confirms it to release payment.</p>
    <h3>When a deadline passes</h3>
    <p>Check the agreement status first. An undelivered agreement may qualify for a refund. After delivery, the seller may qualify for release when the confirmation window closes. Eligible actions require a submitted transaction.</p>
    <h3>Arbitration</h3>
    <p>On the current testnet deployment, the buyer names 1, 3, 5 or 7 independent arbiters before funding. Agree on the addresses with the seller. Arbiters vote on release or refund. A majority decision must be finalized. If the vote expires without a majority, a separate transaction can refund the buyer. Verify the final status and transfer in Activity. Available dispute and staking features depend on the contract version.</p>
  </>],
  ['lending','Lending and risk',<>
    <p>Suppliers provide XLM to a shared pool. Borrowers deposit collateral, check their limit and select a term. Interest and overdue amounts can increase the debt. Check the amount due before signing a repayment.</p>
    <p>USDC collateral backs XLM loans in the new market. If USDC falls or XLM rises, liquidation can occur even during timely repayment. A falling health factor can make the position eligible for liquidation. A credit score alone cannot guarantee a loan. Rates can change and withdrawals depend on available liquidity.</p>
    <p>Fixed deposits on the legacy pool have a maturity date. Keep the original deposit reference and check claim availability before locking funds. Early withdrawal may be unavailable.</p>
  </>],
  ['markets','Prices and swaps',<>
    <p>Kraken candles show the open, high, low and close for each interval. DIA supplies USD reference prices for browser alerts. Keep Orchid visible to receive alerts. Checks run once a minute and can miss shorter moves.</p>
    <h3>Review a testnet swap</h3>
    <p>Choose Swap XLM in Markets. Select XLM or test USDC as the input, enter the amount and request a quote. The Stellar route may include intermediate assets. Check the issuer, minimum receipt, network fee and any new trustline reserve.</p>
    <p>The quote expires after 60 seconds. A 0.5% slippage limit sets the minimum you agree to receive. The swap returns the output to your own wallet. Testnet liquidity can produce a very different rate from the USD chart.</p>
  </>],
  ['contracts','Smart contracts',<>
    <p>Orchid uses Stellar operations for payments and swaps. The USDC market uses an escrow contract, a lending pool and separate arbitration and interest rate policies. Your wallet authorizes transactions. Orchid’s API coordinates activity and reports metrics.</p>
    <h3>Escrow contract</h3>
    <p>Each agreement records the participants, token, amount, deadlines and status. The contract checks the requested transition before transferring funds. The dispute workflow can also require arbiter decisions.</p>
    <h3>Pool contract</h3>
    <p>The pool tracks supplied funds, collateral and outstanding loans. It applies the rules for borrowing, repayment and liquidation. The deployment that accepted a position determines which actions are available for it.</p>
    <h3>From review to settlement</h3>
    <p>For a contract call, the client simulates the operation to prepare the transaction. The wallet signs it and the network processes it. A successful simulation is only a preview. Check the final ledger result to confirm settlement.</p>
  </>],
  ['activity','Activity and privacy',<>
    <p>Open Activity and follow the explorer link for a transaction. Match its network, source, destination, asset and final status. Local history may be incomplete after switching devices or clearing browser storage.</p>
    <p>Stellar addresses and transaction details are public. Keep private information out of memos. Never share a recovery phrase or secret key with anyone claiming to provide support.</p>
  </>]
];

export default function Documentation(){
  const [active,setActive]=useState('start');
  useEffect(()=>{
    const sections=chapters.map(([id])=>document.getElementById(id));
    const update=()=>setActive(sections.filter(el=>el.getBoundingClientRect().top<130).at(-1)?.id||'start');
    document.getElementById(location.hash.slice(1))?.scrollIntoView?.();
    update();
    window.addEventListener('scroll',update,{passive:true});
    return ()=>window.removeEventListener('scroll',update);
  },[]);
  return <PublicPage docs>
    <div className="manual">
      <div className="manual-title"><BookOpen size={28}/><h1>Orchid documentation</h1>
        <p>Learn to send a payment, follow an agreement and verify what your wallet signs.</p>
      </div>
      <div className="manual-layout">
        <nav aria-label="Chapters">{chapters.map(([id,name],i)=>
          <a key={id} href={'#'+id} aria-current={active===id?'location':undefined}><span>0{i+1}</span>{name}</a>)}</nav>
        <article>{chapters.map(([id,name,content],i)=>
          <section key={id} id={id}><h2>{name}</h2>{content}
            {chapters[i+1] && <a href={'#'+chapters[i+1][0]}>Next · {chapters[i+1][1]} <ArrowDown size={15}/></a>}
          </section>)}
          <a href="/">Return to services <ArrowRight size={16}/></a>
        </article>
      </div>
    </div>
  </PublicPage>;
}
