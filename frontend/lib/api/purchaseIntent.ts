import Decimal from 'decimal.js';
import { getAuthenticatedUser } from '@/lib/auth/session';

// Retain uncertain requests across dialog close/reopen and network retries in
// this tab. Successful confirmations clear the intent; secrets are never stored.
export function purchaseIntent(projectId:string, quantity:string|number) {
  const user=getAuthenticatedUser();
  if(!user)throw new Error('Sign in again before purchasing.');
  const storageKey=`ecotrack_purchase:${user.id}:${user.companyId}:${projectId}:${new Decimal(quantity).toFixed(2)}`;
  const key=window.sessionStorage.getItem(storageKey) || crypto.randomUUID();
  window.sessionStorage.setItem(storageKey,key);
  return {key,complete:()=>window.sessionStorage.removeItem(storageKey)};
}
