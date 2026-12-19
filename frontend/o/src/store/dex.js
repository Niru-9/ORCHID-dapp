import {Asset,Horizon,Networks,Operation,TransactionBuilder} from '@stellar/stellar-sdk';

export const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const endpoint='https://horizon-testnet.stellar.org';
const horizon=new Horizon.Server(endpoint,{timeout:12000});
const usdc=new Asset('USDC',issuer);
export function circleLine(balances=[]){
  return balances.find(b=>b.asset_code==='USDC' && b.asset_issuer===issuer);
}
export function availableUsdc(line){
  if(!line?.is_authorized)return 0n;
  const available=units(line.balance)-units(line.selling_liabilities??'0');
  return available>0n?available:0n;
}
const xlm=Asset.native();
const scale=10000000n;
export function units(value){
  if(!/^\d{1,12}(\.\d{1,7})?$/.test(value)) throw Error('Enter an amount with up to seven decimal places.');
  const [whole,part='']=String(value).split('.');
  const n=BigInt(whole)*scale+BigInt(part.padEnd(7,'0'));
  if(n>9223372036854775807n) throw Error('Amount exceeds the Stellar limit.');
  return n;
}
export const decimal=n=>String(n/scale)+'.'+String(n%scale).padStart(7,'0');
const matches=(r,prefix,asset)=>asset.isNative()?r[prefix+'_asset_type']==='native':
  r[prefix+'_asset_code']==='USDC' && r[prefix+'_asset_issuer']===issuer;

export function routeQuote(records,amount,sellXlm){
  const from=sellXlm?xlm:usdc,to=sellXlm?usdc:xlm;
  const offers=records.filter(r=>matches(r,'source',from) && matches(r,'destination',to) &&
    Array.isArray(r.path) && r.path.length<=5 && r.path.every(a=>a.asset_type==="native" || (a.asset_code && a.asset_issuer)) && units(r.source_amount)===units(amount));
  const route=offers.reduce((best,r)=>!best || units(r.destination_amount)>units(best.destination_amount)?r:best,null);
  const best=route?units(route.destination_amount):0n;
  if(!best) throw Error('No XLM / USDC liquidity for this amount on testnet. Try a smaller trade.');
  const path=route.path.map(a=>a.asset_type==='native'?xlm:new Asset(a.asset_code,a.asset_issuer));
  // Round the minimum up so slippage cannot exceed 0.5%, even for small orders.
  return {path,amount:decimal(units(amount)),sellXlm,expected:decimal(best),minimum:decimal((best*995n+999n)/1000n)};
}

export function prepareSwap(account,ledger,quote,expires){
  const address=account.accountId();
  const line=circleLine(account.balances);
  const native=account.balances.find(b=>b.asset_type==='native');
  const addTrust=!line && quote.sellXlm;
  if(!line && !addTrust) throw Error('This wallet has no testnet USDC from the selected issuer.');
  if(line && !line.is_authorized) throw Error('This USDC trustline is not authorized.');
  const reserve=BigInt(ledger.base_reserve_in_stroops);
  const fee=BigInt(ledger.base_fee_in_stroops);
  const entries=2+account.subentry_count+(account.num_sponsoring??0)-(account.num_sponsored??0)+Number(addTrust);
  const cost=fee*(addTrust?2n:1n);
  const available=units(native.balance)-units(native.selling_liabilities??'0')-reserve*BigInt(entries)-cost;
  if(available<(quote.sellXlm?units(quote.amount):0n))
    throw Error('Insufficient spendable XLM after account reserves and network fees.');
  if(!quote.sellXlm && units(line.balance)-units(line.selling_liabilities??'0')<units(quote.amount))
    throw Error('Insufficient available USDC.');
  if(quote.sellXlm && line && units(line.limit)-units(line.balance)-units(line.buying_liabilities??'0')<units(quote.expected))
    throw Error('Your USDC trustline limit is too low for this trade.');
  const builder=new TransactionBuilder(account,{fee:String(fee),networkPassphrase:Networks.TESTNET,
    timebounds:{minTime:0,maxTime:expires}});
  if(addTrust) builder.addOperation(Operation.changeTrust({asset:usdc}));
  builder.addOperation(Operation.pathPaymentStrictSend({
    sendAsset:quote.sellXlm?xlm:usdc, sendAmount:quote.amount, destination:address,
    destAsset:quote.sellXlm?usdc:xlm,destMin:quote.minimum,path:quote.path
  }));
  return {...quote,address,expires,tx:builder.build(),fee:decimal(cost),extraReserve:addTrust?decimal(reserve):null};
}

export async function requestSwap(amount,sellXlm,address,preview){
  if(!units(amount)) throw Error('Enter an amount above zero.');
  const expires=Math.floor(Date.now()/1000)+60;
  const [paths,account,ledgers]=await Promise.all([
    horizon.strictSendPaths(sellXlm?xlm:usdc,decimal(units(amount)),[sellXlm?usdc:xlm]).call(),
    preview?null:horizon.loadAccount(address),
    preview?null:horizon.ledgers().order('desc').limit(1).call()
  ]);
  const quote=routeQuote(paths.records,amount,sellXlm);
  return preview?{...quote,expires}:prepareSwap(account,ledgers.records[0],quote,expires);
}
