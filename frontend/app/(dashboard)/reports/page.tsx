"use client";
import {csvCell} from "@/lib/utils/csv";
import React, { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { reportsApi } from "@/lib/api/reports";
import { useAuthSession } from "@/lib/auth/AuthSessionProvider";
import { EmissionsReport } from "@/types";
import { AlertCircle, Download, FileText, Loader2, RefreshCw, ShieldCheck } from "lucide-react";

export default function ReportsPage() {
  const { user, selectedCompanyId, companies } = useAuthSession();
  const [year, setYear] = useState("");
  const [report, setReport] = useState<EmissionsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const resolveCompanyName = (id: string) =>
    companies.find((c) => c.id === id)?.name || "Organization";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(
        await reportsApi.getEmissionsReport({
          companyId: user.role === "ADMIN" ? selectedCompanyId : undefined,
          year: year || undefined,
        })
      );
    } catch (err: unknown) {
      setReport(null);
      setError(err instanceof Error ? err.message : "Unable to load the emissions report.");
    } finally {
      setLoading(false);
    }
  }, [year, selectedCompanyId, user.role]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const exportCsv = () => {
    if (!report) return;
    const companyTitle = resolveCompanyName(report.companyId);
    const csv=csvCell;
    const rows = [
      "Company,Period,Category,tCO2e",
      ...report.breakdown.map((row) => [companyTitle,report.period.label,row.category,row.co2e].map(csv).join(",")),
      [companyTitle,report.period.label,"Total",report.totalCo2e].map(csv).join(","),
    ];
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `ecotrack-${report.companyId}-emissions-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeCompanyName = resolveCompanyName(selectedCompanyId);

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header title="Reports" subtitle="Sustainability reporting and compliance" />
      <main id="page-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight">Emissions Reports</h2>
            <p className="text-sm text-[#5F6B61] mt-0.5">
              {activeCompanyName} — authoritative emissions totals and category breakdown.
            </p>
          </div>
          <div className="flex gap-2.5">
            <select
              aria-label="Reporting year"
              value={year}
              onChange={(event) => setYear(event.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E2E8E3] bg-white text-xs font-semibold text-[#111827]"
            >
              <option value="">All recorded periods</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>
            <Button
              variant="outline"
              size="md"
              disabled={!report}
              onClick={exportCsv}
              leftIcon={<Download className="w-4 h-4 text-[#2E7D32]" />}
            >
              Export CSV
            </Button>
          </div>
        </div>
        {loading ? (
          <div className="py-24 flex flex-col items-center gap-3 text-xs text-[#5F6B61]">
            <Loader2 className="w-7 h-7 text-[#2E7D32] animate-spin" />
            Loading authenticated report data...
          </div>
        ) : error ? (
          <div className="py-16 bg-white rounded-2xl border border-[#E2E8E3] text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-[#DC2626] mx-auto" />
            <p className="text-sm font-semibold text-[#B91C1C]">{error}</p>
            <Button variant="outline" size="sm" onClick={load} leftIcon={<RefreshCw className="w-4 h-4" />}>
              Retry
            </Button>
          </div>
        ) : (
          report && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Metric
                  icon={<FileText className="w-4 h-4" />}
                  label="Total Estimated Emissions"
                  value={`${report.totalCo2e.toLocaleString(undefined, { maximumFractionDigits: 11 })} tCO₂e`}
                />
                <Metric
                  icon={<ShieldCheck className="w-4 h-4" />}
                  label="Emissions Records"
                  value={String(report.recordCount)}
                />
                <Metric
                  icon={<FileText className="w-4 h-4" />}
                  label="Reporting Period"
                  value={report.period.label}
                />
              </div>
              <section className="bg-white rounded-2xl border border-[#E2E8E3] shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F3F4F6]">
                  <h3 className="text-sm font-bold text-[#111827]">Emissions by Category</h3>
                  <p className="text-xs text-[#5F6B61]">Stored calculation results, aggregated by the backend.</p>
                </div>
                {report.breakdown.length ? (
                  <div className="divide-y divide-[#F3F4F6]">
                    {report.breakdown.map((item) => (
                      <div key={item.category} className="px-5 py-4 flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#111827]">{item.category}</span>
                        <span className="text-sm font-bold text-[#2E7D32]">{item.co2e.toLocaleString(undefined, { maximumFractionDigits: 11 })} tCO₂e</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-14 text-center text-sm text-[#6B7280]">
                    No stored emissions match this reporting period.
                  </div>
                )}
              </section>
            </>
          )
        )}
      </main>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-[#E2E8E3] shadow-xs">
      <div className="flex justify-between">
        <span className="text-xs font-semibold text-[#5F6B61]">{label}</span>
        <span className="text-[#2E7D32]">{icon}</span>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-[#111827]">{value}</p>
    </div>
  );
}
