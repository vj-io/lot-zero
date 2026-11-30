import Link from 'next/link';

// A themed 404 (BFD-R7): plain words, two ways back. The header comes from the root layout.

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-[720px] px-4 pb-16 pt-12 md:px-6">
      <h1 className="display text-3xl font-semibold md:text-4xl">This page does not exist</h1>
      <p className="mt-3 max-w-[60ch] text-muted">The address may be mistyped, or the page may have moved. Nothing was lost.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/seance" className="btn btn-primary">
          Go to the workspace
        </Link>
        <Link href="/" className="btn btn-secondary">
          Back to the home page
        </Link>
      </div>
    </main>
  );
}
