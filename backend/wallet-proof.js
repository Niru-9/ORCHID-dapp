const {randomBytes, createHash} = require('node:crypto');
const {Keypair, StrKey} = require('@stellar/stellar-sdk');

const TTL = 120;
const key = nonce => 'orchid:testnet:challenge:' + nonce;
function message(wallet, action, id, nonce, expires, origin) {
  return [
    'Orchid | Stellar Testnet',
    origin,
    action === 'register' ? 'Register this wallet' : 'Signal resolution intent for escrow #' + id,
    'Wallet: ' + wallet,
    'Contract: ' + process.env.ESCROW_CONTRACT_ID,
    'Expires: ' + expires,
    'Nonce: ' + nonce,
    'This message does not move funds.',
  ].join('\n');
}

async function issue(redis, {wallet, action, escrowId}, origin) {
  if (typeof wallet !== 'string' || !StrKey.isValidEd25519PublicKey(wallet)) return null;
  if (action !== 'register' && !(action === 'intent' && Number.isSafeInteger(escrowId) && escrowId > 0)) return null;
  if (!process.env.ESCROW_CONTRACT_ID) throw Error('Missing testnet contract');
  const nonce = randomBytes(32).toString('hex');
  const expires = Date.now() + TTL * 1000;
  const text = message(wallet, action, escrowId, nonce, expires, origin);
  await redis.set(key(nonce), text, {ex: TTL});
  return {nonce, expires, message: text};
}

async function consume(redis, wallet, action, id, proof, origin) {
  const {nonce, expires, signature} = proof ?? {};
  if (typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce) ||
      !Number.isSafeInteger(expires) || expires <= Date.now() ||
      typeof signature !== 'string' || !/^[a-zA-Z0-9+/]{86}==$/.test(signature)) return false;
  const text = message(wallet, action, id, nonce, expires, origin);
  const digest = createHash('sha256').update('Stellar Signed Message:\n' + text).digest();
  if (!Keypair.fromPublicKey(wallet).verify(digest, Buffer.from(signature,'base64'))) return false;
  // A single Redis operation owns the nonce, even for concurrent requests.
  return await redis.getdel(key(nonce)) === text;
}
module.exports = { issue, consume };
