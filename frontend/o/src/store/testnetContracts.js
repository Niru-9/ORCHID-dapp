import {StrKey} from '@stellar/stellar-sdk';

// The current testnet generation uses named arbiters and fixed deposits.
// Never infer either interface from a method error or retry a write on another ID.
export const namedPanel=import.meta.env.VITE_ESCROW_CONTRACT_ID==='CDHKURQV7T4AWP2O5RSAG7BNU7PG7JG5K2XLMIHSJPH4NEMJ7HVWAWTI';
export const termPool=import.meta.env.VITE_POOL_CONTRACT_ID==='CDRHK4ODEDWHK64XMPLUVH6DWS7A3KNNDIQDZFANKPSXEHV2C54AT4PE';

export function panelAddresses(text,buyer,seller){
  const panel=text.trim().split(/[\s,]+/).filter(Boolean);
  if(![1,3,5,7].includes(panel.length)) throw Error('Enter 1, 3, 5 or 7 arbiter addresses.');
  if(panel.some(a=>!StrKey.isValidEd25519PublicKey(a))) throw Error('Check each arbiter’s Stellar address.');
  if(new Set([...panel,buyer,seller]).size!==panel.length+2) throw Error('Arbiters must be distinct from each other, the buyer and the seller.');
  return panel;
}
export function normalizeRecord(record){
  if(!record || !Array.isArray(record.status)) return record;
  return {...record,status:record.status[0]};
}
export function settlement(record,now=Date.now()/1000){
  if(record.status!=='Disputed') return null;
  const count=record.arbitrators?.length;
  if(!count) return null;
  if(Math.max(record.votes_release,record.votes_refund)>count/2) return 'finalize';
  return record.dispute_deadline && Number(record.dispute_deadline)<=now?'force_finalize':null;
}
