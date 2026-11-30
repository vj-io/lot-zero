'use client';

import type { Ack997Download } from '@lotzero/core';
import { Abbr } from '../Marks';

// Draft X12 997 acknowledgment for a reviewed X12 file (ACK-R2.4). A download only: nothing is sent to the
// trading partner. Non-accepted statuses use the neutral warn style; red stays reserved for affected flow.

export const ACK997_STATUS_LABEL: Record<Ack997Download['status'], string> = {
  A: 'accepted',
  E: 'accepted with errors',
  P: 'partially accepted',
  R: 'rejected',
};

export function Ack997Draft({ ack }: { ack: Ack997Download }) {
  function save() {
    const url = URL.createObjectURL(new Blob([ack.text], { type: 'application/edi-x12' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = ack.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  const accepted = ack.status === 'A';
  return (
    <div className="mt-3 border-t border-hairline pt-3 text-sm">
      <p data-testid="ack997-status" className={accepted ? undefined : 'mark-warn'}>
        {!accepted && <span aria-hidden="true">⚠ </span>}
        <Abbr term="997">997 acknowledgement</Abbr>: {ACK997_STATUS_LABEL[ack.status]}
      </p>
      <button type="button" className="btn btn-secondary mt-2" onClick={save}>
        Download 997 acknowledgement · draft, not sent
      </button>
      <p className="mt-1 text-xs text-muted">A 997 tells the sender that the X12 file arrived. This one is a draft for you to send yourself.</p>
    </div>
  );
}
