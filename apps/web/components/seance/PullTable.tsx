'use client';

import type { HoldListsResponse } from '@lotzero/core';
import type { Load } from '@/lib/ui/hooks';
import { formatLb } from '@/lib/ui/format';

// "Who pulls what" (RA-R8): one row per distribution centre or store that holds traced lots, from the same
// /api/export/holds response the files use. A table only, so it is the keyboard-reachable twin of the files.

const TYPE_LABEL = { dc: 'DC', store: 'Store' } as const;

export function PullTable({ holds }: { holds: Load<HoldListsResponse> & { retry: () => void } }) {
  if (holds.status === 'loading') return <div className="panel p-4 text-sm text-muted">The pull list appears when the trace has loaded.</div>;
  if (holds.status === 'error') {
    return (
      <div role="alert" className="alert p-3 text-sm">
        <p>The pull list could not be loaded: {holds.error.message}</p>
        <button type="button" className="btn btn-secondary mt-2" onClick={holds.retry}>
          Retry the pull list
        </button>
      </div>
    );
  }
  const { lists } = holds.data;
  if (lists.length === 0) return <div className="panel p-4 text-sm text-muted">No distribution centre or store received a traced lot.</div>;
  return (
    // tabIndex lets keyboard users scroll the region (axe scrollable-region-focusable, RA-R8.2)
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="overflow-auto rounded-md border border-hairline md:max-h-[420px]" role="region" aria-labelledby="pull-caption" tabIndex={0}>
      <table className="w-full border-collapse text-sm">
        <caption id="pull-caption" className="px-3 py-2 text-left text-sm text-muted">
          Who pulls what
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-2">
          <tr>
            <th scope="col" className="bg-surface-2 px-3 py-2 text-left font-medium">
              Location
            </th>
            <th scope="col" className="hidden bg-surface-2 px-3 py-2 text-left font-medium sm:table-cell">
              Type
            </th>
            <th scope="col" className="bg-surface-2 px-3 py-2 text-left font-medium">
              Lots
            </th>
            <th scope="col" className="bg-surface-2 px-3 py-2 text-right font-medium">
              Pounds
            </th>
          </tr>
        </thead>
        <tbody>
          {lists.map((l) => {
            const tlcs = [...new Set(l.lines.map((x) => x.tlc))];
            return (
              <tr key={l.locationId} className="border-t border-hairline">
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  {l.name}
                </th>
                <td className="hidden px-3 py-2 text-muted sm:table-cell">{TYPE_LABEL[l.type]}</td>
                <td className="mono px-3 py-2 text-xs">
                  {tlcs.length ? (
                    <span className="flex flex-wrap gap-x-2">
                      {tlcs.map((t) => (
                        <span key={t} className="whitespace-nowrap">
                          {t}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="font-sans text-muted">none recorded</span>
                  )}
                </td>
                <td className="mono whitespace-nowrap px-3 py-2 text-right">
                  {formatLb(l.totals.lb)}
                  {!l.totals.lbComplete && <span className="ml-2 font-sans text-xs text-muted">pounds incomplete</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
