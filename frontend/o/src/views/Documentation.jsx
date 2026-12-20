import {useEffect,useState} from 'react';
import {ArrowRight, ArrowDown, BookOpen} from 'lucide-react';
import {PublicPage} from './Landing';
import './documentation.css';

const chapters=[
  ['start','Getting started',<>
    <p>Orchid helps you send Stellar’s native asset, XLM, to one person or a group. Start with a small test payment before using an escrow or borrowing against collateral.</p>
    <h3>What is a wallet?</h3>
    <p>A wallet is an app that holds the keys you use to approve actions. Your public address is like a payment address you can share. Anyone with your secret key or recovery phrase can control the account. Keep those details out of Orchid, messages and support requests.</p>
    <h3>Set up a separate test account</h3>
    <p>Create a new account in a wallet that supports Stellar Testnet. Switch to Testnet in the wallet’s network settings. Use its test funding option or the Friendbot tool in <a href="https://lab.stellar.org/" target="_blank" rel="noreferrer">Stellar Lab</a> with the public address. Friendbot supplies free practice XLM. You never need to buy tokens for this walkthrough.</p>
    <ol>
      <li>Choose <b>Open app</b> on the services page. Select a supported wallet such as Varial (formerly Freighter) and check that it is set to Stellar Testnet.</li>
      <li>Check the public address and available XLM in Dashboard. Leave room for the account reserve and transaction fees.</li>
      <li>Review the operation in your wallet. After signing, check Activity for the transaction hash.</li>
    </ol>
    <aside>Testnet assets have no monetary value. Use a dedicated test account. A wallet can also manage real assets on other networks. Cancel if the wallet shows Public Network or Mainnet.</aside>
    <h3>When a wallet doesn’t appear</h3>
    <p>Unlock the wallet in the same browser profile, check its site permissions and reopen the app. On a phone, use a supported wallet’s connection flow. Closing the chooser cancels the request. You can return to Services without connecting.</p>
    <a href="/app">Go to wallet setup <ArrowRight size={15}/></a>
  </>],
  ['payments','Payments and payouts',<>
    <p>Use Dashboard for a single recipient. In Payment Hub, choose a percentage split for a shared budget or a bulk payment for individually specified amounts.</p>
    <h3>Example · A 100 XLM payout</h3>
    <p>A 60% and 40% split sends 60 XLM and 40 XLM. The sender also needs enough XLM for the network fee. Check every address, including the first and last characters, and compare the total with your intended budget.</p>
    <h3>Send your first test payment</h3>
    <ol><li>Ask the recipient for a funded Stellar Testnet address. Compare the entire pasted address with the original.</li>
      <li>In Dashboard, find Send XLM. Enter 1 XLM and choose Review payment. Use Edit to make corrections.</li>
      <li>Choose Continue to wallet. Check the network, recipient, amount and fee in the wallet itself. Reject an unexpected request.</li>
      <li>Find the transaction in My history. A hash identifies the submission. Check its result before marking the invoice paid.</li></ol>
    <h3>When a payment fails</h3>
    <p>Keep enough XLM available for network fees and the account reserve. An available balance can be smaller than your total balance. For a group payment, check for duplicate entries and confirm the amounts add up to your budget.</p>
    <p>If confirmation is delayed, look up the hash before trying again. An operation can reach the network even when the browser loses its connection.</p>
  </>],
  ['escrow','Escrow and disputes',<>
    <p>The buyer chooses a seller, amount and deadline. Funding locks the agreed amount. The seller marks delivery and the buyer confirms it to release payment.</p>
    <h3>When a deadline passes</h3>
    <p>Check the agreement status first. An undelivered agreement may qualify for a refund. After delivery, the seller may qualify for release when the confirmation window closes. Eligible actions require a submitted transaction.</p>
    <h3>Arbitration</h3>
    <p>For a 10 XLM design commission, agree on the file format, delivery date and acceptance criteria first. Choose arbitration if you want reviewers to decide a dispute. Agreements of 500 XLM or more require it. Check panel availability before locking funds.</p>
    <p>On the v2 deployment the contract assigns eligible arbiters when a dispute opens. It requires three below 500 XLM, five from 500 XLM and seven from 2,000 XLM. The 50 XLM entry stake only qualifies for cases up to 50 XLM. Larger cases require full stakes of at least 500 XLM.</p>
    <h3>After a vote</h3>
    <p>Voting and settlement are separate actions. Once a majority is ready, submit the resolution and check the final transfer. Fees can reduce what the seller receives. Keep the case number and the original contract address together.</p>
    <p>Arbiters can lose part of their stake. After requesting unstake, wait seven days before claiming eligible funds. Previous stakes remain with the earlier contract.</p>
  </>],
  ['lending','Lending and risk',<>
    <p>Suppliers provide XLM to a shared pool. Borrowers deposit collateral, check their limit and select a term. Interest and overdue amounts can increase the debt. Check the amount due before signing a repayment.</p>
    <p>USDC collateral backs XLM loans in the new market. If USDC falls or XLM rises, liquidation can occur even during timely repayment. A falling health factor can make the position eligible for liquidation. A credit score alone cannot guarantee a loan. Rates can change and withdrawals depend on available liquidity.</p>
    <h3>Borrowing against test USDC</h3>
    <ol><li>In Lending, choose Borrow and enable USDC. This adds a trustline, the Stellar account setting that lets you hold a specific issuer’s token.</li>
      <li>Obtain Stellar Testnet USDC from the <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Circle faucet</a>. Check the network and issuer. Tokens on Ethereum cannot be deposited here.</li>
      <li>Deposit collateral and read the updated limit. An empty pool cannot lend even if you have enough collateral. Leave room for price changes and accrued interest.</li></ol>
    <h3>Understand the health factor</h3>
    <p>For $100 of collateral and $60 of debt, health is 0.75 × 100 ÷ 60 = 1.25. At $78 of collateral it falls to 0.975. Below 1, a liquidator may repay debt in exchange for part of the collateral. This example uses invented amounts to explain the calculation.</p>
    <p>Check your due date and outstanding XLM. Late charges accrue on unpaid principal. Overdue debt blocks new borrowing and can lower your score. After repayment, check that the loan is closed and withdraw any eligible collateral separately.</p>
    <p>Fixed deposits on the legacy pool have a maturity date. Keep the original deposit reference and check claim availability before locking funds. Early withdrawal may be unavailable.</p>
  </>],
  ['markets','Prices and swaps',<>
    <p>Kraken candles show the open, high, low and close for each interval. DIA supplies USD reference prices for browser alerts. Keep Orchid visible to receive alerts. Checks run once a minute and can miss shorter moves.</p>
    <h3>Read a candle and set an alert</h3>
    <p>The candle body spans the opening and closing prices. Its thin lines show the highest and lowest trades in the interval. Star an asset, open the alert editor and choose a threshold. An alert only tells you the condition was observed. It never places an order.</p>
    <p>Charts, lending valuations and swap quotes answer different questions. The lending pool uses the Reflector feed. A swap depends on available Stellar routes and liquidity. If no quote appears, check the asset pair and amount.</p>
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
    <h3>Why four contracts?</h3>
    <p>The rate policy prices borrowing as pool usage changes. The panel policy specifies how many reviewers a case needs. The pool and escrow contracts hold the funds and apply those rules. A policy calculation alone cannot release funds.</p>
    <p>When comparing a receipt, check the network and contract address. Two versions can have the same case number. The <a href="/Orchid.docx" download>research paper</a> lists all four Testnet identifiers and worked examples.</p>
    <h3>From review to settlement</h3>
    <p>For a contract call, the client simulates the operation to prepare the transaction. The wallet signs it and the network processes it. A successful simulation is only a preview. Check the final ledger result to confirm settlement.</p>
  </>],
  ['activity','Activity and privacy',<>
    <h3>My history or Network activity?</h3>
    <p>My history lists operations for the connected account. Network activity combines transactions from the accounts Orchid follows in this browser. Multiple operations can share one transaction hash, so the two counts may differ.</p>
    <h3>Refresh the list</h3>
    <p>Choose Sync for a fresh check. The latest submissions appear first in your local time. Select All to clear a status filter. A new check can return the same rows when there are no new transactions. If a refresh fails, saved rows stay visible.</p>
    <h3>Confirm a receipt</h3>
    <p>Open Activity and follow the explorer link for a transaction. Match its network, source, destination, asset and final status. Local history may be incomplete after switching devices or clearing browser storage.</p>
    <h3>Protect your privacy</h3>
    <p>Stellar addresses and transaction details are public. Keep private information out of memos. Never share a recovery phrase or secret key with anyone claiming to provide support.</p>
  </>]
];

export default function Documentation(){
  const [active,setActive]=useState('start');
  useEffect(()=>{
    const sections=chapters.map(([id])=>document.getElementById(id));
    const update=()=>{
      const bottom=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2;
      const current=sections.filter(el=>el.getBoundingClientRect().top<=130).at(-1);
      setActive(bottom && window.scrollY>0 ? sections.at(-1).id : current?.id || 'start');
    };
    document.getElementById(location.hash.slice(1))?.scrollIntoView?.();
    update();
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    return ()=>{
      window.removeEventListener('scroll',update);
      window.removeEventListener('resize',update);
    };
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
