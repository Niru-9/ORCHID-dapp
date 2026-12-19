// Run from the repo root with node backend/check-redis.js
const { randomUUID } = require('node:crypto');
const { Redis } = require('@upstash/redis');
require('dotenv').config({ path: require('node:path').join(__dirname, '.env'), quiet: true });

async function check() {
  const url = new URL(process.env.UPSTASH_REDIS_REST_URL);
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.upstash.io') ||
      url.username || url.password || url.pathname !== '/' || url.port || url.search || url.hash || !token)
    throw Error('Invalid configuration');
  await require('node:dns').promises.lookup(url.hostname);
  const redis = new Redis({ url: url.origin, token, retry: false });
  if (await redis.ping() !== 'PONG') throw Error('Unexpected response');
  const key = 'orchid:diagnostics:' + randomUUID();
  const value = randomUUID();
  if (await redis.set(key, value, { nx: true, ex: 30 }) !== 'OK') throw Error('Write failed');
  try {
    if (await redis.get(key) !== value) throw Error('Read failed');
  } finally {
    await redis.del(key);
  }
  const metrics = await require('./db').getMetrics();
  if (!metrics) throw Error('Metrics unavailable');
  console.log('Upstash OK. Ping, temporary write, read, cleanup and Orchid metrics passed.');
}
check().catch(error => {
  const code = error.cause?.code || error.code;
  const reason = ['ENOTFOUND','EAI_AGAIN'].includes(code) ? 'DNS lookup failed. Check database status and REST URL.' :
    code === 'ERR_INVALID_URL' || error.message === 'Invalid configuration' ? 'Check the REST URL and token in backend/.env.' :
    /401|403|unauthorized|wrongpass|noperm|read.?only/i.test(error.message) ? 'Check the database REST token and write permissions.' :
    'Check network connectivity, service limits and database permissions.';
  console.error('Upstash unavailable.', reason);
  process.exitCode = 1;
});
