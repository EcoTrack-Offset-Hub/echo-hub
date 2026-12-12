import {beforeEach,describe,expect,it,vi} from 'vitest';
const identity=vi.hoisted(()=>({user:{id:'u1',companyId:'a'} as {id:string;companyId:string}|null}));
vi.mock('@/lib/auth/session',()=>({getAuthenticatedUser:()=>identity.user}));
import {purchaseIntent} from '@/lib/api/purchaseIntent';
describe('uncertain purchase retries',()=>{
 beforeEach(()=>{sessionStorage.clear();identity.user={id:'u1',companyId:'a'};});
 it('retains a canonical intention until a success is confirmed',()=>{
  const first=purchaseIntent('p','1.25');expect(purchaseIntent('p','1.250').key).toBe(first.key);
  first.complete();expect(purchaseIntent('p','1.25').key).not.toBe(first.key);
 });
 it('separates changed quantities, projects and organizations',()=>{
  const first=purchaseIntent('p','1.25').key;expect(purchaseIntent('p','2').key).not.toBe(first);expect(purchaseIntent('q','1.25').key).not.toBe(first);
  identity.user={id:'u1',companyId:'b'};expect(purchaseIntent('p','1.25').key).not.toBe(first);
 });
 it('requires a current identity',()=>{identity.user=null;expect(()=>purchaseIntent('p',1)).toThrow(/Sign in/);});
});
