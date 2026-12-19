// Side-by-side deployment. Read-only unless explicitly run with --deploy.
// Stable salts allow a stopped run to continue without replacing any contracts.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const S=require('@stellar/stellar-sdk');
const network=S.Networks.TESTNET;
const rpc=new S.rpc.Server('https://soroban-testnet.stellar.org');
const admin='GAYHESXLQXXNA5BH5SZMUNEHA6TF2RBYDJGG4AYTDK5EHGBJMJ4BQBFO';
const alias='orchid-admin-testnet';
const feed='CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63';
const debt=S.Asset.native().contractId(network);
const collateral=new S.Asset('USDC','GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5').contractId(network);
const deploy=process.argv.length===3 && process.argv[2]==='--deploy';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const cli=args=>execFileSync('stellar',args,{encoding:'utf8',stdio:['ignore','pipe','inherit'],windowsHide:true,timeout:120000}).trim();
const common=['--source-account',alias,'--network','testnet'];
const artifacts={
  rates_policy:['market-v2','3c69870320af4115e1751dc362c175fb2ce9d3853cb6ac97a45def7daf904905'],
  panel_policy:['rebuild','657e71d9f8de5b3a51718d063e404e56398ce783df30e571ff6a74c9dd602f52'],
  pool:['target-health','84bb6129ad86acff0d7eb483555edcdb9c013e47143320a8571838464fad6f71'],
  escrow:['market-v2','1159c1b5357d19720f56c3fd5473fbd73778e37ba99233e42fd99c612be82ae5']
};
async function instance(id){
  const {entries}=await rpc.getLedgerEntries(new S.Contract(id).getFootprint());
  if(!entries.length)return null;
  const storage=entries[0].val.contractData().val().instance().storage()||[];
  return Object.fromEntries(storage.map(e=>[S.scValToNative(e.key())[0],S.scValToNative(e.val())]));
}
async function view(id,method,...args){
  const tx=new S.TransactionBuilder(new S.Account(admin,'0'),{fee:'1000',networkPassphrase:network})
    .addOperation(new S.Contract(id).call(method,...args)).setTimeout(45).build();
  const r=await rpc.simulateTransaction(tx);
  assert.ok(r.result&&!r.error&&!r.restorePreamble,method+' unavailable');
  return S.scValToNative(r.result.retval);
}
async function main(){
  assert.equal((await rpc.getNetwork()).passphrase,network);
  assert.equal(cli(['keys','address',alias]),admin);
  const ids={},files={};
  for(const [name,[folder,hash]] of Object.entries(artifacts)){
    files[name]=join(__dirname,'../frontend/o/contracts/baseline',folder,'wasm32v1-none/release','orchid_'+name+'.wasm');
    assert.equal(digest(readFileSync(files[name])),hash,name+' must match tested WASM');
    ids[name]=cli(['contract','id','wasm','--source-account',admin,'--network','testnet','--salt',hash]);
    assert.ok(S.StrKey.isValidContract(ids[name]));
    console.log(name,ids[name]);
  }
  const {pool,escrow,rates_policy:rates,panel_policy:panel}=ids;
  console.log('Preflight ledger',(await rpc.getLatestLedger()).sequence);
  let complete=true;
  for(const [name,id] of Object.entries(ids)){
    const hash=artifacts[name][1];
    let data=await instance(id);
    if(!data){
      if(!deploy){console.log(name,'awaiting deployment');complete=false;continue;}
      assert.equal(cli(['contract','deploy',...common,'--wasm',files[name],'--salt',hash]),id);
      data=await instance(id);
      assert.ok(data,'Missing deployed contract');
    }
    assert.equal(digest(await rpc.getContractWasmByContractId(id)),hash);
    if(id!==escrow && id!==pool)continue;
    if(!data.Admin){
      if(!deploy){console.log(name,'awaiting initialization');complete=false;continue;}
      const args=id===pool?
        ['init_live','--admin',admin,'--policy_id',rates,'--debt',debt,'--collateral',collateral,'--feed',feed,'--symbol','USDC']:
        ['init','--admin',admin,'--policy_id',panel,'--stake_asset',debt,'--fee_bps','100'];
      cli(['contract','invoke',...common,'--id',id,'--send=yes','--',...args]);
      data=await instance(id);
    }
    assert.equal(data.Admin,admin);
    assert.equal(data.Policy,id===pool?rates:panel);
    assert.equal(data.Paused,false);
    if(id===pool){
      assert.equal(data.Token,debt);
      assert.equal(data.CollateralAsset,collateral);
      assert.deepEqual(data.Feed,[feed,'USDC']);
    }else{
      assert.equal(data.StakeAsset,debt);
      assert.equal(data.FeeBps,100);
    }
  }
  if(!complete){console.log('Preflight complete. No writes.');return;}
  const i=n=>S.nativeToScVal(BigInt(n),{type:'i128'});
  assert.equal(await view(rates,'borrow_rate',i(90),i(100)),3100n);
  assert.equal(await view(rates,'supply_apy',i(90),i(100)),2232n);
  assert.equal(await view(escrow,'get_entry_stake'),500000000n);
  assert.equal(await view(escrow,'get_panel_size',i(500000000)),3);
  for(const asset of [debt,collateral]){
    const price=await view(pool,'get_price',new S.Address(asset).toScVal());
    assert.ok(price>0n);
    console.log(asset===debt?'XLM':'USDC','USD millionths',String(price));
  }
  console.log('Pool',await view(pool,'get_pool_state'));
  console.log('Arbitration',await view(escrow,'get_system_health'));
  console.log('Verified four contracts. Application settings unchanged.');
}
main().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1;});
