const {test}=require('node:test');
const assert=require('node:assert/strict');
const {eligible,limits,indexEvents}=require('../keeper');
const S=require('@stellar/stellar-sdk');
const active={originated_at:1n,due_date:1000n,status:['Active']};
test('cooldown, liquidation threshold and seven-day default',()=>{
  assert.equal(eligible(active,9999n,300n),false);
  assert.equal(eligible(active,9999n,301n),true);
  assert.equal(eligible(active,10000n,605799n),false);
  assert.equal(eligible(active,10000n,605800n),true);
  assert.equal(eligible({...active,status:['Repaid']},1n,605801n),false);
});
test('test3 caps the actual repayment in stroops including quote padding',()=>{
  const max=100000000n;
  const quote=pay=>limits(pay,20000000n,100000n,830000n,max);
  assert.equal(quote(max+1n),null);
  assert.equal(quote(max).cap,max);
  assert.equal(quote(max-1n).cap,max);
  assert.equal(quote(0n),null);
  assert.deepEqual(limits(56488920n,7010070n,100000n,830000n,max),
    {cap:56494569n,minReceived:6975019n});
  assert.equal(limits(max,10000000n,100000n,1000000n,max),null);
  assert.equal(limits(max,20000000n,0n,1000000n,max),null);
});
test('index only confirmed borrow events once across replays',()=>{
  const pub=S.Keypair.random().publicKey();
  const row={topic:[S.nativeToScVal('borrow',{type:'symbol'}),new S.Address(pub).toScVal()],
    value:S.xdr.ScVal.scvVec([S.nativeToScVal(8n,{type:'u64'})])};
  const loans={};
  indexEvents([{...row,inSuccessfulContractCall:false}],loans);
  assert.deepEqual(loans,{});
  indexEvents([row,row],loans);
  assert.deepEqual(loans,{[pub+'/8']:true});
});
