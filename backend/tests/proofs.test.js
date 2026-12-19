const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const sdk = require('@stellar/stellar-sdk');
const {xdr, nativeToScVal: val} = sdk;
const {matchResolution} = require('../resolution');
const {issue,consume} = require('../wallet-proof');
const key = sdk.Keypair.random();
const wallet = key.publicKey();
const contract = sdk.StrKey.encodeContract(Buffer.alloc(32,7));
process.env.ESCROW_CONTRACT_ID = contract;
const origin = 'http://localhost:5174';

test('wallet signatures bind origin, action, caller, id and a one-time nonce', async () => {
  const db = new Map();
  const redis = {set:(k,v)=>db.set(k,v),getdel:k=>{const value=db.get(k);db.delete(k);return value}};
  const challenge = await issue(redis,{wallet,action:'intent',escrowId:9},origin);
  const digest = createHash('sha256').update('Stellar Signed Message:\n'+challenge.message).digest();
  const proof = {...challenge,signature:key.sign(digest).toString('base64')};
  const check = (id=9,who=wallet,action='intent',site=origin,data=proof)=>consume(redis,who,action,id,data,site);
  assert.equal(await check(10),false);
  assert.equal(await check(9,sdk.Keypair.random().publicKey()),false);
  assert.equal(await check(9,wallet,'register'),false);
  assert.equal(await check(9,wallet,'intent','https://other.invalid'),false);
  assert.equal(await check(9,wallet,'intent',origin,{...proof,expires:0}),false);
  assert.deepEqual(await Promise.all([check(),check()]),[true,false]);
});

function fixture(method,topic,{eventId=9,eventContract=contract,resolver=wallet}={}) {
  const id=val(9n,{type:'u64'});
  const modular=method==='resolve_dispute';
  const args=modular?[new sdk.Address(resolver).toScVal(),id]:[id];
  const tx = new sdk.TransactionBuilder(new sdk.Account(wallet,'1'),{fee:'100',networkPassphrase:sdk.Networks.TESTNET})
    .addOperation(new sdk.Contract(contract).call(method,...args)).setTimeout(30).build();
  tx.sign(key);
  const data=modular?xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('release'),val(8n),val(2n),val(0n)]):id;
  const event = new xdr.ContractEvent({
    ext:new xdr.ExtensionPoint(0),contractId:sdk.StrKey.decodeContract(eventContract),
    type:xdr.ContractEventType.contract(),
    body:new xdr.ContractEventBody(0,new xdr.ContractEventV0({
      topics:[xdr.ScVal.scvSymbol(topic),val(BigInt(eventId),{type:'u64'})],data
    }))
  });
  const receipt = {status:'SUCCESS',ledger:123,envelopeXdr:tx.toEnvelope(),events:{contractEventsXdr:[[event]]}};
  return [receipt,tx.hash().toString('hex'),contract,9,wallet];
}
test('direct Stellar XDR receipts cover both generations of escrow',()=>{
  for (const [method,topic,outcome] of [
    ['finalize','arbitrated_release','release'],['finalize','arbitrated_refund','refund'],
    ['force_finalize','force_finalized','refund'],['resolve_dispute','dispute_resolved','release']
  ]) assert.equal(matchResolution(...fixture(method,topic))?.outcome,outcome);
});
test('receipt must match the exact contract, hash, escrow, caller, operation and event',()=>{
  const other=sdk.Keypair.random().publicKey();
  const f=fixture('finalize','arbitrated_release');
  const check=(i,x)=>{const copy=[...f];copy[i]=x;assert.equal(matchResolution(...copy),null)};
  check(0,{...f[0],status:'FAILED'});
  check(0,{...f[0],events:{}});
  check(1,'0'.repeat(64)); check(2,sdk.StrKey.encodeContract(Buffer.alloc(32))); check(3,8); check(4,other);
  for (const args of [
    ['finalize','arbitrated_release',{eventId:10}],
    ['finalize','arbitrated_release',{eventContract:sdk.StrKey.encodeContract(Buffer.alloc(32))}],
    ['finalize','force_finalized'],['cancel','arbitrated_refund'],
    ['resolve_dispute','dispute_resolved',{resolver:other}]
  ]) assert.equal(matchResolution(...fixture(...args)),null);
});

test('receipt and final contract status must agree before credit',async t=>{
  const soroban=require('../soroban');
  const [receipt,hash]=fixture('finalize','arbitrated_release');
  const rpc=t.mock.method(sdk.rpc.Server.prototype,'getTransaction',async()=>receipt);
  const state=t.mock.method(soroban,'getEscrowState',async()=>({success:true,status:['Refunded']}));
  assert.equal(await soroban.resolutionReceipt(9,wallet,hash),null);
  state.mock.mockImplementation(async()=>({success:true,status:['Released']}));
  assert.equal((await soroban.resolutionReceipt(9,wallet,hash)).resolved_by,wallet);
  state.mock.mockImplementation(async()=>({success:false}));
  await assert.rejects(soroban.resolutionReceipt(9,wallet,hash),/unavailable/);
  rpc.mock.mockImplementation(async()=>({status:'NOT_FOUND'}));
  assert.deepEqual(await soroban.resolutionReceipt(9,wallet,hash),{pending:true});
});
