import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/lib/api/client',async importOriginal=>{
  const original=await importOriginal<typeof import('@/lib/api/client')>();
  return {...original,apiClient:vi.fn()};
});
import { apiClient, ApiError } from '@/lib/api/client';
import { authApi } from '@/lib/api/auth';
beforeEach(()=>{vi.resetAllMocks();sessionStorage.setItem('ecotrack_auth_token','selected-token');});
it('waits for confirmed server revocation before removing the tab session',async()=>{
  let confirm:(value:unknown)=>void=()=>{};
  vi.mocked(apiClient).mockReturnValue(new Promise(resolve=>{confirm=resolve;}));
  const pending=authApi.logout();
  expect(sessionStorage.getItem('ecotrack_auth_token')).toBe('selected-token');
  confirm({signedOut:true});await pending;
  expect(apiClient).toHaveBeenCalledWith('/api/auth/logout',{method:'POST'});
  expect(sessionStorage.getItem('ecotrack_auth_token')).toBeNull();
});
it('preserves the session and reports failure if revocation cannot be confirmed',async()=>{
  vi.mocked(apiClient).mockRejectedValue(new ApiError('Unavailable',503));
  await expect(authApi.logout()).rejects.toThrow('Unavailable');
  expect(sessionStorage.getItem('ecotrack_auth_token')).toBe('selected-token');
});
it('can clear an already expired or revoked session',async()=>{
  vi.mocked(apiClient).mockRejectedValue(new ApiError('Session ended',401));
  await authApi.logout();expect(sessionStorage.getItem('ecotrack_auth_token')).toBeNull();
});
