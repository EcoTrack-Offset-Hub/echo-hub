"use client";
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api/client';
type Catalog = {
  reviewedOn: string;
  factors: { id: string; title: string; publisher: string; location: string; dataPeriod: string; unit: string; values: string; documentUrl: string; page: number; reason: string }[];
  projects: { id: string; title: string; registryId: string; country: string; type: string; registryUrl: string; evidenceUrl: string; evidencePublisher: string; observedStatus: string; notice: string }[];
  categoryReviewNeeds: Record<string,string>;
};
export function SourceReferences({ kind }: { kind: 'factors' | 'projects' }) {
  const [data,setData]=useState<Catalog|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{const controller=new AbortController();apiClient<Catalog>('/api/source-references',{signal:controller.signal}).then(setData).catch(()=>{if(!controller.signal.aborted)setError(true);});return()=>controller.abort();},[]);
  return <details className="rounded-2xl border border-slate-200 bg-white p-5">
    <summary className="cursor-pointer font-semibold text-green-800">{kind==='factors'?'Factor sources and review requirements':'Real registry references — information only'}</summary>
    {error?<p role="alert" className="mt-3 text-sm text-red-700">Source references could not load. Refresh to retry.</p>:!data?<p role="status" className="mt-3 text-sm">Loading sources…</p>:<div className="mt-4 space-y-4 text-sm text-slate-700">
      <p>Sources checked {data.reviewedOn}. {kind==='factors'?'Published values and applicability are reviewed separately. The existing demonstration factors are not validated by these references.':'These records are separate from the demo marketplace. They have no EcoTrack price, saleable quantity or purchase action. Registry status may change.'}</p>
      <div className="grid gap-4 md:grid-cols-2">{kind==='factors'?data.factors.map(row=><article key={row.id} className="rounded-xl border border-slate-200 p-4 space-y-2"><h3 className="font-semibold">{row.title}</h3><p>{row.publisher}</p><p>{row.location}; {row.dataPeriod}</p><p>{row.values} ({row.unit})</p><p className="text-amber-900">{row.reason}</p><a className="inline-block text-green-800 underline" target="_blank" rel="noopener noreferrer" href={row.documentUrl}>Open source document, page {row.page}</a></article>):data.projects.map(row=><article key={row.id} className="rounded-xl border border-slate-200 p-4 space-y-2"><p className="text-xs font-semibold text-amber-900">Reference only · {row.registryId}</p><h3 className="font-semibold">{row.title}</h3><p>{row.country} · {row.type}</p><p>{row.observedStatus}</p><p>{row.notice}</p><p className="text-xs">Evidence: {row.evidencePublisher}</p><div className="flex gap-4"><a className="text-green-800 underline" target="_blank" rel="noopener noreferrer" href={row.registryUrl}>Open registry</a><a className="text-green-800 underline" target="_blank" rel="noopener noreferrer" href={row.evidenceUrl}>Read evidence</a></div></article>)}</div>
      {kind==='factors'&&<details><summary className="cursor-pointer font-medium">What each category still needs</summary><dl className="mt-3 space-y-3">{Object.entries(data.categoryReviewNeeds).map(([name,need])=><div key={name}><dt className="font-semibold">{name}</dt><dd>{need}</dd></div>)}</dl></details>}
    </div>}
  </details>;
}
