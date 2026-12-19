// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { walletProof } from './walletProof';

const {signMessage} = vi.hoisted(()=>({signMessage:vi.fn()}));
vi.mock('@creit.tech/stellar-wallets-kit/sdk',()=>({StellarWalletsKit:{signMessage}}));
const require = createRequire(import.meta.url);
const {Keypair,StrKey} = require('@stellar/stellar-sdk');
const server = require('../../../../backend/wallet-proof.js');
const contract = StrKey.encodeContract(Buffer.alloc(32,1));
const key = Keypair.random();
const wallet = key.publicKey();
afterEach(()=>{ vi.unstubAllEnvs(); vi.unstubAllGlobals(); signMessage.mockReset(); });

async function setup(action, escrowId) {
  vi.stubGlobal('window',{location:{origin:'http://127.0.0.1:5174'}});
  vi.stubEnv('ESCROW_CONTRACT_ID',contract);
  vi.stubEnv('VITE_ESCROW_CONTRACT_ID',contract);
  vi.stubEnv('VITE_STELLAR_NETWORK','TESTNET');
  const map = new Map();
  const redis = {set:(k,v)=>map.set(k,v), getdel:k=>{const v=map.get(k);map.delete(k);return v}};
  const challenge=await server.issue(redis,{wallet,action,escrowId},window.location.origin);
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>challenge})));
  signMessage.mockImplementation(async text=>({
    signerAddress:wallet,
    signedMessage:key.sign(createHash('sha256').update('Stellar Signed Message:\n'+text).digest()).toString('base64'),
  }));
  return {challenge,redis};
}

it.each([['register',undefined],['intent',19]])('round-trips %s through the wallet and API proof formats',async(action,id)=>{
  const {redis}=await setup(action,id);
  const proof=await walletProof(wallet,action,id);
  expect(await server.consume(redis,wallet,action,id,proof,window.location.origin)).toBe(true);
});
it('rejects changed challenge text before asking the wallet to sign',async()=>{
  const {challenge}=await setup('intent',7);
  challenge.message+=' altered';
  await expect(walletProof(wallet,'intent',7)).rejects.toThrow('Invalid wallet challenge');
  expect(signMessage).not.toHaveBeenCalled();
});
