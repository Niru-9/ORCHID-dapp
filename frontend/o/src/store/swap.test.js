// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {Account,Horizon,Keypair,Networks,TransactionBuilder} from '@stellar/stellar-sdk';
import {prepareSwap} from './dex';

const sign=vi.hoisted(()=>vi.fn());
vi.mock('@creit.tech/stellar-wallets-kit/sdk',()=>({StellarWalletsKit:{isInitialized:()=>true,signTransaction:sign}}));
vi.mock('@creit.tech/stellar-wallets-kit/modules/utils',()=>({defaultModules:()=>[]}));
vi.mock('@creit.tech/stellar-wallets-kit/modules/wallet-connect',()=>({WalletConnectModule:class {},WalletConnectTargetChain:{}}));
vi.stubEnv('VITE_STELLAR_NETWORK','TESTNET');
vi.stubEnv('VITE_HORIZON_URL','https://horizon-testnet.stellar.org');
vi.stubGlobal('localStorage',{getItem:()=>null,setItem:vi.fn(),clear:vi.fn()});
const {useWalletStore}=await import('./wallet');
const pair=Keypair.random();
const address=pair.publicKey();
function fixture(){
  const source=Object.assign(new Account(address,'45'),{subentry_count:0,balances:[{asset_type:'native',balance:'20'}]});
  return prepareSwap(source,{base_fee_in_stroops:100,base_reserve_in_stroops:5000000},
    {sellXlm:true,amount:'1.0000000',minimum:'0.9900000',expected:'1.0000000',path:[]},Math.floor(Date.now()/1000)+60);
}
let submit;
beforeEach(()=>{
  useWalletStore.setState({address,transactions:[],fetchBalance:vi.fn()});
  submit=vi.spyOn(Horizon.Server.prototype,'submitTransaction').mockRejectedValue(Error('offline'));
  sign.mockImplementation(async xdr=>{
    const tx=TransactionBuilder.fromXDR(xdr,Networks.TESTNET);
    tx.sign(pair);
    return {signedTxXdr:tx.toXDR()};
  });
});
afterEach(()=>{vi.restoreAllMocks();sign.mockReset();localStorage.clear();});
it('submits the exact signed envelope to mocked Horizon and records a confirmed swap',async()=>{
  const swap=fixture();
  const hash=swap.tx.hash().toString('hex');
  submit.mockResolvedValue({successful:true,hash});
  expect(await useWalletStore.getState().submitSwap(swap)).toEqual({hash});
  expect(sign).toHaveBeenCalledWith(swap.tx.toXDR(),{address,networkPassphrase:Networks.TESTNET});
  expect(submit).toHaveBeenCalledTimes(1);
  expect(useWalletStore.getState().transactions[0]).toMatchObject({hash,type:'Swap'});
});
it('stops expired or changed-account swaps before signing',async()=>{
  const swap=fixture();
  await expect(useWalletStore.getState().submitSwap({...swap,expires:0})).rejects.toThrow(/expired/);
  useWalletStore.setState({address:null});
  await expect(useWalletStore.getState().submitSwap(swap)).rejects.toThrow(/wallet/);
  expect(sign).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});
it('preserves the hash on a timeout with no success record or automatic retry',async()=>{
  const swap=fixture();
  expect(await useWalletStore.getState().submitSwap(swap)).toEqual({unknown:true,hash:swap.tx.hash().toString('hex')});
  expect(submit).toHaveBeenCalledTimes(1);
  expect(useWalletStore.getState().transactions).toHaveLength(0);
});
