// Stellar Testnet only. Run as one supervised process with a dedicated CLI identity.
const S=require('@stellar/stellar-sdk');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync,existsSync,writeFileSync,renameSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const network=S.Networks.TESTNET;
const rpc=new S.rpc.Server('https://soroban-testnet.stellar.org');
const feed='CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63';
const collateral=new S.Asset('USDC','GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5').contractId(network);
const native=S.Asset.native().contractId(network);
const address=a=>new S.Address(a).toScVal();
const decode=x=>S.scValToNative(x);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function eligible(loan,health,now){
  return loan?.status?.[0]==='Active' && now>=loan.originated_at+300n &&
    (health<10000n || now>=loan.due_date+604800n);
}
function indexEvents(rows,loans){
  for(const event of rows){
    if(event.inSuccessfulContractCall===false)continue;
    const [type,user]=event.topic.map(decode);
    if(type!=='borrow')continue;
    const [id]=decode(event.value);
    assert.ok(S.StrKey.isValidEd25519PublicKey(user)||S.StrKey.isValidContract(user));
    loans[user+'/'+id]=true;
  }
}
function limits(pay,seized,p,c,max){
  if(pay<=0n||pay>max||seized<=0n||p<=0n||c<=0n)return null;
  const padded=pay+pay/10000n+1n;
  const cap=padded>max?max:padded;
  const minReceived=seized*995n/1000n;
  return minReceived*c>=cap*p ? {cap,minReceived} : null;
}
async function run(fixture){
  const market=require('./market-testnet.json');
  const [pool,start]=fixture?[fixture.pool,fixture.start]:process.argv.includes('--market')?[market.pool,market.ledger]:process.argv.slice(2);
  assert.ok(S.StrKey.isValidContract(pool)&&Number.isSafeInteger(+start)&&+start>0,'Expected pool and deployment ledger');
  const execute=!!fixture||process.argv.includes('--execute');
  const signer=fixture||process.argv.includes('--test3')?'test3':'orchid-keeper-testnet';
  const cli=(args,input)=>execFileSync('stellar',args,{input,encoding:'utf8',timeout:30000}).trim();
  const actor=execute||signer==='test3'?cli(['keys','address',signer]):S.Keypair.random().publicKey();
  if(signer==='test3'){
    if(!fixture){
      assert.equal(pool,market.pool);
      assert.equal(+start,market.ledger);
    }
    const account=await new S.Horizon.Server('https://horizon-testnet.stellar.org').loadAccount(actor);
    assert.ok(account.balances.some(b=>b.asset_code==='USDC' && b.asset_issuer==='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5' && b.is_authorized),'USDC trustline missing');
    console.log('test3 on Stellar testnet',execute?'execution enabled':'simulation only');
  }
  assert.equal((await rpc.getNetwork()).passphrase,network);
  const file=join(__dirname,'../frontend/o/contracts/integration/keeper-'+pool+'.json');
  const state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{next:+start,loans:{}};
  function save(){
    writeFileSync(file+'.tmp',JSON.stringify(state),{flush:true});
    renameSync(file+'.tmp',file);
  }
  const build=(source,method,args)=>new S.TransactionBuilder(source,{networkPassphrase:network,fee:'1000'})
    .addOperation(new S.Contract(pool).call(method,...args)).setTimeout(35).build();
  async function read(method,...args){
    const r=await rpc.simulateTransaction(build(new S.Account(actor,'0'),method,args));
    if(!r.result||r.error||r.restorePreamble)throw Error(method+' unavailable');
    return decode(r.result.retval);
  }
  const digest=x=>createHash('sha256').update(x).digest('hex');
  const wasm=readFileSync(join(__dirname,'../frontend/o/contracts/baseline','target-health','wasm32v1-none/release/orchid_pool.wasm'));
  assert.equal(digest(wasm),market.poolHash);
  assert.equal(digest(await rpc.getContractWasmByContractId(pool)),digest(wasm));
  assert.equal(await read('debt_asset'),native);
  assert.equal(await read('collateral_asset'),collateral);
  assert.deepEqual(await read('feed_config'),fixture?null:[feed,'USDC']);
  const max=fixture?100000000n:BigInt(process.env.KEEPER_MAX_STROOPS||(!execute||process.argv.includes('--max-10')?'100000000':'0'));
  if(signer==='test3')assert.ok(max>0n && max<=100000000n);
  if(execute)assert.ok(max>0n && max<=1000000000n,'Set a limit of at most 100 test XLM');
  if(execute)console.log('Maximum debt payment in stroops',String(max));
  const paused=()=>existsSync(join(__dirname,'keeper.pause'));
  async function tick(){
    if(state.pending){
      const tx=await rpc.getTransaction(state.pending);
      if(tx.status==='NOT_FOUND'){console.warn('Awaiting receipt, submissions blocked',state.pending);return;}
      assert.equal(tx.status,'SUCCESS','Review failed transaction '+state.pending);
      console.log('Confirmed',state.pending);
      state.lastConfirmed={hash:state.pending,ledger:tx.ledger};
      delete state.pending;
      save();
    }
    const latest=(await rpc.getLatestLedger()).sequence;
    assert.ok(state.next<=latest+1,'Checkpoint is ahead of testnet. Verify the network before continuing.');
    while(state.next<=latest){
      const endLedger=Math.min(latest+1,state.next+1000);
      const page=await rpc.getEvents({startLedger:state.next,endLedger,filters:[{type:'contract',contractIds:[pool]}],limit:1000});
      assert.ok(page.events.length<1000,'Event range saturated. Backfill before proceeding.');
      indexEvents(page.events,state.loans);
      state.next=endLedger;
      save();
    }
    for(const key of Object.keys(state.loans)){
      if(fixture)assert.equal(key,fixture.borrower+'/'+fixture.id);
      const [user,id]=key.split('/');
      const args=[address(user),S.nativeToScVal(BigInt(id),{type:'u64'})];
      const loan=await read('get_loan',...args);
      assert.ok(loan && loan.borrower===user && loan.id===BigInt(id),'Restore missing loan');
      if(loan.status[0]!=='Active'){delete state.loans[key];save();continue;}
      const health=await read('get_health_factor',args[0]);
      const due=eligible(loan,health,BigInt(Math.floor(Date.now()/1000)));
      console.log(key,'health bps',String(health),'eligible',due);
      if(!due||actor===user||(!execute&&signer!=='test3'))continue;
      // A partial settlement can fit the cap even when total debt exceeds it.
      const account=await rpc.getAccount(actor);
      const tx=build(account,'liquidate',[address(actor),...args]);
      const sim=await rpc.simulateTransaction(tx);
      if(sim.error||!sim.result||sim.restorePreamble){console.warn('Liquidation simulation rejected');continue;}
      const event=sim.events.map(x=>x.event()).find(e=>e.type().name==='contract' &&
        e.contractId()?.equals(S.StrKey.decodeContract(pool)) &&
        e.body().v0().topics().length && decode(e.body().v0().topics()[0])==='liquidate');
      if(!event){console.warn('No liquidation receipt in simulation');continue;}
      const [who,num,pay,seized]=decode(event.body().v0().data());
      assert.ok(who===user&&BigInt(id)===num&&pay>0n&&seized>0n);
      const [p,c]=await Promise.all([native,collateral].map(a=>read('get_price',address(a))));
      const bounds=limits(pay,seized,p,c,max);
      if(!bounds){console.warn('Outside keeper bounds');continue;}
      const {cap,minReceived}=bounds;
      const bounded=build(await rpc.getAccount(actor),'liquidate_capped',[address(actor),...args,
        S.nativeToScVal(cap,{type:'i128'}),S.nativeToScVal(minReceived,{type:'i128'})]);
      const checked=await rpc.simulateTransaction(bounded);
      if(checked.error||!checked.result||checked.restorePreamble){console.warn('Bounds changed');continue;}
      const ready=S.rpc.assembleTransaction(bounded,checked).build();
      assert.ok(BigInt(ready.fee)<=1000000n,'Fee above 0.1 XLM');
      if(!execute||paused()){console.log('Simulation only, capped liquidation ready',String(cap));continue;}
      const signed=S.TransactionBuilder.fromXDR(cli(['tx','sign','--network','testnet','--sign-with-key',signer],ready.toXDR()),network);
      assert.ok(signed.hash().equals(ready.hash())&&S.Keypair.fromPublicKey(actor).verify(ready.hash(),signed.signatures[0].signature()));
      if(paused())return;
      state.pending=signed.hash().toString('hex');
      save();
      const result=await rpc.sendTransaction(signed);
      assert.ok(['PENDING','DUPLICATE'].includes(result.status),'Review '+state.pending);
      console.log('Submitted',state.pending);
      return state.pending;
    }
    state.lastScan={ledger:latest,at:new Date().toISOString(),tracked:Object.keys(state.loans).length,
      mode:paused()?'paused':execute?'execute':'simulate',maxStroops:String(max)};
    save();
    console.log('Ledger',latest,'tracked',Object.keys(state.loans).length,paused()?'paused':'');
  }
  if(fixture){
    const hash=await tick();
    assert.ok(hash,'No fixture liquidation submitted');
    for(let i=0;i<40;i++){
      await wait(1700);
      const receipt=await rpc.getTransaction(hash);
      if(receipt.status==='NOT_FOUND')continue;
      assert.equal(receipt.status,'SUCCESS');
      delete state.pending;
      save();
      return {hash};
    }
    throw Error('Review pending fixture '+hash);
  }
  do {
    try { await tick(); }
    catch(e) {
      if(!process.argv.includes('--watch') || e.code==='ERR_ASSERTION')throw e;
      console.warn('Keeper scan interrupted, retrying in 30 seconds',e.name);
    }
    if(!process.argv.includes('--watch'))break;
    await wait(30000);
  }while(true);
}
// The OS releases this local lock even if a watcher stops unexpectedly.
async function main(){
  if(!process.argv.includes('--watch'))return run();
  const lock=require('node:net').createServer(socket=>socket.destroy());
  try{
    await new Promise((resolve,reject)=>{
      lock.once('error',reject);
      lock.listen(17531,'127.0.0.1',resolve);
    });
    await run();
  }finally{
    if(lock.listening)lock.close();
  }
}
module.exports={eligible,indexEvents,limits,run};
if(require.main===module)main().catch(e=>{console.error(e.code==='EADDRINUSE'?'Another local watcher is running or port 17531 is busy':e.message);process.exitCode=1});
