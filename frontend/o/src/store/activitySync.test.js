import {afterEach, expect, it, vi} from 'vitest';
import {newestFirst, useAnalytics} from './analytics';

const state = () => useAnalytics.getState();
const initial = state();
afterEach(() => {
  vi.unstubAllGlobals();
  useAnalytics.setState(initial, true);
});

it('orders saved rows across dates, including midnight and time zones', () => {
  const rows = ['2026-12-18T23:59:00Z','2026-12-19T06:40:00+05:30','2026-12-19T00:01:00Z']
    .map(submittedAt => ({submittedAt}));
  expect(newestFirst(rows)).toEqual([rows[1],rows[2],rows[0]]);
});

it('allows a manual check during cooldown and resolves pending hashes without duplicates', async () => {
  const records = [{hash:'same', successful:true, created_at:'2026-12-18T01:01:00Z'}];
  const fetch = vi.fn(async () => ({ok:true, json:async()=>({_embedded:{records}})}));
  vi.stubGlobal('fetch',fetch);
  useAnalytics.setState({lastIndexedAt:new Date().toISOString(),walletRegistry:['one','two'],
    eventLog:[{txHash:'same',success:null,type:'Transfer',amount:5}]});
  await state().indexFromHorizon();
  expect(fetch).not.toHaveBeenCalled();
  await state().indexFromHorizon({force:true});
  expect(fetch).toHaveBeenCalled();
  expect(state().eventLog).toMatchObject([{txHash:'same',success:true,type:'Transfer',amount:5}]);
  expect(state().indexError).toBeNull();
});

it('retains the last successful snapshot when Horizon fails', async () => {
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:false,status:503})));
  useAnalytics.setState({walletRegistry:['one'],eventLog:[{txHash:'prior'}],lastIndexedAt:null});
  await state().indexFromHorizon({force:true});
  expect(state().eventLog[0].txHash).toBe('prior');
  expect(state().lastIndexedAt).toBeNull();
  expect(state().indexError).toBeTruthy();
  expect(state().isIndexing).toBe(false);
});
