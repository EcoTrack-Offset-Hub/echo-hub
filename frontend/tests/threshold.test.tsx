import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmissionsThresholdNotice } from '@/components/charts/EmissionsThresholdNotice';
import type { CompanyDashboardData } from '@/lib/api/dashboard';

type Threshold = CompanyDashboardData['emissionsThreshold'];
const baseline: Threshold = {status:'normal',limitTonnes:'10',usedPercent:0,remainingTonnes:'10',warningAtPercent:80,alertAtPercent:100};
function show(threshold:Threshold,total=0){return render(<EmissionsThresholdNotice threshold={threshold} total={total} period="December 2026"/>);}
describe('Monthly threshold user-facing states',()=>{
  it('explains zero usage and preserves a full remaining allowance',()=>{
    show(baseline);
    expect(screen.getByRole('img')).toHaveAccessibleName(/0 of 10/);
    expect(screen.getByText(/10 tCO₂e remaining/)).toBeVisible();
    expect(screen.getByText('Within limit')).toBeVisible();
  });
  it.each([
    ['warning',80,'2','Approaching limit',8],
    ['exceeded',100,'0','Limit reached or exceeded',10],
    ['exceeded',120,'-2','Limit reached or exceeded',12],
  ] as const)('communicates %s at %i percent', (status,percent,remaining,label,total)=>{
    show({...baseline,status,usedPercent:percent,remainingTonnes:remaining},total);
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByRole('img')).toHaveAccessibleName(new RegExp(`${percent} percent`));
    if(total>10)expect(screen.getByText(/2 tCO₂e over the limit/)).toBeVisible();
  });
  it('does not draw a misleading chart when no limit is configured',()=>{
    show({...baseline,status:'not_configured',limitTonnes:null,usedPercent:null,remainingTonnes:null});
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(/No monthly limit is set/)).toBeVisible();
  });
  it('does not compare annual totals against a monthly limit',()=>{
    show({...baseline,status:'select_month',usedPercent:null,remainingTonnes:null},200);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(/Select a single month/)).toBeVisible();
  });
});
