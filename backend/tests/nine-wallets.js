// Defaults to read-only. Only named test accounts and pinned testnet contracts.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {S,network,rpc,address,amount,log,delay,call,build,sim,read,v,xlm,coll,usdc,native}=require('./isolated-testnet');
const {pool,escrow,poolHash,escrowHash,previousEscrow,previousPool}=require('../market-testnet.json');
const horizon=new S.Horizon.Server('https://horizon-testnet.stellar.org');
const cli=(args,input)=>execFileSync('stellar',args,{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true}).trim();
const aliases=Array.from({length:9},(_,i)=>'test'+(i+1));
const wallets=aliases.map(name=>cli(['keys','address',name]));
const [lender,borrower,keeper,buyer,seller,...others]=wallets;
const panel=others.slice(0,3), resolver=others[3];
const bal=(asset,id)=>read(asset,'balance',address(id));
const unit=10000000n;
const mode=process.argv[2] || 'check';
async function submit(who,ops,label,classic=false){
  const alias=aliases[wallets.indexOf(who)];
  assert.ok(alias && mode!=='check');
  let tx=build(await rpc.getAccount(who),ops);
  if(!classic) tx=S.rpc.assembleTransaction(tx,await sim(tx,label)).build();
  assert.ok(BigInt(tx.fee)<unit,'Fee above 1 test XLM');
  const envelope=cli(['tx','sign','--sign-with-key',alias,'--network','testnet'],tx.toXDR());
  const signed=S.TransactionBuilder.fromXDR(envelope,network);
  assert.ok(signed.hash().equals(tx.hash()) && S.Keypair.fromPublicKey(who).verify(tx.hash(),signed.signatures[0].signature()));
  const hash=tx.hash().toString('hex');
  log(label,{alias,hash});
  const sent=await rpc.sendTransaction(signed);
  assert.ok(['PENDING','DUPLICATE'].includes(sent.status),sent.status);
  for(let i=0;i<35;i++){
    await delay(1600);
    const receipt=await rpc.getTransaction(hash);
    if(receipt.status==='NOT_FOUND')continue;
    assert.equal(receipt.status,'SUCCESS');
    return {hash,value:receipt.returnValue && S.scValToNative(receipt.returnValue)};
  }
  throw Error('Check receipt before retrying '+hash);
}
const write=(who,id,m,...args)=>submit(who,[call(id,m,args)],m);
async function main(){
  assert.equal(new Set(wallets).size,9);
  assert.equal((await rpc.getNetwork()).passphrase,network);
  for(const [id,expected] of [
    [pool,poolHash],[escrow,escrowHash]
  ])assert.equal(createHash('sha256').update(await rpc.getContractWasmByContractId(id)).digest('hex'),expected);
  const accounts=await Promise.all(wallets.map(a=>horizon.loadAccount(a)));
  log('testnet XLM',accounts.map(a=>a.balances.find(b=>b.asset_type==='native').balance));
  const [state,health,stakes,prices,locked]=await Promise.all([
    read(pool,'get_pool_state'),read(escrow,'get_system_health'),
    Promise.all(panel.map(a=>read(escrow,'get_arbiter_stake',address(a)))),
    Promise.all([xlm,coll].map(a=>read(pool,'get_price',address(a)).catch(()=>null))),
    read(pool,'get_collateral',address(borrower))
  ]);
  log('preflight',{state,health,stakes,prices,locked});
  const oldStakes=await Promise.all(panel.map(a=>read(previousEscrow,'get_arbiter_stake',address(a))));
  const previous=await read(previousPool,'get_pool_state');
  log('original',{oldStakes,previous,held:await bal(xlm,previousEscrow)});
  assert.deepEqual(oldStakes, panel.map(()=>500n*unit));
  assert.equal(await read(escrow,'get_entry_stake'),50n*unit);
  if(mode==='check')return;
  await execute({state,health,stakes,prices,locked,accounts});
}
main().catch(e=>{console.error(e.stderr ? e.stderr.split('\n').filter(line=>/error|failed|invalid/i.test(line)).join(' ').replace(/[\w+/]{35,}/g,'[redacted]').slice(0,220) : e.message.slice(0,450));process.exitCode=1;});
async function execute(context){
  if(mode==='--arbitrate')return arbitrate(context);
  if(mode==='--lend')return lend(context);
  throw Error('Unknown operation');
}
async function arbitrate({stakes,health}){
  assert.equal(health[3],false);
  assert.equal(health[0],stakes.filter(n=>n>0n).length);
  for(const [i,who] of panel.entries()){
    if(stakes[i]===0n)await write(who,escrow,'register_arbiter',address(who),amount(50));
    assert.equal(await read(escrow,'get_arbiter_stake',address(who)),50n*unit);
  }
  // This view counts only full 500 XLM bonds. Check small-case eligibility by actual assignment.
  assert.equal(await read(escrow,'get_eligible_arbiter_count'),0);
  assert.deepEqual(new Set(await read(escrow,'get_arbiters')),new Set(panel));
  const before=await bal(xlm,seller);
  const held=await bal(xlm,escrow);
  const fee=BigInt(await read(escrow,'get_fee_bps'));
  assert.equal(fee,100n);
  const deadline=BigInt(Math.floor(Date.now()/1000)+1800);
  const {value:id}=await write(buyer,escrow,'create_escrow',address(buyer),address(seller),address(xlm),amount(10),v(deadline),v(600),v(true,'bool'));
  log('case',id);
  await write(buyer,escrow,'dispute',v(id),address(buyer));
  const assigned=(await read(escrow,'get_escrow',v(id))).arbitrators;
  assert.deepEqual(new Set(assigned),new Set(panel));
  for(const who of assigned)await write(who,escrow,'vote',v(id),address(who),S.xdr.ScVal.scvVec([v('Release','symbol')]));
  const {hash}=await write(resolver,escrow,'resolve_dispute',address(resolver),v(id));
  const received=await bal(xlm,seller)-before;
  const residue=await bal(xlm,escrow)-held;
  log('settled',{id,received,residue,summary:await read(escrow,'get_resolution_summary',v(id))});
  assert.equal(received,10n*unit*(10000n-fee)/10000n);
  assert.ok(residue>=0n && residue<3n);
  process.env.ESCROW_CONTRACT_ID=escrow;
  process.env.SOROBAN_RPC_URL='https://soroban-testnet.stellar.org';
  const proof=await require('../soroban').resolutionReceipt(id,resolver,hash);
  assert.equal(proof?.outcome,'release');
  log('arbitration PASS',{hash,health:await read(escrow,'get_system_health')});
}
async function lend({state,prices,locked,accounts}){
  assert.equal(state.total_supplied+state.total_borrowed+locked,0n);
  assert.ok(prices.every(p=>p>0n)&&prices[1]>prices[0]*2n);
  const trust=i=>accounts[i].balances.find(b=>b.asset_code==='USDC'&&b.asset_issuer===usdc.getIssuer());
  const line=S.Operation.changeTrust({asset:usdc});
  if(!trust(2))await submit(keeper,[line],'keeper USDC trust',true);
  if(!trust(1)||Number(trust(1).balance)<2){
    const quote=(await horizon.strictReceivePaths([native],usdc,'2').call()).records.find(p=>!p.path.length);
    assert.ok(quote,'No direct test USDC quote');
    const limit=(BigInt(quote.source_amount.replace('.',''))*101n+99n)/100n;
    assert.ok(limit>0n && limit<=30n*unit && limit*prices[0]<3n*unit*prices[1]);
    const sendMax=String(limit/unit)+'.'+String(limit%unit).padStart(7,'0');
    await submit(borrower,[...(trust(1)?[]:[line]),S.Operation.pathPaymentStrictReceive({
      sendAsset:native,sendMax,destination:borrower,destAsset:usdc,destAmount:'2',path:[]
    })],'acquire 2 test USDC',true);
  }
  const cash=await bal(xlm,pool),initial=await bal(coll,borrower),reserve=await bal(coll,pool);
  assert.ok(initial>=2n*unit);
  await write(lender,pool,'deposit',address(lender),amount(10));
  await write(borrower,pool,'deposit_collateral',address(borrower),amount(2));
  const {value:id}=await write(borrower,pool,'borrow',address(borrower),amount(2),v(7));
  const [loan,hf,apr,supply]=await Promise.all([read(pool,'get_loan',address(borrower),v(id)),
    read(pool,'get_health_factor',address(borrower)),read(pool,'get_borrow_rate'),read(pool,'get_supply_apy')]);
  const eligible=require('../keeper').eligible(loan,hf,loan.originated_at+301n);
  const preview=await rpc.simulateTransaction(build(await rpc.getAccount(keeper),[
    call(pool,'liquidate',[address(keeper),address(borrower),v(id)])]));
  log('loan',{id,hf,apr,supply,eligible,liquidationRejected:!!preview.error});
  const {value:partial}=await write(borrower,pool,'repay',address(borrower),v(id),amount(1));
  const {value:final}=await write(borrower,pool,'repay',address(borrower),v(id),amount(2));
  await write(borrower,pool,'withdraw_collateral',address(borrower),amount(2));
  const settled=await read(pool,'get_pool_state');
  const position=await read(pool,'get_supply_position',address(lender));
  assert.equal(settled.total_borrowed,0n);
  assert.equal(position.lp_shares,settled.total_lp_shares);
  assert.ok(settled.total_supplied>=10n*unit && settled.total_supplied<=11n*unit);
  const {hash}=await write(lender,pool,'withdraw',address(lender),v(settled.total_supplied,'i128'));
  const closed=await read(pool,'get_pool_state');
  const delta=await bal(xlm,pool)-cash;
  log('settled',{partial,final,withdrawn:settled.total_supplied,delta,closed,hash});
  assert.equal(closed.total_supplied+closed.total_borrowed+closed.total_lp_shares,0n);
  assert.equal(await bal(coll,borrower),initial);
  assert.equal(await bal(coll,pool),reserve);
  assert.equal(partial+final-2n*unit,settled.total_supplied-10n*unit+delta);
  assert.ok(hf>10000n && !eligible && preview.error);
  log('lending PASS',{credit:await read(pool,'get_credit_score',address(borrower))});
}
