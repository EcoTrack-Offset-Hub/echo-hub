import { it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AuthSessionProvider, useAuthSession } from '@/lib/auth/AuthSessionProvider';
vi.mock('@/lib/api/companies',()=>({companiesApi:{getCompanies:vi.fn().mockResolvedValue([])}}));

function Consumer(){const session=useAuthSession();return <p>{session.user.role}:{session.selectedCompanyId || 'admin-workspace'}</p>;}
it('rejects malformed stored identities rather than granting a workspace',async()=>{
  sessionStorage.setItem('ecotrack_auth_token','test-token');
  sessionStorage.setItem('ecotrack_auth_user','{invalid json');
  const invalid=vi.fn();render(<AuthSessionProvider onInvalidSession={invalid}><Consumer/></AuthSessionProvider>);
  await waitFor(()=>expect(invalid).toHaveBeenCalledOnce());
  expect(screen.queryByText(/admin-workspace/)).not.toBeInTheDocument();
});
it('locks company context to the signed-in company even when saved selection is forged',async()=>{
  sessionStorage.setItem('ecotrack_auth_token','test-token');
  sessionStorage.setItem('ecotrack_auth_user',JSON.stringify({id:'a',email:'a@example.test',role:'COMPANY_USER',companyId:'company-a'}));
  sessionStorage.setItem('ecotrack_selected_company_id','company-b');
  const invalid=vi.fn();render(<AuthSessionProvider onInvalidSession={invalid}><Consumer/></AuthSessionProvider>);
  expect(await screen.findByText('COMPANY_USER:company-a')).toBeVisible();expect(invalid).not.toHaveBeenCalled();
});
