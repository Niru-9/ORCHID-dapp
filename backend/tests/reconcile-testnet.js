// Read only. Discover public ledger keys from the index, read amounts from RPC.
const S=require('@stellar/stellar-sdk');
const assert=require('node:assert/strict');
const id='CDRHK4ODEDWHK64XMPLUVH6DWS7A3KNNDIQDZFANKPSXEHV2C54AT4PE';
const rpc=new S.rpc.Server('https://soroban-testnet.stellar.org');
const token=S.Asset.native().contractId(S.Networks.TESTNET);
const addr=new S.Address(id);
const decode=S.scValToNative;
async function reconcile() {
  const page=await fetch('https://api.stellar.expert/explorer/testnet/contract-data/'+id+'?limit=100');
  if(!page.ok) throw Error('Public contract index unavailable');
  const records=(await page.json())._embedded.records;
  assert.ok(records.length>0 && records.length<100,'Review index pagination');
  const keys=records.map(r=>S.xdr.ScVal.fromXDR(r.key,'base64'));
  const balanceKey=S.xdr.ScVal.scvVec([S.xdr.ScVal.scvSymbol('Balance'),addr.toScVal()]);
  const entry=(contract,key)=>S.xdr.LedgerKey.contractData(new S.xdr.LedgerKeyContractData({
    contract:new S.Address(contract).toScAddress(),key,durability:S.xdr.ContractDataDurability.persistent()
  }));
  const {entries,latestLedger}=await rpc.getLedgerEntries(...keys.map(k=>entry(id,k)),entry(token,balanceKey));
  assert.equal(entries.length,keys.length+1,'Restore or review expired entries before reconciling');
  let held,stats,fees=0n,shares=0n,principal=0n,collateral=0n,lockedTerms=0n,active=0,loans=0n,expected=0n;
  for (const {val} of entries) {
    const d=val.contractData(),v=d.val();
    if (S.Address.fromScAddress(d.contract()).toString()===token) {held=decode(v).amount;continue;}
    if (v.switch().name==='scvContractInstance') {
      for (const pair of v.instance().storage()) {
        const [name]=decode(pair.key());
        if(name==='PoolState') stats=decode(pair.val());
        if(name==='ProtocolFees') fees=decode(pair.val());
        if(name==='Token') assert.equal(decode(pair.val()),token);
      }
      continue;
    }
    const [name]=decode(d.key()),data=decode(v);
    if(name==='Supply') shares+=data.lp_shares;
    if(name==='Collateral') collateral+=data.amount;
    if(name==='LoanCounter') expected+=data;
    if(name==='Loan') {
      loans++;
      if(data.status[0]==='Active') {
        active++;
        principal+=data.principal>data.amount_repaid?data.principal-data.amount_repaid:0n;
      }
    }
    if(name==='FD' && data.status[0]==='Active') lockedTerms+=data.principal;
  }
  const residual=held-(stats.total_supplied-principal+collateral+fees);
  console.log(JSON.stringify({latestLedger,entries:entries.length,units:'stroops',held,active,loans,principal,shares,
    supplied:stats.total_supplied,borrowed:stats.total_borrowed,collateral,fees,lockedTerms,residual},
    (_,v)=>typeof v==='bigint'?v.toString():v));
  assert.equal(expected,loans);
  assert.equal(principal,stats.total_borrowed);
  assert.equal(shares,stats.total_lp_shares);
  assert.equal(residual,0n);
}
reconcile().catch(e=>{console.error(e.message);process.exitCode=1});
