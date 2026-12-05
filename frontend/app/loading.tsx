export default function PageLoading() {
  return (
    <main id="page-content" tabIndex={-1} className="min-h-[60vh] flex items-center justify-center bg-[#F8FAF8] p-6">
      <div role="status" className="rounded-2xl border border-[#E2E8E3] bg-white p-6 text-sm text-[#374151] shadow-sm">Loading page. Please wait...</div>
    </main>
  );
}
