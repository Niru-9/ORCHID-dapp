import {Account, Asset, Contract, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative} from '@stellar/stellar-sdk';
import {issuer} from './dex';
import {termPool} from './testnetContracts';

export const collateralUnit = termPool || import.meta.env.MODE==='sample' ? 'XLM' : 'USDC';
export const oracleId='CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63';
export const xlmId=Asset.native().contractId(Networks.TESTNET);
export const usdcId=new Asset('USDC',issuer).contractId(Networks.TESTNET);

export function checkMarket(debt,collateral,feed){
  if(debt!==xlmId || collateral!==usdcId || feed?.[0]!==oracleId || feed?.[1]!=='USDC')
    throw Error('Could not verify this XLM loan market and its USDC collateral. Refresh before signing.');
}

export function decodePrice(data,now){
  if(!data || data.price<=0n || data.timestamp>now || now-data.timestamp>360n)throw Error('Price unavailable');
  return Number(data.price)/1e14;
}
export async function referenceRate(){
  const server=new rpc.Server('https://soroban-testnet.stellar.org',{timeout:8000});
  async function price(symbol){
    const arg=nativeToScVal(['Other',symbol],{type:['symbol','symbol']});
    const account=new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF','0');
    const tx=new TransactionBuilder(account,{networkPassphrase:Networks.TESTNET,fee:'100'})
      .addOperation(new Contract(oracleId).call('lastprice',arg)).setTimeout(30).build();
    const sim=await server.simulateTransaction(tx);
    if(!sim.result||sim.error||sim.restorePreamble)throw Error('Feed unavailable');
    return decodePrice(scValToNative(sim.result.retval),BigInt(Math.floor(Date.now()/1000)));
  }
  const [xlm,usdc]=await Promise.all([price('XLM'),price('USDC')]);
  return xlm/usdc;
}

export function deviation(quote,rate){
  if(!rate)return null;
  const ratio=Number(quote.expected)/Number(quote.amount);
  return (ratio/(quote.sellXlm?rate:1/rate)-1)*100;
}
