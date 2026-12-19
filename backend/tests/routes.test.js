const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_ENV='production';
process.env.UPSTASH_REDIS_REST_URL='https://unused.invalid';
process.env.UPSTASH_REDIS_REST_TOKEN='unused';
const sdk=require('@stellar/stellar-sdk');
process.env.ESCROW_CONTRACT_ID=sdk.StrKey.encodeContract(Buffer.alloc(32));
const db=require('../db');
const app=require('../index');
test('restored queue accepts decoded objects and older JSON entries',async t=>{
  const a={id:'job1',status:'pending',releaseAt:'2026-04-01T00:00:00Z'};
  const b={...a,id:'job2',status:'completed'};
  t.mock.method(db.redis,'lrange',async()=>[a,JSON.stringify(b)]);
  assert.deepEqual(await db.getAllDisbursements(),[a,b]);
  assert.deepEqual(await db.getPendingDisbursements(),[a]);
});
const {terminalStatus}=require('../soroban');
const {once}=require('node:events');
let server,base;
before(async()=>{
  server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port;
});
after(()=>server.close());
test('read-only API responses use the expected shapes',async t=>{
  for(const [path,method,data,expected] of [
    ['metrics','getMetrics',{total:4},{total:4}],
    ['transactions/recent','recentTxHashes',['a'],{tx_hashes:['a']}],
    ['disburse/pending','getPendingDisbursements',[],{disbursements:[]}]
  ]){
    t.mock.method(db,method,async()=>data);
    const r=await fetch(base+'/api/'+path,{headers:{Origin:'http://127.0.0.1:5173'}});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('access-control-allow-origin'),'http://127.0.0.1:5173');
    assert.deepEqual(await r.json(),expected);
  }
});
test('rejects malformed requests before writing to Redis',async()=>{
  for(const [path,body] of [['users/register','{'],['users/register',JSON.stringify({wallet_address:'G'.repeat(56)})],['transactions/record','{}']]){
    const response=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body});
    assert.equal(response.status,400);
  }
  assert.equal((await fetch(base+'/missing')).status,404);
});
test('recognizes only terminal escrow states, including automatic release',()=>{
  for(const state of ['Released','AutoReleased','Refunded','Cancelled']) assert.ok(terminalStatus([state]));
  for(const state of ['Funded','Delivered','Disputed',1,null]) assert.equal(terminalStatus(state),false);
});

const soroban = require('../soroban');
const caller = sdk.StrKey.encodeEd25519PublicKey(Buffer.alloc(32));
test('execution requires a receipt and distinguishes invalid, pending and unavailable', async t => {
  const post = (id,tx_hash) => fetch(base+'/api/intent/'+id+'/executed', {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({caller,tx_hash})
  });
  const hash = 'a'.repeat(64);
  const read = t.mock.method(soroban,'resolutionReceipt',async()=>{throw Error('offline')});
  assert.equal((await post('1x',hash)).status,400);
  assert.equal((await post(1)).status,400);
  assert.equal(read.mock.callCount(),0);
  assert.equal((await post(1,hash)).status,503);
  read.mock.mockImplementation(async()=>({pending:true}));
  assert.equal((await post(1,hash)).status,202);
  read.mock.mockImplementation(async()=>null);
  assert.equal((await post(1,hash)).status,422);
  read.mock.mockImplementation(async()=>({tx_hash:hash,escrow_id:1,resolved_by:caller}));
  const credit = t.mock.method(require('../resolution'),'credit',async()=>credit.mock.callCount()===0?1:0);
  assert.equal((await (await post(1,hash)).json()).credited,true);
  assert.equal((await (await post(1,hash)).json()).credited,false);
});

test('unsigned requests cannot register a wallet or reserve a dispute', async () => {
  for (const [path,body] of [['users/register',{wallet_address:caller}],['intent/1',{caller}]]) {
    const res = await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(res.status,401);
  }
});
test('advisory priority comes from the panel and recorded stake', async t => {
  const escrow = {arbitrators:[]};
  t.mock.method(soroban,'getEscrowState',async()=>({success:true,escrow,status:['Disputed']}));
  const simulate = t.mock.method(sdk.rpc.Server.prototype,'simulateTransaction',async()=>({
    result:{retval:sdk.nativeToScVal(5000000000n,{type:'i128'})}
  }));
  assert.deepEqual(await soroban.getIntentContext(1,caller),{assigned:false,stake:0,balance:'5000000000',reward:0});
  assert.equal(simulate.mock.callCount(),1);
  escrow.arbitrators.push(caller);
  assert.deepEqual(await soroban.getIntentContext(1,caller),{assigned:true,stake:5000000000,balance:'5000000000',reward:0});
  simulate.mock.mockImplementation(async()=>({error:'unavailable'}));
  assert.equal(await soroban.getIntentContext(1,caller),null);
});
