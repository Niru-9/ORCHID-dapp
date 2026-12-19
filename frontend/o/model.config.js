// Only the explicit sample server may replace the wallet with fixtures.
import base from './vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Local model only');
  const config = base(env);
  if (env.mode !== 'sample') return config;
  config.plugins.unshift({
    name: 'orchid-design-model',
    enforce: 'pre',
    transform(source, id) {
      if (!id.includes('/src/store/')) return;
      const fixtures = "import { sample, blocked } from '/src/model.js';\n";
      if (id.endsWith('/wallet.js')) return "export { useWalletStore } from '/src/model.js'";
      if (id.endsWith('/analytics.js')) return fixtures + 'export const useAnalytics = () => sample';
      if (id.endsWith('/networkStats.js')) return fixtures + 'export const useNetworkStats = () => sample';
      if (id.endsWith('/lending.js')) return fixtures + source.split('export const useLendingStore')[0] + 'export const useLendingStore = () => sample';
      if (id.endsWith('_contract.js')) {
        return fixtures + Array.from(source.matchAll(/export async function (\w+)/g),
          ([,name]) => 'export const '+name+' = sample.'+name+' ?? blocked;').join('\n');
      }
    }
  });
  return config;
};
