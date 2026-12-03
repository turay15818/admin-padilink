/**
 * Road reports — what people said about the road, waiting for a person on staff to agree or not.
 *
 * <p>A report never reaches the map on its own word: it waits here until somebody approves it (unless auto-approve has been
 * set, which it has not by default). Beside each one the page says whether the usual picture already has that road slow at
 * this hour, because a "heavy traffic" report on a road that is normally clear is the one to look at twice. The reporter is
 * never shown; the queue holds only the road, the kind, how many phones said the same and how long it has waited.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Toasts, useToasts } from '../components/ui';
import { REPORT_KINDS, REPORT_SEVERITY, trafficApi, type ReportQueue, type ReportRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err } from './trafficParts';

const TABS: { status: number; label: string; empty: string }[] = [
  { status: 1, label: 'Waiting', empty: 'Nothing is waiting. New reports appear here as people send them.' },
  { status: 2, label: 'On the map', empty: 'No approved report is on the map right now.' },
  { status: 3, label: 'Rejected', empty: 'No report has been rejected.' },
  { status: 4, label: 'Faded', empty: 'No report has faded yet. A report fades from the map after the time set on the overview.' },
];

const minutesWords = (m: number) => (m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`);

export function TrafficReports({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [status, setStatus] = useState(1);
  const [queue, setQueue] = useState<ReportQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ row: ReportRow; approve: boolean } | null>(null);
  void identity;

  const load = useCallback(() => {
    trafficApi.reports(status)
      .then(q => { setQueue(q); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the reports.')));
  }, [status]);
  useEffect(() => { setQueue(null); load(); }, [load]);
  // A queue somebody is watching should not go stale: fresh every half minute while it is the waiting tab.
  useEffect(() => {
    if (status !== 1) return undefined;
    const handle = window.setInterval(load, 30000);
    return () => window.clearInterval(handle);
  }, [status, load]);

  if (error && !queue) return <ErrorNote message={error} />;
  if (!queue) return <Loading />;
  const tab = TABS.find(x => x.status === status) ?? TABS[0];

  return (
    <>
      <PageHeader
        title="Road reports"
        subtitle="What people said about the road. Approve a report and it joins the map for the time set on the overview, then fades by itself. Reject one that is wrong, a joke, or from a place that makes no sense."
      />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 16 }}>
        <Figure label="Waiting" value={queue.waiting} tone={queue.waiting > 0 ? 'warn' : undefined} note="Not on the map until approved" />
        <Figure label="On the map" value={queue.live} note="Approved and not yet faded" />
        <Figure label="Rejected today" value={queue.rejectedToday} />
      </div>

      <div role="tablist" aria-label="Report lists" style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {TABS.map(x => {
          const active = x.status === status;
          return (
            <button
              key={x.status} role="tab" aria-selected={active} onClick={() => setStatus(x.status)}
              style={{
                padding: '8px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                border: `1px solid ${active ? t.brand : t.borderStrong}`, background: active ? t.brandSoft : t.surface, color: active ? t.brand : t.text,
              }}
            >
              {x.label}{x.status === 1 && queue.waiting > 0 ? ` · ${queue.waiting}` : ''}
            </button>
          );
        })}
      </div>

      {queue.rows.length === 0 ? (
        <Card><EmptyState icon="🛣" title={tab.label === 'Waiting' ? 'All clear' : 'Nothing here'} message={tab.empty} /></Card>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {queue.rows.map(r => (
            <Card key={r.id} pad={0}>
              <div style={{ display: 'flex', gap: 16, padding: '14px 18px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15, color: t.text }}>{REPORT_KINDS[r.kind] ?? 'Report'}</strong>
                    <Pill tone={r.severity >= 3 ? 'danger' : r.severity === 2 ? 'warning' : 'neutral'}>{REPORT_SEVERITY[r.severity] ?? '—'}</Pill>
                    {r.phones > 1 ? <Pill tone="info">{r.phones} phones agree</Pill> : <Pill>1 phone</Pill>}
                  </div>
                  <div style={{ fontSize: 13.5, color: t.text, marginTop: 6 }}>{r.where}</div>
                  {r.note ? <div style={{ fontSize: 13, color: t.textMuted, marginTop: 4, lineHeight: 1.5 }}>“{r.note}”</div> : null}
                  <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 8, lineHeight: 1.5 }}>
                    {r.nowKph === null
                      ? 'Not placed on a known road, so there is no usual speed to compare with.'
                      : r.agreesWithData
                        ? `Agrees with the usual picture: this road is normally slow now (about ${r.nowKph.toFixed(0)} km/h).`
                        : `Does not match the usual picture: this road normally runs about ${r.nowKph.toFixed(0)} km/h now. Look twice.`}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: 12.5, color: t.textMuted, minWidth: 90 }}>
                  {status === 1 ? <>Waiting<br /><strong style={{ color: r.waitingMinutes > 20 ? t.warning : t.text }}>{minutesWords(r.waitingMinutes)}</strong></> : <>Sent {minutesWords(r.waitingMinutes)} ago</>}
                </div>
                {status === 1 || status === 2 ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {status === 1 ? <Button tone="primary" size="sm" onClick={() => setDeciding({ row: r, approve: true })}>Approve</Button> : null}
                    <Button size="sm" tone="danger" onClick={() => setDeciding({ row: r, approve: false })}>Reject</Button>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      {deciding ? (
        <DecideDialog
          row={deciding.row} approve={deciding.approve} onClose={() => setDeciding(null)}
          onDone={q => { setQueue(q); push(deciding.approve ? 'Approved. It is on the map now.' : 'Rejected.'); }}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function DecideDialog({ row, approve, onClose, onDone }: { row: ReportRow; approve: boolean; onClose: () => void; onDone: (q: ReportQueue) => void }) {
  const { t } = useTheme();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    trafficApi.decide(row.id, approve, note.trim() || null)
      .then(q => { onDone(q); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={approve ? 'Approve this report' : 'Reject this report'} onClose={onClose} width={480}>
      <div style={{ fontSize: 13.5, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        <strong style={{ color: t.text }}>{REPORT_KINDS[row.kind]}</strong> on {row.where}.{' '}
        {approve ? 'It joins the map and the journey times until it fades.' : 'It never reaches the map, and the people who sent it are not told why.'}
      </div>
      <Field label="Note for the log" hint="Optional. Staff see it in the audit log; people never do.">
        <Input value={note} onChange={setNote} placeholder={approve ? 'e.g. matches the police post' : 'e.g. nothing on this road at that hour'} />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={approve ? 'primary' : 'danger'} disabled={busy} onClick={go}>{busy ? 'Saving…' : approve ? 'Approve' : 'Reject'}</Button>
      </Actions>
    </Modal>
  );
}
