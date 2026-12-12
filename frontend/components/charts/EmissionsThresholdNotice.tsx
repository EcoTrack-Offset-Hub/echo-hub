import { dashboardNumber } from "@/lib/dashboardNumbers";
import type { CompanyDashboardData } from "@/lib/api/dashboard";

export function EmissionsThresholdNotice({ threshold, total, period }: {
  threshold: CompanyDashboardData["emissionsThreshold"];
  total: number;
  period: string;
}) {
  if (!threshold) return null;
  const { status, limitTonnes, usedPercent } = threshold;
  const format = (value: number | string) => dashboardNumber(value);
  const comparable = status === "normal" || status === "warning" || status === "exceeded";
  const percent = Math.max(0, Number(usedPercent) || 0);
  const limit = Number(limitTonnes) || 0;
  const remaining = Number(threshold.remainingTonnes) || 0;
  // Expand the axis beyond 100% so exceeding the limit remains visible.
  const axisMax = Math.max(100, Math.ceil(percent / 20) * 20);
  const label = status === "exceeded" ? "Limit reached or exceeded" : status === "warning" ? "Approaching limit" : "Within limit";
  const fill = status === "exceeded" ? "bg-red-600" : status === "warning" ? "bg-amber-500" : "bg-green-700";
  const tone = status === "exceeded" ? "bg-red-50 text-red-800" : status === "warning" ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800";
  return (
    <section aria-label="Monthly emissions threshold" className="h-full rounded-2xl border border-[#E2E8E3] bg-white p-5 shadow-xs flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-bold text-[#111827]">Monthly emissions threshold</h2>
        <p className="mt-1 text-xs text-[#5F6B61]">{period} · Before offsets</p>
      </div>
      {!comparable ? (
        <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          {status === "not_configured"
            ? "No monthly limit is set. Ask an administrator to configure it in Companies → Edit Company."
            : `Monthly limit: ${format(limit)} tCO₂e. Select a single month to compare usage. Quarterly and annual totals are not compared with a monthly limit.`}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-3xl font-extrabold tabular-nums text-[#111827]">{format(percent)}<span className="text-base font-medium text-[#5F6B61]">% used</span></p>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>
          </div>
          <div role="img" aria-label={`${format(total)} of ${format(limit)} tCO₂e used, ${format(percent)} percent. Warning at 80 percent; limit at 100 percent.`} className="pt-6 pb-5">
            <div className="relative h-5 rounded-full bg-slate-100">
              <div className="absolute inset-y-0 left-0 rounded-l-full bg-green-100" style={{ width: `${80 / axisMax * 100}%` }} />
              <div className="absolute inset-y-0 bg-amber-100" style={{ left: `${80 / axisMax * 100}%`, width: `${20 / axisMax * 100}%` }} />
              <div className={`absolute inset-y-1 left-0 rounded-full ${fill}`} style={{ width: `${Math.min(percent / axisMax * 100, 100)}%` }} />
              <span className="absolute -top-6 -translate-x-1/2 text-[10px] font-semibold text-amber-800" style={{ left: `${80 / axisMax * 100}%` }}>80%</span>
              <span className="absolute -top-1 h-7 border-l-2 border-dashed border-amber-600" style={{ left: `${80 / axisMax * 100}%` }} />
              <span className="absolute -top-1 right-auto h-7 border-l-2 border-red-600" style={{ left: `${100 / axisMax * 100}%` }} />
              <span className="absolute top-7 left-0 text-[10px] text-slate-600">0%</span>
              <span className="absolute top-7 -translate-x-full text-[10px] font-semibold text-red-700" style={{ left: `${100 / axisMax * 100}%` }}>100% limit</span>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
            <div><dt className="text-[#5F6B61]">Recorded emissions</dt><dd className="mt-1 font-bold text-[#111827]">{format(total)} tCO₂e</dd></div>
            <div><dt className="text-[#5F6B61]">Monthly limit</dt><dd className="mt-1 font-bold text-[#111827]">{format(limit)} tCO₂e</dd></div>
          </dl>
          <p className={`rounded-lg p-3 text-xs font-semibold ${tone}`}>{remaining < 0 ? `${format(Math.abs(remaining))} tCO₂e over the limit` : `${format(remaining)} tCO₂e remaining`}</p>
          <p className="text-[11px] text-[#5F6B61]">Warning at 80% · Alert at 100%. Uses recorded gross emissions before offsets.</p>
        </>
      )}
      <p className="mt-auto text-[11px] leading-relaxed text-[#5F6B61]">Company monitoring target, not a legal limit. The current limit also applies when viewing previous months.</p>
    </section>
  );
}
