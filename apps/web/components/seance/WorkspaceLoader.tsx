'use client';

import dynamic from 'next/dynamic';

// The workspace reads localStorage (session, seen records) from its first render, so it renders in
// the browser only; the server sends this plain loading state.
const Workspace = dynamic(() => import('./Workspace'), {
  ssr: false,
  loading: () => (
    <main id="main" className="mx-auto max-w-[1440px] px-4 pt-10 md:px-6">
      <p className="text-muted">Opening the workspace…</p>
    </main>
  ),
});

export function WorkspaceLoader(props: { initialTlc: string; scenarioTlc: string; candidates: string[] }) {
  return <Workspace {...props} />;
}
