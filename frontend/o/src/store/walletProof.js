import { Networks } from '@stellar/stellar-sdk';
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit/sdk';

export const API_BASE = import.meta.env.VITE_BACKEND_URL || import.meta.env.VITE_API_URL || 'http://localhost:5000';

export async function walletProof(wallet, action, escrowId) {
  const response = await fetch(API_BASE + '/api/auth/challenge', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({wallet, action, escrowId}),
  });
  if (!response.ok) throw Error('Wallet verification is unavailable');
  const {nonce, expires, message} = await response.json();
  const expected = [
    'Orchid | Stellar Testnet',
    window.location.origin,
    action === 'register' ? 'Register this wallet' : 'Signal resolution intent for escrow #' + escrowId,
    'Wallet: ' + wallet,
    'Contract: ' + import.meta.env.VITE_ESCROW_CONTRACT_ID,
    'Expires: ' + expires,
    'Nonce: ' + nonce,
    'This message does not move funds.',
  ].join('\n');
  if (message !== expected || !/^[a-f0-9]{64}$/.test(nonce) ||
      !Number.isSafeInteger(expires) || expires <= Date.now() || expires > Date.now() + 150000 ||
      import.meta.env.VITE_STELLAR_NETWORK !== 'TESTNET') throw Error('Invalid wallet challenge');
  const {signedMessage, signerAddress} = await StellarWalletsKit.signMessage(expected, {
    address:wallet, networkPassphrase:Networks.TESTNET,
  });
  if (!signedMessage || (signerAddress && signerAddress !== wallet)) throw Error('Wallet signature missing');
  return {nonce, expires, signature:signedMessage};
}
