// Read-only release check. Requires Stellar CLI and both locally built private WASMs.
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {parse}=require('dotenv');
const candidate=process.argv.includes('--candidate');
const root=resolve(__dirname,'../frontend/o');
const env=parse(readFileSync(resolve(root,'.env')));
if(env.VITE_STELLAR_NETWORK!=='TESTNET') throw Error('Only testnet comparisons are supported');

function spec(options){
  const raw=execFileSync('stellar',['contract','info','interface','--output','json',...options],
    {encoding:'utf8',timeout:30000});
  const entries=JSON.parse(raw);
  if(!entries.some(entry=>entry.function_v0)) throw Error('No contract methods found');
  return new Map(entries.map(entry=>{
    const [[kind,value]]=Object.entries(entry);
    return [kind+'.'+value.name,JSON.stringify(value,(key,v)=>key==='doc'?undefined:v)];
  }));
}
for(const name of ['escrow','pool']){
  const id=env['VITE_'+name.toUpperCase()+'_CONTRACT_ID'];
  const path=candidate?'wasm32v1-none/release/orchid_'+name+'.wasm':
    name==='escrow'?'wasm32-unknown-unknown/release/orchid_escrow.wasm':'pool.wasm';
  const local=spec(['--wasm',resolve(root,'contracts/baseline/rebuild',path)]);
  const remote=spec(['--network','testnet','--contract-id',id]);
  console.log(candidate?'candidate':'rebuilt baseline',name,id);
  for(const key of new Set([...local.keys(),...remote.keys()])){
    if(local.get(key)===remote.get(key)) continue;
    console.log(!local.has(key)?'deployed only':!remote.has(key)?'local only':'different signature or type',key);
    process.exitCode=1;
  }
}
