// Read-only. Never infer settlement from a matching amount alone.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const dotenv=require('dotenv');
const {StrKey}=require('@stellar/stellar-sdk');
dotenv.config({path:join(__dirname,'../.env'),quiet:true});
const db=require('../db');
const env=dotenv.parse(readFileSync(join(__dirname,'../../frontend/o/.env')));
const senders={pool:env.VITE_POOL_ADDRESS,escrow:env.VITE_ESCROW_ADDRESS};
const memo={borrow:'Orchid Loan',escrow_release:'Orchid Escrow Release',escrow_refund:'Orchid Escrow Refund'};
const origin='https://horizon-testnet.stellar.org';
async function query(path){
  const response=await fetch(origin+path,{signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Horizon '+response.status);
  return (await response.json())._embedded.records;
}
async function run(){
  const jobs=(await db.getAllDisbursements()).filter(j=>j.status==='pending');
  const first=(await query('/ledgers?order=asc&limit=1'))[0];
  console.log('History begins',first.closed_at);
  const indexed=new Set(await db.redis.smembers('orchid:tx_hashes'));
  const incoming=new Map();
  for(const recipient of new Set(jobs.map(j=>j.recipient))){
    if(!StrKey.isValidEd25519PublicKey(recipient))throw Error('Invalid recipient');
    const since=Math.min(...jobs.filter(j=>j.recipient===recipient).map(j=>Date.parse(j.createdAt||j.releaseAt)))-60000;
    let cursor='';
    const rows=[];
    for(let i=0;i<25;i++){
      const page=await query('/accounts/'+recipient+'/payments?join=transactions&limit=200&order=desc'+cursor);
      rows.push(...page.filter(p=>p.transaction_successful && p.type==='payment' && p.to===recipient && p.asset_type==='native'));
      if(page.length<200||Date.parse(page.at(-1).created_at)<since)break;
      if(i===24)throw Error('Incomplete recipient history');
      cursor='&cursor='+page.at(-1).paging_token;
    }
    incoming.set(recipient,rows);
  }
  for(const [kind,sender] of Object.entries(senders)){
    if(!StrKey.isValidEd25519PublicKey(sender))throw Error('Missing public custody address');
    const rows=jobs.filter(j=>j.fromAccount===kind);
    if(!rows.length)continue;
    const since=Math.min(...rows.map(j=>Date.parse(j.createdAt||j.releaseAt)))-60000;
    const payments=[];
    let cursor='',oldest=Infinity;
    for(let i=0;i<50;i++){
      const page=await query('/accounts/'+sender+'/payments?join=transactions&limit=200&order=desc'+cursor);
      if(!page.length)break;
      for(const p of page){
        oldest=Math.min(oldest,Date.parse(p.created_at));
        if(p.transaction_successful&&p.type==='payment'&&p.asset_type==='native'&&p.from===sender) payments.push(p);
      }
      if(page.length<200||oldest<since)break;
      if(i===49)throw Error('History incomplete');
      cursor='&cursor='+page.at(-1).paging_token;
    }
    console.log(kind,'outgoing payments scanned',payments.length);
    for(const job of rows){
      const matches=payments.filter(p=>p.to===job.recipient && Number(p.amount)===Number(job.amount)
        && Date.parse(p.created_at)>=Date.parse(job.createdAt||job.releaseAt)-60000);
      const other=incoming.get(job.recipient).filter(p=>p.from!==sender && Number(p.amount)===Number(job.amount)
        && Date.parse(p.created_at)>=Date.parse(job.createdAt||job.releaseAt)-60000);
      console.log(job.type,job.amount,job.releaseAt.slice(0,10),{
        historyCovers:Date.parse(first.closed_at)<=since,
        otherSenders:other.length,otherWithMemo:other.filter(p=>p.transaction?.memo===memo[job.type]).length,
        matches:matches.length,expectedMemo:matches.filter(p=>p.transaction?.memo===memo[job.type]).length,
        indexed:matches.filter(p=>indexed.has(p.transaction_hash)).length,
        receipt:matches.filter(p=>p.transaction_hash===job.txHash).length
      });
    }
  }
}
run().catch(e=>{console.error(e.message.startsWith('Horizon')?e.message:'Reconciliation incomplete');process.exitCode=1;});
