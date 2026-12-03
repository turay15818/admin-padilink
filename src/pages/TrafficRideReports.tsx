/**
 * Ride reports — a passenger or a rider saying something went wrong with a ride. Staff read every one.
 *
 * <p>A report is about a ride, never an accusation staff must act on blindly. The reporter's name is shown to staff only, so a
 * follow-up call is possible; it is never sent to the person reported. Resolving needs a note of what was found or done, and a
 * rider with an open report is flagged on their own page.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, Pill, Textarea, Toasts, fmtDateTime, useToasts } from '../components/ui';
import { ridersAdminApi, type RideReportList, type RideReportRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err } from './trafficParts';
import { tabButton } from './riderParts';

const REASONS: Record<string, string> = { safety: 'Safety', fare: 'Fare', behaviour: 'Behaviour', vehicle: 'Vehicle', other: 'Something else' };

export function TrafficRideReports({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<RideReportList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOpen, setShowOpen] = useState(true);
  const [resolving, setResolving] = useState<RideReportRow | null>(null);
  void identity;

  const load = useCallback(() => { ridersAdminApi.reports().then(v => { setList(v); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load the reports.'))); }, []);
  useEffect(() => { load(); }, [load]);
  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;
  const rows = list.rows.filter(r => (showOpen ? r.status === 1 : r.status !== 1));

  return (
    <>
      <PageHeader title="Ride reports" subtitle="Things that went wrong on a ride, from the passenger or the rider. Read each one. If anyone is in danger, the police come first." />
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 16 }}>
        <Figure label="Open" value={list.open} tone={list.open > 0 ? 'warn' : undefined} note={list.open > 0 ? 'Not yet looked at' : 'Nothing waiting'} />
        <Figure label="Looked at" value={list.rows.length - list.rows.filter(r => r.status === 1).length} />
      </div>
      <div role="tablist" aria-label="Report lists" style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        <button role="tab" aria-selected={showOpen} onClick={() => setShowOpen(true)} style={tabButton(t, showOpen)}>Open{list.open > 0 ? ` · ${list.open}` : ''}</button>
        <button role="tab" aria-selected={!showOpen} onClick={() => setShowOpen(false)} style={tabButton(t, !showOpen)}>Looked at</button>
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState icon="🛡" title={showOpen ? 'All clear' : 'Nothing here'} message={showOpen ? 'No ride report is waiting.' : 'No report has been looked at yet.'} /></Card>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {rows.map(r => (
            <Card key={r.id}>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Pill tone={r.reason === 'safety' ? 'danger' : 'warning'}>{REASONS[r.reason] ?? r.reason}</Pill>
                    <strong style={{ fontSize: 14.5, color: t.text }}>{r.reporter} reported {r.about.toLowerCase()}</strong>
                    {r.riderId && r.riderName ? <Link to={`/traffic/riders/${r.riderId}`} style={{ color: t.brand, fontSize: 13, fontWeight: 700 }}>{r.riderName}</Link> : null}
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: 14, color: t.text, lineHeight: 1.55 }}>{r.text}</p>
                  <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 8 }}>{fmtDateTime(r.at)}</div>
                  {r.status !== 1 ? <div style={{ fontSize: 13, color: t.textMuted, marginTop: 8, lineHeight: 1.5 }}>Looked at by {r.resolvedBy}: {r.resolvedNote}</div> : null}
                </div>
                {r.status === 1 ? <Button tone="primary" size="sm" onClick={() => setResolving(r)}>Mark as looked at</Button> : null}
              </div>
            </Card>
          ))}
        </div>
      )}
      {resolving ? <ResolveDialog row={resolving} onClose={() => setResolving(null)} onDone={l => { setList(l); push('Noted.'); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function ResolveDialog({ row, onClose, onDone }: { row: RideReportRow; onClose: () => void; onDone: (l: RideReportList) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    ridersAdminApi.resolve(row.id, note.trim()).then(l => { onDone(l); onClose(); }).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };
  return (
    <Modal title="Mark as looked at" onClose={onClose} width={500}>
      <Field label="What you found or did" hint="Kept with your name. If the rider needs pausing, do that from their page first."><Textarea value={note} onChange={setNote} rows={4} placeholder="Rang the passenger. The rider agreed to refund the extra fare." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || note.trim().length < 5} onClick={go}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
