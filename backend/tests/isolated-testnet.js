// Opt-in integration test. Disposable testnet signers only. No application configuration changes.
const S=require('@stellar/stellar-sdk');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const network=S.Networks.TESTNET;
const rpc=new S.rpc.Server('https://soroban-testnet.stellar.org');
const feed='CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63';
const native=S.Asset.native();
const usdc=new S.Asset('USDC','GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5');
const xlm=native.contractId(network),coll=usdc.contractId(network);
const [admin,user,...arbs]=Array.from({length:5},()=>S.Keypair.random());
const A=admin.publicKey(),B=user.publicKey();
const address=a=>new S.Address(a).toScVal();
const v=(n,type='u64')=>S.nativeToScVal(n,{type});
const amount=n=>v(BigInt(n)*10000000n,'i128');
const log=(name,value)=>console.log(name,JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const call=(id,m,args)=>new S.Contract(id).call(m,...args);
function build(source,ops){
  const b=new S.TransactionBuilder(source,{fee:'1000',networkPassphrase:network});
  for (const op of ops)b.addOperation(op);
  return b.setTimeout(90).build();
}
async function sim(tx,name){
  const r=await rpc.simulateTransaction(tx);
  if(!r.result||r.error||r.restorePreamble)throw Error(name+' '+(r.error?.slice(0,450)||'restore or missing result'));
  return r;
}
async function read(id,m,...args){
  const tx=build(new S.Account(A,'0'),[call(id,m,args)]);
  return S.scValToNative((await sim(tx,m)).result.retval);
}
async function sign(key,name,ops,classic=false){
  const account=await rpc.getAccount(key.publicKey());
  let tx=build(account,ops);
  if(!classic){
    const r=await sim(tx,name);
    tx=S.rpc.assembleTransaction(tx,r).build();
    const res=r.transactionData.build().resources();
    log('budget',{name,cpu:res.instructions(),write:res.writeBytes()});
  }
  assert.ok(BigInt(tx.fee)<500000000n,'excessive fee');
  tx.sign(key);
  const hash=tx.hash().toString('hex');
  const sent=await rpc.sendTransaction(tx);
  assert.ok(['PENDING','DUPLICATE'].includes(sent.status),name+' '+sent.status+' '+sent.errorResult?.toXDR('base64'));
  for(let i=0;i<45;i++){
    await delay(1700);
    const receipt=await rpc.getTransaction(hash);
    if(receipt.status==='NOT_FOUND')continue;
    assert.equal(receipt.status,'SUCCESS',name+' '+hash);
    log(name,{hash,ledger:receipt.ledger});
    return {hash,value:receipt.returnValue && S.scValToNative(receipt.returnValue)};
  }
  throw Error('Unconfirmed '+hash);
}
const write=(key,id,m,...args)=>sign(key,m,[call(id,m,args)]);
async function deploy(name,targetHealth=false){
  const buildDir=targetHealth?'target-health':'rebuild';
  const wasm=readFileSync(join(__dirname,'../../frontend/o/contracts/baseline',buildDir,'wasm32v1-none/release/orchid_'+name+'.wasm'));
  const wasmHash=createHash('sha256').update(wasm).digest();
  const upload=await sign(admin,'upload '+name,[S.Operation.uploadContractWasm({wasm})]);
  assert.deepEqual(Buffer.from(upload.value),wasmHash);
  const {value:id}=await sign(admin,'create '+name,[S.Operation.createCustomContract({address:new S.Address(A),wasmHash})]);
  log(name,{id,sha256:wasmHash.toString('hex')});
  return id;
}
async function run(){
  assert.equal((await rpc.getNetwork()).passphrase,network);
  await rpc.requestAirdrop(A,'https://friendbot.stellar.org/');
  await sign(admin,'fund accounts',[user,...arbs].map(k=>S.Operation.createAccount({destination:k.publicKey(),startingBalance:'700'})),true);
  const reuse=process.argv.includes('--reuse-policies');
  const rates=reuse?'CCF5H4TNSECE2LYEFQNDGL65HPHPSCMFKC4537FMRNH43NJYZMMDZXM2':await deploy('rates_policy');
  const panel=reuse?'CCSYEY4QOASWLIIDDGUR5S2DP3IJ4IY7X47LYF4TGXLOF2KTPWS7IVUD':await deploy('panel_policy');
  if(reuse)for(const [id,name] of [[rates,'rates'],[panel,'panel']]){
    const file=join(__dirname,'../../frontend/o/contracts/baseline/rebuild/wasm32v1-none/release/orchid_'+name+'_policy.wasm');
    assert.deepEqual(Buffer.from(await rpc.getContractWasmByContractId(id)),readFileSync(file));
  }
  const pool=await deploy('pool');
  await write(admin,pool,'init_live',address(A),address(rates),address(xlm),address(coll),address(feed),v('USDC','symbol'));
  const escrow=await deploy('escrow');
  await write(admin,escrow,'init',address(A),address(panel),address(xlm),v(100,'u32'));
  log('isolated',{pool,rates,escrow,panel,feed,coll,xlm});
  const balance=(asset,id)=>read(asset,'balance',address(id));
  const prices=await Promise.all([xlm,coll].map(id=>read(pool,'get_price',address(id))));
  log('USD millionths',prices);
  assert.ok(prices.every(x=>x>0n));
  const horizon=new S.Horizon.Server('https://horizon-testnet.stellar.org');
  const paths=await horizon.strictReceivePaths([native],usdc,'2').call();
  const direct=paths.records.find(p=>!p.path.length);
  assert.ok(direct,'no direct USDC route');
  const cost=BigInt(direct.source_amount.replace('.',''));
  const limit=(cost*101n+99n)/100n;
  assert.ok(limit>0n && limit<=300000000n,'DEX cost outside test cap');
  await sign(user,'swap XLM for 2 USDC',[S.Operation.changeTrust({asset:usdc}),
    S.Operation.pathPaymentStrictReceive({sendAsset:native,sendMax:String(limit/10000000n)+'.'+String(limit%10000000n).padStart(7,'0'),destination:B,destAsset:usdc,destAmount:'2',path:[]})],true);
  assert.equal(await balance(coll,B),20000000n);
  await write(admin,pool,'deposit',address(A),amount(100));
  await write(user,pool,'deposit_collateral',address(B),amount(2));
  const {value:loan}=await write(user,pool,'borrow',address(B),amount(2),v(7));
  assert.equal(await balance(xlm,pool),980000000n);
  assert.equal(await balance(coll,pool),20000000n);
  log('loan',{loan,health:await read(pool,'get_health_factor',address(B))});
  for(const k of arbs)await write(k,escrow,'register_arbiter',address(k.publicKey()),amount(500));
  const now=BigInt(Math.floor(Date.now()/1000));
  const {value:id}=await write(user,escrow,'create_escrow',address(B),address(A),address(xlm),amount(1),v(now+1800n),v(600),v(true,'bool'));
  await write(user,escrow,'dispute',v(id),address(B));
  const assigned=(await read(escrow,'get_escrow',v(id))).arbitrators;
  assert.equal(assigned.length,3);
  for(const a of assigned)await write(arbs.find(k=>k.publicKey()===a),escrow,'vote',v(id),address(a),S.xdr.ScVal.scvVec([v('Release','symbol')]));
  const {hash}=await write(user,escrow,'resolve_dispute',address(B),v(id));
  assert.equal(await read(escrow,'is_resolved',v(id)),true);
  log('settlement',await read(escrow,'get_resolution_summary',v(id)));
  await write(user,pool,'repay',address(B),v(loan),amount(1));
  assert.equal((await read(pool,'get_pool_state')).total_borrowed,10000000n);
  const {value:paid}=await write(user,pool,'repay',address(B),v(loan),amount(2));
  assert.ok(paid>=10000000n && paid<20000000n);
  log('net payoff',{paid,refund:20000000n-paid});
  await write(user,pool,'withdraw_collateral',address(B),amount(2));
  const state=await read(pool,'get_pool_state');
  assert.equal(state.total_borrowed,0n);
  assert.equal(await balance(coll,B),20000000n);
  assert.equal(await balance(coll,pool),0n);
  const fees=await read(pool,'get_protocol_fees')+await read(pool,'get_insurance_fund');
  assert.equal(await balance(xlm,pool),state.total_supplied+fees);
  await write(admin,pool,'withdraw',address(A),v(state.total_supplied,'i128'));
  const closed=await read(pool,'get_pool_state');
  assert.equal(closed.total_supplied,0n);
  assert.equal(closed.total_lp_shares,0n);
  assert.equal(await balance(xlm,pool),fees);
  log('PASS',{closed,fees,hash,credit:await read(pool,'get_credit_score',address(B))});
}
module.exports={S,network,rpc,admin,user,arbs,A,B,address,amount,log,delay,call,build,sim,read,sign,write,deploy,v,xlm,coll,usdc,native};
if(require.main===module && process.argv.includes('--isolated-testnet'))run().catch(e=>{console.error(e.message);process.exitCode=1});
