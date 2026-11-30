import Link from 'next/link';
import { plural } from '@/lib/ui/format';

// Status and error boxes shared by the file cards and the chat card.

export function Added({ added, warnings = [] }: { added: { locations: number; lots: number; events: number }; warnings?: string[] }) {
  return (
    <div role="status" className="mt-3 rounded-md border border-hairline bg-surface-2 p-3 text-sm">
      <p className="font-semibold">
        Added to this browser&apos;s session: {plural(added.events, 'event')}, {plural(added.lots, 'new lot')}, {plural(added.locations, 'new location')}.
      </p>
      {added.events === 0 && <p className="text-muted">Everything in this file was already in the session.</p>}
      {warnings.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-muted">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <Link href="/seance" className="btn btn-primary mt-3">
        See it on the map
      </Link>
    </div>
  );
}

export function ErrorBox({ message, onDiscard, discardLabel = 'Remove this file' }: { message: string; onDiscard: () => void; discardLabel?: string }) {
  return (
    <div role="alert" className="mt-3 rounded-md border border-danger p-3 text-sm">
      <p>{message}</p>
      <button type="button" className="btn btn-secondary mt-2" onClick={onDiscard}>
        {discardLabel}
      </button>
    </div>
  );
}
