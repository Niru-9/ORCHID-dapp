// Read-only recovery report. Never start payout workers or log individual records.
require('dotenv').config({path:require('node:path').join(__dirname,'../.env'),quiet:true});
const db = require('../db');
const {StrKey} = require('@stellar/stellar-sdk');
const r = db.redis;
async function run() {
  const [metrics, users, hashes, payouts, count] = await Promise.all([
    db.getMetrics(), db.listWallets(), r.smembers('orchid:tx_hashes'),
    r.lrange('orchid:disbursements',0,-1), r.dbsize()
  ]);
  const report = {count, metrics, invalidWallets:users.filter(x=>!StrKey.isValidEd25519PublicKey(x)).length,
    indexed:hashes.length, invalidHashes:0, missing:0, success:0, failed:0, volume:0,
    pending:0,due:0,completed:0,malformed:0,duplicateJobs:0,intents:0,bonds:0,stats:0};
  let cursor = 0;
  const keys = new Set();
  do {
    const [next, page] = await r.scan(cursor,{match:'orchid:*',count:250});
    for(const key of page)keys.add(key);
    cursor = Number(next);
  } while(cursor);
  report.orchidKeys = keys.size;
  for(const key of keys){
    if(key.startsWith('orchid:intent:'))report.intents++;
    if(key.startsWith('orchid:bond:'))report.bonds++;
    if(key.startsWith('orchid:user_stats:'))report.stats++;
  }
  for(let i=0;i<hashes.length;i+=100){
    const batch = r.pipeline();
    for(const h of hashes.slice(i,i+100)){
      if(!/^[a-f0-9]{64}$/i.test(h))report.invalidHashes++;
      batch.hgetall('orchid:tx:'+h);
    }
    for(const tx of await batch.exec()){
      if(!tx || ![0,1].includes(Number(tx.success)) || !Number.isFinite(Number(tx.amount))) report.missing++;
      else if(Number(tx.success)){report.success++;report.volume+=Math.max(0,Math.round(Number(tx.amount)*1e7));}
      else report.failed++;
    }
  }
  const ids=new Set();
  const breakdown={};
  for(const raw of payouts){
    try {
      const job = typeof raw==='string'?JSON.parse(raw):raw;
      if(!job?.id || !['completed','pending'].includes(job.status) || !Number.isFinite(Date.parse(job.releaseAt))) {report.malformed++;continue;}
      if(ids.has(job.id))report.duplicateJobs++;
      ids.add(job.id);
      report[job.status]++;
      const label = ['borrow','fd_maturity','supply_interest','escrow_release','escrow_refund'].includes(job.type) ? job.type : 'other';
      const group = breakdown[label] ??= {count:0,stroops:0,earliest:null,latest:null,hasReceipt:0};
      group.count++;
      group.stroops+=Math.round(Number(job.amount)*1e7);
      if(job.txHash)group.hasReceipt++;
      const day = new Date(job.releaseAt).toISOString().slice(0,10);
      if(!group.earliest || day<group.earliest)group.earliest=day;
      if(!group.latest || day>group.latest)group.latest=day;
      if(job.status==='pending' && Date.parse(job.releaseAt)<=Date.now())report.due++;
    } catch { report.malformed++; }
  }
  report.volume/=1e7;
  report.applicationJobs=(await db.getAllDisbursements()).length;
  report.applicationDue=(await db.getPendingDisbursements()).length;
  report.totalsMatch = report.success===metrics.successful && report.failed===metrics.failed &&
    report.volume===metrics.total_volume && users.length===metrics.total_nodes && !report.missing &&
    report.applicationJobs===payouts.length && report.applicationDue===report.due;
  console.log(report,breakdown);
  if(!report.totalsMatch || !report.orchidKeys || report.malformed || report.duplicateJobs || report.invalidWallets || report.invalidHashes)process.exitCode=1;
}
run().catch(e=>{console.error('Restore check incomplete',e.name,e.cause?.code);process.exitCode=1;});
