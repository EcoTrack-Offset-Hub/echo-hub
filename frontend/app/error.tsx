"use client";

import Link from 'next/link';

export default function PageError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main id="page-content" tabIndex={-1} className="min-h-[60vh] flex items-center justify-center bg-[#F8FAF8] p-6">
      <section role="alert" className="max-w-lg rounded-2xl border border-[#E2E8E3] bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-[#111827]">This page could not be displayed</h1>
        <p className="mt-3 text-sm text-[#5F6B61]">Try loading the page again. If you were submitting a purchase or saving a record, check its history before submitting it again.</p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button type="button" onClick={retry} className="rounded-lg bg-[#2E7D32] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800">Try again</button>
          <Link href="/dashboard" className="text-sm font-semibold text-green-800 underline">Return to dashboard</Link>
        </div>
      </section>
    </main>
  );
}
