'use client';

import type { HoldListsResponse } from '@lotzero/core';
import type { Load } from '@/lib/ui/hooks';
import { formatInt, formatLb } from '@/lib/ui/format';
import { Abbr } from '../Marks';

// "Who pulls what" (RA-R8): one row per distribution centre or store that holds traced lots, from the same
// /api/export/holds response the files use. A table only, so it is the keyboard-reachable twin of the files.
// BFD-R2 / BFD-R8: a real heading, and the pull-specific columns. The pounds here are what was shipped to the site
// (a shipment with no receiving record counts too), so they are labelled "shipped here — pull this".

const TYPE_LABEL = { dc: 'DC', store: 'Store' } as const;

function Heading() {
  return (
    <>
      <h2 id="pull-title" className="panel-title">
        Who pulls what
      </h2>
      <p className="mt-1 text-sm text-muted">Shipped here — pull this. The lots, quantities and pounds each site has to hold, from the same records as the hold list files.</p>
    </>
  );
}

export function PullTable({ holds }: { holds: Load<HoldListsResponse> & { retry: () => void } }) {
  if (holds.status === 'loading')
    return (
      <div className="panel p-4 text-sm">
        <Heading />
        <p className="mt-2 text-muted">The pull list appears when the trace has loaded.</p>
      </div>
    );
  if (holds.status === 'error') {
    return (
      <div className="panel p-4 text-sm">
        <Heading />
        <div role="alert" className="alert mt-2 p-3">
          <p>The pull list could not be loaded: {holds.error.message}</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={holds.retry}>
            Retry the pull list
          </button>
        </div>
      </div>
    );
  }
  const { lists } = holds.data;
  if (lists.length === 0)
    return (
      <div className="panel p-4 text-sm">
        <Heading />
        <p className="mt-2 text-muted">No distribution centre or store received a traced lot.</p>
      </div>
    );
  return (
    <div className="panel p-4 md:p-5">
      <Heading />
      {/* tabIndex lets keyboard users scroll the table sideways on a narrow screen (axe scrollable-region-focusable, RA-R8.2) */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="mt-3 overflow-x-auto rounded-md border border-hairline" role="region" aria-label="Pull list table" tabIndex={0}>
        <table className="w-full border-collapse text-sm" aria-labelledby="pull-title">
          <thead className="bg-surface-2">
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
              <th scope="col" className="hidden bg-surface-2 px-3 py-2 text-left font-medium md:table-cell">
                Quantity to pull
              </th>
              <th scope="col" className="bg-surface-2 px-3 py-2 text-right font-medium">
                Pounds to pull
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
                  <td className="hidden px-3 py-2 text-muted sm:table-cell">{l.type === 'dc' ? <Abbr term="DC">DC</Abbr> : TYPE_LABEL[l.type]}</td>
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
                  <td className="mono hidden px-3 py-2 text-xs md:table-cell">
                    {l.totals.quantityByUom.length ? l.totals.quantityByUom.map((q) => `${formatInt(q.quantity)} ${q.uom}`).join(' · ') : '—'}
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
      <p className="mt-2 text-xs text-muted" data-testid="pull-note">
        Shipped here also counts shipments that have no receiving record, so it can be larger than “received here” in the trace table above. Pull the larger figure.
      </p>
    </div>
  );
}
