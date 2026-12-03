/**
 * Listings the board has doubts about, and the papers people attach to settle them.
 *
 * Nothing here blocks anybody: a listing in this queue is still live. The queue exists so a
 * person looks at the ones most likely to be a scam first. Every row says in words why it is
 * here, who posted it and how long they have been around. A reviewer can clear it (it stays
 * clear and is not queued again for the same signs), ask the poster for proof, look at the papers
 * they sent and approve or refuse each, or take the listing down through the usual takedown.
 *
 * The papers are private. They are fetched with the reviewer's token and shown from memory;
 * there is no link to share and nothing is cached.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, fmtDate, fmtDateTime, useToasts,
} from '../components/ui';
import { adminApi, type AdminIdentity, type ReviewBucket, type ReviewPage, type ReviewProof, type ReviewRow } from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

const BUCKETS: { value: ReviewBucket; label: string }[] = [
  { value: 'needs_review', label: 'Needs a look' },
  { value: 'papers', label: 'Papers waiting' },
  { value: 'cleared', label: 'Cleared' },
  { value: 'all', label: 'Everything flagged' },
];

const money = (row: ReviewRow) => {
  if (row.price == null) return null;
  const amount = `${row.currencyCode} ${row.price.toLocaleString()}`;
  return row.rentPeriod ? `${amount} / ${row.rentPeriod}` : amount;
};

const size = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const proofTone = (status: string) => (status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning');
const proofWords = (status: string) => (status === 'approved' ? 'Approved' : status === 'rejected' ? 'Refused' : 'Waiting');

export function ListingReview({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [bucket, setBucket] = useState<ReviewBucket>('needs_review');
  const [search, setSearch] = useState('');
  const [typed, setTyped] = useState('');
  const [pageIndex, setPageIndex] = useState(1);
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<{ kind: 'clear' | 'ask'; row: ReviewRow } | null>(null);
  const [takingDown, setTakingDown] = useState<ReviewRow | null>(null);
  const canAct = identity.canManageContent;

  const load = useCallback(() => {
    adminApi.listingReview(bucket, search, pageIndex)
      .then(result => { setPage(result); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the queue.')));
  }, [bucket, search, pageIndex]);
  useEffect(load, [load]);

  const choose = (next: ReviewBucket) => { setBucket(next); setPageIndex(1); setPage(null); };

  if (error && !page) return <ErrorNote message={error} />;

  const count = (value: ReviewBucket) =>
    !page ? null : value === 'needs_review' ? page.needsReview : value === 'papers' ? page.papersWaiting : value === 'cleared' ? page.cleared : null;
  const pages = page ? Math.max(1, Math.ceil(page.totalCount / page.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Listing review"
        subtitle="Listings that look like the usual shape of a scam, are copies of another, or have been reported by several people. They stay live while you look. The riskiest come first."
      />

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        {BUCKETS.map(option => {
          const active = option.value === bucket;
          const n = count(option.value);
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => choose(option.value)}
              aria-pressed={active}
              style={{
                padding: '8px 14px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                border: `1px solid ${active ? t.brand : t.border}`, background: active ? t.brand : t.surface, color: active ? t.brandText : t.text,
              }}
            >
              {option.label}{n != null ? ` · ${n}` : ''}
            </button>
          );
        })}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, minWidth: 240 }}>
          <Input value={typed} onChange={setTyped} placeholder="Search title, poster or town" onEnter={() => { setSearch(typed); setPageIndex(1); }} />
          <Button onClick={() => { setSearch(typed); setPageIndex(1); }}>Search</Button>
        </div>
      </div>

      {!page ? <Loading /> : page.items.length === 0 ? (
        <EmptyState
          icon="check"
          title={bucket === 'needs_review' ? 'Nothing needs a look' : bucket === 'papers' ? 'No papers are waiting' : 'Nothing here'}
          message={search ? 'Nothing matches that search.' : 'New doubts appear here the moment a listing is posted or reported.'}
        />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {page.items.map(row => (
            <ReviewCard
              key={row.listingId}
              row={row}
              canAct={canAct}
              onClear={() => setActing({ kind: 'clear', row })}
              onAsk={() => setActing({ kind: 'ask', row })}
              onTakeDown={() => setTakingDown(row)}
              onChanged={load}
              push={push}
            />
          ))}
        </div>
      )}

      {page && pages > 1 ? (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', marginTop: 16 }}>
          <Button size="sm" disabled={pageIndex <= 1} onClick={() => setPageIndex(pageIndex - 1)}>Earlier</Button>
          <span style={{ color: t.textMuted, fontSize: 12.5 }}>Page {pageIndex} of {pages}</span>
          <Button size="sm" disabled={pageIndex >= pages} onClick={() => setPageIndex(pageIndex + 1)}>Later</Button>
        </div>
      ) : null}

      {acting ? (
        <NoteModal
          kind={acting.kind}
          row={acting.row}
          onClose={() => setActing(null)}
          onDone={message => { push(message); setActing(null); load(); }}
        />
      ) : null}
      {takingDown ? (
        <TakeDownModal
          row={takingDown}
          onClose={() => setTakingDown(null)}
          onDone={message => { push(message); setTakingDown(null); load(); }}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function ReviewCard({ row, canAct, onClear, onAsk, onTakeDown, onChanged, push }: {
  row: ReviewRow; canAct: boolean; onClear: () => void; onAsk: () => void; onTakeDown: () => void; onChanged: () => void;
  push: (message: string, tone?: 'error') => void;
}) {
  const { t } = useTheme();
  const price = money(row);
  const live = row.status === 'Active' || row.status === 'active';
  return (
    <Card>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: t.text }}>{row.title}</div>
        <Pill tone={row.state === 'needs_review' ? 'danger' : row.state === 'cleared' ? 'success' : 'neutral'}>
          {row.state === 'needs_review' ? `Risk ${row.weight}` : row.state === 'cleared' ? 'Cleared' : 'Not queued'}
        </Pill>
        {!live ? <Pill tone="neutral">{row.status}</Pill> : null}
        {row.openReports > 0 ? <Pill tone="warning">{row.openReports} report{row.openReports === 1 ? '' : 's'}</Pill> : null}
        <span style={{ marginLeft: 'auto', color: t.textMuted, fontSize: 12 }}>
          {row.flaggedAt ? `Flagged ${fmtDateTime(row.flaggedAt)}` : `Posted ${fmtDateTime(row.postedAt)}`}
        </span>
      </div>
      <div style={{ color: t.textMuted, fontSize: 13, marginTop: 4 }}>
        {[row.category, row.city, price].filter(Boolean).join(' · ')}
      </div>

      {row.signs.length > 0 ? (
        <ul style={{ margin: '12px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {row.signs.map(sign => (
            <li key={sign.code} style={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 10, alignItems: 'start' }}>
              <span
                aria-hidden="true"
                style={{ width: 28, height: 22, borderRadius: 6, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, background: t.warningSoft, color: t.warning, fontVariantNumeric: 'tabular-nums' }}
              >
                +{sign.weight}
              </span>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: t.text }}>{sign.title}</div>
                <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.55 }}>{sign.why}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {row.duplicateOfTitle ? (
        <div style={{ marginTop: 10, fontSize: 13, color: t.text }}>
          {row.signs.some(sign => sign.code === 'photo_reused')
            ? <>Has a picture that looks the same as one on <strong>{row.duplicateOfTitle}</strong>, posted by someone else (even if resized or re-coloured).</>
            : <>Looks like a copy of <strong>{row.duplicateOfTitle}</strong>, posted by someone else.</>}
        </div>
      ) : null}

      <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: t.surfaceMuted, display: 'grid', gap: 3, fontSize: 12.5, color: t.textMuted }}>
        <div>
          <strong style={{ color: t.text }}>{row.posterName}</strong>
          {row.posterContact ? ` · ${row.posterContact}` : ''}
          {' · '}{row.posterIdentityVerified ? 'ID checked' : 'ID not checked'}
        </div>
        <div>Member since {fmtDate(row.posterMemberSince)} · {row.posterListings} listing{row.posterListings === 1 ? '' : 's'} in all</div>
        <div>
          {row.postedFor === 'other' ? `Posted for someone else — owner check: ${row.ownerCheck}` : 'Posted for themselves'}
        </div>
      </div>

      {row.proofRequestedAt ? (
        <div style={{ marginTop: 10, fontSize: 12.5, color: t.textMuted }}>
          You asked for proof on {fmtDateTime(row.proofRequestedAt)}{row.proofRequestNote ? `: “${row.proofRequestNote}”` : '.'}
        </div>
      ) : null}
      {row.reviewNote ? (
        <div style={{ marginTop: 6, fontSize: 12.5, color: t.textMuted }}>Last note: “{row.reviewNote}”</div>
      ) : null}

      {row.proofs.length > 0 ? (
        <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: t.text }}>Papers from the poster</div>
          {row.proofs.map(proof => (
            <ProofLine key={proof.id} proof={proof} canAct={canAct} onChanged={onChanged} push={push} />
          ))}
        </div>
      ) : null}

      {canAct ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          {row.state !== 'cleared' ? <Button tone="primary" size="sm" onClick={onClear}>It is fine — clear it</Button> : null}
          <Button size="sm" onClick={onAsk}>Ask for proof</Button>
          {live ? <Button tone="danger" size="sm" onClick={onTakeDown}>Take it down</Button> : null}
        </div>
      ) : null}
    </Card>
  );
}

function ProofLine({ proof, canAct, onChanged, push }: {
  proof: ReviewProof; canAct: boolean; onChanged: () => void; push: (message: string, tone?: 'error') => void;
}) {
  const { t } = useTheme();
  const [opening, setOpening] = useState(false);
  const [deciding, setDeciding] = useState<boolean | null>(null);

  const open = () => {
    setOpening(true);
    // The tab is opened in the click so a pop-up blocker lets it through; the file arrives after.
    const tab = window.open('', '_blank');
    adminApi.listingProofFile(proof.id)
      .then(blob => {
        const url = URL.createObjectURL(blob);
        if (tab) tab.location.href = url; else window.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
      })
      .catch((caught: unknown) => { tab?.close(); push(err(caught, 'Could not open the paper.'), 'error'); })
      .finally(() => setOpening(false));
  };

  return (
    <div style={{ border: `1px solid ${t.border}`, borderRadius: 10, padding: '10px 12px', display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: t.text }}>{proof.kindName}</span>
        <Pill tone={proofTone(proof.status)}>{proofWords(proof.status)}</Pill>
        {proof.sameFileElsewhere ? <Pill tone="danger">Same file is on another listing</Pill> : null}
        <span style={{ color: t.textMuted, fontSize: 12 }}>{size(proof.bytes)} · added {fmtDate(proof.addedAt)}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <Button size="sm" onClick={open} disabled={opening}>{opening ? 'Opening…' : 'Open'}</Button>
          {canAct && proof.status === 'pending' ? (
            <>
              <Button size="sm" tone="primary" onClick={() => setDeciding(true)}>Approve</Button>
              <Button size="sm" tone="danger" onClick={() => setDeciding(false)}>Refuse</Button>
            </>
          ) : null}
        </span>
      </div>
      {proof.reviewNote ? <div style={{ fontSize: 12.5, color: t.textMuted }}>“{proof.reviewNote}”</div> : null}
      {deciding !== null ? (
        <DecideModal
          proof={proof}
          approve={deciding}
          onClose={() => setDeciding(null)}
          onDone={message => { push(message); setDeciding(null); onChanged(); }}
        />
      ) : null}
    </div>
  );
}

function DecideModal({ proof, approve, onClose, onDone }: { proof: ReviewProof; approve: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = approve || note.trim().length >= 5;

  const submit = () => {
    if (!ready || busy) return;
    setBusy(true);
    adminApi.decideListingProof(proof.id, approve, note.trim())
      .then(() => onDone(approve ? 'Approved. The poster has been told.' : 'Refused. The poster has been told why.'))
      .catch((caught: unknown) => setError(err(caught, 'That did not work.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`${approve ? 'Approve' : 'Refuse'} the ${proof.kindName.toLowerCase()}`} onClose={onClose} width={500}>
      <p style={{ color: t.textMuted, fontSize: 13, lineHeight: 1.65, marginTop: 0 }}>
        {approve
          ? 'The listing earns the “papers” badge for this paper. Only approve one you have opened and that plainly shows the poster has the right to let or sell the place.'
          : 'The poster is told this paper was not accepted and reads your reason, so say what would be accepted instead.'}
      </p>
      <Field label={approve ? 'A note (optional)' : 'Why it was refused'}>
        <Textarea value={note} onChange={setNote} rows={3} placeholder={approve ? '' : 'e.g. The name on the paper is not the name of the owner you gave.'} />
      </Field>
      {error ? <ErrorNote message={error} /> : null}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button tone={approve ? 'primary' : 'danger'} disabled={!ready || busy} onClick={submit}>{approve ? 'Approve' : 'Refuse'}</Button>
      </div>
    </Modal>
  );
}

function NoteModal({ kind, row, onClose, onDone }: { kind: 'clear' | 'ask'; row: ReviewRow; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clearing = kind === 'clear';
  const ready = note.trim().length >= 5;

  const submit = () => {
    if (!ready || busy) return;
    setBusy(true);
    const call = clearing ? adminApi.clearListingReview(row.listingId, note.trim()) : adminApi.askListingProof(row.listingId, note.trim());
    call
      .then(() => onDone(clearing ? `“${row.title}” is cleared.` : `${row.posterName} has been asked for proof.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not work.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={clearing ? `Clear “${row.title}”` : `Ask ${row.posterName} for proof`} onClose={onClose} width={520}>
      <p style={{ color: t.textMuted, fontSize: 13, lineHeight: 1.65, marginTop: 0 }}>
        {clearing
          ? 'It leaves the queue and is not queued again for the same signs. New reports filed after today can still bring it back. Your note is kept on the audit trail.'
          : 'They get a notification and a banner on the listing asking for a paper. The listing stays live. Tell them exactly what you need to see.'}
      </p>
      <Field label={clearing ? 'Why it is fine' : 'What the poster should send'}>
        <Textarea
          value={note}
          onChange={setNote}
          rows={3}
          placeholder={clearing ? 'e.g. Rang the owner, they confirmed and the keys are with the agent.' : 'e.g. A tenancy paper or a utility bill in the owner’s name.'}
        />
      </Field>
      {error ? <ErrorNote message={error} /> : null}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={!ready || busy} onClick={submit}>{clearing ? 'Clear it' : 'Ask for proof'}</Button>
      </div>
    </Modal>
  );
}

function TakeDownModal({ row, onClose, onDone }: { row: ReviewRow; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = reason.trim().length >= 5;

  const submit = () => {
    if (!ready || busy) return;
    setBusy(true);
    adminApi.takedown('listing', row.listingId, { removed: true, reason: reason.trim() })
      .then(() => onDone(`“${row.title}” is down.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not work.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Take “${row.title}” down`} onClose={onClose} width={520}>
      <p style={{ color: t.textMuted, fontSize: 13, lineHeight: 1.65, marginTop: 0 }}>
        It disappears from the board straight away and {row.posterName} is told why. You can put it back from Posted content.
      </p>
      <Field label="Reason (the poster reads this)">
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="e.g. The same house is advertised by its real owner." />
      </Field>
      {error ? <ErrorNote message={error} /> : null}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button tone="danger" disabled={!ready || busy} onClick={submit}>Take it down</Button>
      </div>
    </Modal>
  );
}
