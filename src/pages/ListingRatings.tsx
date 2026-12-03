/**
 * Seller ratings the board can take out.
 *
 * A seller who thinks a rating is unfair, or a revenge one, can report it from the app. A report never
 * hides anything by itself: the rating stays up until a person here looks at it and decides. Hiding needs a
 * reason, which goes on the audit trail and is shown to the next person who looks. A hidden rating drops out
 * of the seller's average and the public reviews, and it can be put back. Closing a report keeps the rating up
 * and lets the seller report it again if something new happens.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Actions, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, fmtDate, fmtDateTime, useToasts,
} from '../components/ui';
import { adminApi, type AdminIdentity, type RatingBucket, type RatingPage, type RatingRow } from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

const BUCKETS: { value: RatingBucket; label: string; empty: string }[] = [
  { value: 'reported', label: 'Reported by the seller', empty: 'No rating is waiting for a decision.' },
  { value: 'low', label: 'One and two stars', empty: 'No low ratings are up.' },
  { value: 'hidden', label: 'Hidden', empty: 'No rating has been hidden.' },
  { value: 'all', label: 'Everything', empty: 'Nothing here.' },
];

const stars = (n: number) => `${'★'.repeat(n)}${'☆'.repeat(Math.max(0, 5 - n))}`;

export function ListingRatings({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [bucket, setBucket] = useState<RatingBucket>('reported');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [pageIndex, setPageIndex] = useState(1);
  const [page, setPage] = useState<RatingPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hiding, setHiding] = useState<RatingRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const canAct = identity.canManageContent;

  const load = useCallback(() => {
    adminApi.listingRatings(bucket, search, pageIndex)
      .then(result => { setPage(result); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the ratings.')));
  }, [bucket, search, pageIndex]);
  useEffect(load, [load]);

  const choose = (next: RatingBucket) => { setBucket(next); setPageIndex(1); setPage(null); };

  const run = (row: RatingRow, call: Promise<unknown>, done: string) => {
    setBusy(row.id);
    call
      .then(() => { push(done); load(); })
      .catch((caught: unknown) => push(err(caught, 'That did not work.'), 'error'))
      .finally(() => setBusy(null));
  };

  if (error && !page) return <ErrorNote message={error} />;
  const pages = page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1;
  const active = BUCKETS.find(b => b.value === bucket)!;

  return (
    <>
      <PageHeader
        title="Seller ratings"
        subtitle="A seller can report a rating they think is unfair. A report hides nothing: the rating stays up until you decide. Hiding takes it out of the seller's average and the public reviews, and can be undone."
      />

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        {BUCKETS.map(option => {
          const on = option.value === bucket;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => choose(option.value)}
              aria-pressed={on}
              style={{
                padding: '8px 14px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                border: `1px solid ${on ? t.brand : t.border}`, background: on ? t.brand : t.surface, color: on ? t.brandText : t.text,
              }}
            >
              {option.label}
            </button>
          );
        })}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, minWidth: 240 }}>
          <Input value={typed} onChange={setTyped} placeholder="Search a name or a word in the review" onEnter={() => { setSearch(typed); setPageIndex(1); }} />
          <Button onClick={() => { setSearch(typed); setPageIndex(1); }}>Search</Button>
        </div>
      </div>

      {!page ? <Loading /> : page.items.length === 0 ? (
        <EmptyState icon="check" title={active.empty} message={search ? 'Nothing matches that search.' : undefined} />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {page.items.map(row => (
            <Card key={row.id}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                <span aria-label={`${row.stars} out of 5`} style={{ color: t.warning, fontSize: 16, letterSpacing: 1 }}>{stars(row.stars)}</span>
                {row.hidden ? <Pill tone="neutral">Hidden</Pill> : null}
                {row.reportedAt && !row.hidden ? <Pill tone="warning">Reported {fmtDate(row.reportedAt)}</Pill> : null}
                <span style={{ marginLeft: 'auto', fontSize: 12, color: t.textMuted }}>{fmtDate(row.dateCreated)}</span>
              </div>
              <div style={{ fontSize: 13, color: t.text, marginBottom: 8 }}>
                <strong>{row.raterName}</strong> rated <strong>{row.sellerName}</strong> on <span style={{ color: t.textMuted }}>{row.listingTitle}</span>
              </div>
              {row.comment
                ? <blockquote style={{ margin: '0 0 8px', padding: '2px 0 2px 12px', borderLeft: `3px solid ${t.border}`, fontSize: 13.5, lineHeight: 1.55, color: t.text }}>{row.comment}</blockquote>
                : <div style={{ fontSize: 12.5, color: t.textSubtle, marginBottom: 8 }}>No written review.</div>}
              {row.replyText ? (
                <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.5, marginBottom: 8 }}>
                  <strong style={{ color: t.text }}>Seller replied:</strong> {row.replyText}
                </div>
              ) : null}
              {row.reportNote ? (
                <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.5, marginBottom: 8 }}>
                  <strong style={{ color: t.text }}>Why the seller reported it:</strong> {row.reportNote}
                </div>
              ) : null}
              {row.hidden ? (
                <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.5, marginBottom: 8 }}>
                  Hidden {row.hiddenAt ? fmtDateTime(row.hiddenAt) : ''}{row.hiddenByName ? ` by ${row.hiddenByName}` : ''}
                  {row.hiddenReason ? <>. <strong style={{ color: t.text }}>Reason:</strong> {row.hiddenReason}</> : null}
                </div>
              ) : null}
              {canAct ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  {row.hidden ? (
                    <Button size="sm" disabled={busy === row.id} onClick={() => run(row, adminApi.unhideListingRating(row.id), 'The rating is back.')}>Put it back</Button>
                  ) : (
                    <>
                      <Button size="sm" tone="primary" disabled={busy === row.id} onClick={() => setHiding(row)}>Hide this rating</Button>
                      {row.reportedAt ? (
                        <Button size="sm" tone="subtle" disabled={busy === row.id} onClick={() => run(row, adminApi.dismissListingRatingReport(row.id), 'Report closed. The rating stays up.')}>Keep it up</Button>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {page && pages > 1 ? (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', marginTop: 16 }}>
          <Button size="sm" disabled={pageIndex <= 1} onClick={() => setPageIndex(pageIndex - 1)}>Earlier</Button>
          <span style={{ fontSize: 12.5, color: t.textMuted }}>Page {pageIndex} of {pages}</span>
          <Button size="sm" disabled={pageIndex >= pages} onClick={() => setPageIndex(pageIndex + 1)}>Later</Button>
        </div>
      ) : null}

      {hiding ? (
        <HideDialog
          row={hiding}
          onClose={() => setHiding(null)}
          onDone={() => { setHiding(null); push('The rating is hidden.'); load(); }}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function HideDialog({ row, onClose, onDone }: { row: RatingRow; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = reason.trim().length >= 5;

  const save = () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    adminApi.hideListingRating(row.id, reason.trim())
      .then(onDone)
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="Hide this rating" onClose={onClose} width={500}>
      <p style={{ fontSize: 13, lineHeight: 1.55, margin: '0 0 12px' }}>
        It stops counting toward {row.sellerName}&rsquo;s average and no longer shows to the public. You can put it back at any time.
      </p>
      <Field label="Why" hint="At least a few words. This goes on the audit trail and the next person who looks will see it.">
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="The rater never met the seller and says so in the review." />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={!ready || busy} onClick={save}>{busy ? 'Hiding…' : 'Hide it'}</Button>
      </Actions>
    </Modal>
  );
}
