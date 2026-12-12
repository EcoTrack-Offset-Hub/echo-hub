import { apiOrigin } from '@/lib/api/base';
import {getAuthToken} from '@/lib/auth/session';

export async function downloadPurchaseDocument(id:string){
 const base= apiOrigin();
 const suffix=`/api/transactions/${encodeURIComponent(id)}/document`;
 const url=base.endsWith('/api') ? base+suffix.slice(4) : base+suffix;
 const response=await fetch(url,{headers:{Authorization:`Bearer ${getAuthToken() || ''}`},signal:AbortSignal.timeout(60000)});
 if(!response.ok){const error=await response.json().catch(()=>null);throw new Error(error?.error || 'Unable to download the purchase document.');}
 if(!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('The server did not return a PDF document.');
 const blob=await response.blob();const href=URL.createObjectURL(blob);const link=document.createElement('a');link.href=href;link.download=`ecotrack-purchase-${id.replace(/[^A-Za-z0-9_-]/g,'')}.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
