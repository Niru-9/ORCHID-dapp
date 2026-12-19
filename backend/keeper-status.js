// Local operator check. No key material or borrower addresses in the report.
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {pool}=require('./market-testnet.json');
const path=join(__dirname,'../frontend/o/contracts/integration/keeper-'+pool+'.json');
const paused=existsSync(join(__dirname,'keeper.pause'));
const {lastScan,pending,lastConfirmed}=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{};
const seconds=Math.floor((Date.now()-Date.parse(lastScan?.at))/1000);
const stale=!Number.isFinite(seconds)||seconds<0||seconds>120;
console.log({pool,paused,stale,lastScan,pending:pending||null,lastConfirmed:lastConfirmed||null});
if(stale||paused||pending||lastScan.mode!=='execute')process.exitCode=1;
