/**
 * One rider's application: the papers on the left, the decision on the right.
 *
 * <p>A photo is not loaded until somebody asks for it, because opening one is written to the audit chain with the opener's
 * name. Declining and pausing need a reason of a few real words, and the rider reads that reason exactly as it is typed, so
 * the box says so. Nothing here can delete a rider or their history.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, ErrorNote, Field, Loading, Modal, Pill, Textarea, Toasts, fmtDateTime, useToasts } from '../components/ui';
import { RIDER_SOURCES, ridersAdminApi, type RiderDetail, type RiderPaper, type RiderPaperFile } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { err } from './trafficParts';
import { Initials, Plate, StatusPill } from './riderParts';

type Decision = 'decline' | 'suspend' | 'reinstate';
const COPY: Record<Decision, { title: string; hint: string; verb: string; tone: 'danger' | 'primary'; done: string }> = {
  decline: { title: 'Decline with a reason', hint: 'The rider reads this word for word. Say what to fix, not that they failed.', verb: 'Decline with this reason', tone: 'danger', done: 'Declined. The rider has been told why.' },
  suspend: { title: 'Pause this rider', hint: 'They go offline at once and get no requests. They read this reason, so be plain and fair.', verb: 'Pause this rider', tone: 'danger', done: 'Paused. They will get no requests.' },
  reinstate: { title: 'Reinstate this rider', hint: 'Say what changed. It is kept with your name.', verb: 'Reinstate', tone: 'primary', done: 'Reinstated.' },
};

export function TrafficRiderReview({ identity }: { identity: AdminIdentity }) {
  const { id = '' } = useParams();
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [detail, setDetail] = useState<RiderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<Record<number, { file: RiderPaperFile; at: string } | 'loading' | string>>({});
  void identity;

  const load = useCallback(() => {
    ridersAdminApi.get(id).then(d => { setDetail(d); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load this rider.')));
  }, [id]);
  useEffect(() => { setDetail(null); setPhotos({}); load(); }, [load]);

  if (error && !detail) return <><BackLink /><ErrorNote message={error} /></>;
  if (!detail) return <Loading />;
  const r = detail.row;

  const open = (p: RiderPaper) => {
    setPhotos(x => ({ ...x, [p.kind]: 'loading' }));
    ridersAdminApi.paper(r.id, p.kind)
      .then(file => setPhotos(x => ({ ...x, [p.kind]: { file, at: new Date().toISOString() } })))
      .catch((caught: unknown) => setPhotos(x => ({ ...x, [p.kind]: err(caught, 'The photo could not be opened.') })));
  };
  const approve = () => {
    setBusy(true);
    ridersAdminApi.approve(r.id).then(d => { setDetail(d); push('Approved. The rider has been told.'); }).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };
  const allOk = detail.checks.every(c => c.ok);

  return (
    <>
      <BackLink />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
        <Initials name={r.fullName} size={52} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: t.text }}>{r.fullName}</h1>
          <div style={{ fontSize: 13, color: t.textMuted, marginTop: 3 }}>
            Applied {fmtDateTime(r.submittedAt)}{r.isSample ? ' · sample' : ''}{r.online ? ' · online now' : ''}
          </div>
        </div>
        <StatusPill status={r.status} name={r.statusName} />
      </div>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 320px)', alignItems: 'start' }} className="vac-review-grid">
        <style>{'@media (max-width: 980px) { .vac-review-grid { grid-template-columns: minmax(0, 1fr) !important; } }'}</style>
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <Card>
            <Eyebrow>Photos and papers</Eyebrow>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginTop: 10 }}>
              {detail.papers.map(p => <PaperTile key={p.kind} paper={p} state={photos[p.kind]} onOpen={() => open(p)} />)}
            </div>
            <p style={{ fontSize: 12.5, color: t.textMuted, margin: '12px 0 0', lineHeight: 1.55 }}>
              A photo is opened only when you press the button, and each opening is written to the audit log with your name. Photos are never shown to anyone outside staff.
            </p>
          </Card>

          <Card>
            <div style={{ display: 'grid', gap: '14px 24px', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
              <Fact label="Phone"><span style={{ fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums' }}>{r.phone}</span></Fact>
              <Fact label="Plate"><Plate>{r.plate}</Plate></Fact>
              <Fact label="Vehicle">{r.vehicleName}, {detail.vehicleNote}</Fact>
              <Fact label="Stand">{r.standName ?? detail.standText ?? '—'}{!r.standName && detail.standText ? <span style={{ color: t.textMuted }}> (their words)</span> : null}</Fact>
              <Fact label="Came from">
                {RIDER_SOURCES[r.source] ?? '—'}{r.agentName ? ` · ${r.agentName}` : ''}
                {detail.vouchedAt ? <div style={{ fontSize: 12, color: t.textMuted }}>Vouched {fmtDateTime(detail.vouchedAt)}</div> : null}
              </Fact>
              <Fact label="Rides done">{detail.ridesDone}{detail.openReports > 0 ? <span style={{ marginLeft: 8 }}><Pill tone="warning">{detail.openReports} open {detail.openReports === 1 ? 'report' : 'reports'}</Pill></span> : null}</Fact>
            </div>
          </Card>

          <Card>
            <Eyebrow>Checks</Eyebrow>
            <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 8 }}>
              {detail.checks.map(c => (
                <li key={c.label} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, color: t.text }}>
                  <span aria-hidden style={{ color: c.ok ? t.success : t.warning, fontWeight: 800, width: 16 }}>{c.ok ? '✓' : '!'}</span>
                  <span>{c.label}{c.ok ? '' : <span style={{ color: t.warning }}> — {c.detail ?? 'look at this'}</span>}</span>
                </li>
              ))}
            </ul>
          </Card>

          {detail.decidedAt ? (
            <Card>
              <Eyebrow>Last decision</Eyebrow>
              <div style={{ fontSize: 13.5, color: t.text, marginTop: 8, lineHeight: 1.55 }}>
                {r.statusName} by {detail.decidedBy ?? 'staff'} on {fmtDateTime(detail.decidedAt)}.
                {detail.reason ? <blockquote style={{ margin: '10px 0 0', padding: '10px 14px', borderLeft: `3px solid ${t.borderStrong}`, color: t.textMuted }}>{detail.reason}</blockquote> : null}
              </div>
            </Card>
          ) : null}
        </div>

        <aside aria-label="Decide">
          <Card>
            <div style={{ fontWeight: 800, fontSize: 15, color: t.text, marginBottom: 12 }}>Decide</div>
            {r.status === 1 || r.status === 3 ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {r.status === 1 ? (
                  <>
                    <Button tone="primary" disabled={busy} onClick={approve} style={{ width: '100%', padding: '12px 16px' }}>{busy ? 'Saving…' : 'Approve this rider'}</Button>
                    {!allOk ? <p style={{ fontSize: 12.5, color: t.warning, margin: 0, lineHeight: 1.5 }}>A check above needs a look first. You can still approve, and it is logged.</p> : null}
                    <Button tone="danger" onClick={() => setDeciding('decline')} style={{ width: '100%', padding: '12px 16px' }}>Decline, with a reason</Button>
                  </>
                ) : <p style={{ fontSize: 13, color: t.textMuted, margin: 0, lineHeight: 1.55 }}>Declined. The rider can correct it and send it again, and it will come back to the waiting list.</p>}
              </div>
            ) : null}
            {r.status === 2 ? <Button tone="danger" onClick={() => setDeciding('suspend')} style={{ width: '100%', padding: '12px 16px' }}>Pause this rider</Button> : null}
            {r.status === 4 ? <Button tone="primary" onClick={() => setDeciding('reinstate')} style={{ width: '100%', padding: '12px 16px' }}>Reinstate</Button> : null}
            <p style={{ fontSize: 12.5, color: t.textMuted, margin: '14px 0 0', lineHeight: 1.55 }}>
              Every decision is written to the audit log with your name and the time. A paused rider goes offline at once and can be reinstated.
            </p>
          </Card>
        </aside>
      </div>

      {deciding ? <DecisionDialog kind={deciding} name={r.fullName} onClose={() => setDeciding(null)} onDone={d => { setDetail(d); push(COPY[deciding].done); }} id={r.id} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function BackLink() {
  const { t } = useTheme();
  return <div style={{ marginBottom: 12 }}><Link to="/traffic/riders" style={{ color: t.brand, fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>← All riders</Link></div>;
}

function Eyebrow({ children }: { children: string }) {
  const { t } = useTheme();
  return <div style={{ fontSize: 11.5, fontWeight: 800, color: t.textSubtle, letterSpacing: 0.5, textTransform: 'uppercase' }}>{children}</div>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  const { t } = useTheme();
  return <div><Eyebrow>{label}</Eyebrow><div style={{ fontSize: 14.5, fontWeight: 600, color: t.text, marginTop: 4, lineHeight: 1.45 }}>{children}</div></div>;
}

function PaperTile({ paper, state, onOpen }: { paper: RiderPaper; state: { file: RiderPaperFile; at: string } | 'loading' | string | undefined; onOpen: () => void }) {
  const { t } = useTheme();
  const shown = state && typeof state === 'object' ? state : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{
        minHeight: 170, borderRadius: 12, border: `1px solid ${t.border}`, background: t.surfaceMuted, overflow: 'hidden',
        display: 'grid', placeItems: 'center', textAlign: 'center', padding: shown ? 0 : 12,
      }}>
        {shown ? (
          <img alt={`${paper.name}, as the rider sent it`} src={`data:${shown.file.contentType};base64,${shown.file.dataBase64}`} style={{ width: '100%', height: 'auto', display: 'block' }} />
        ) : !paper.sent ? (
          <span style={{ fontSize: 13, color: t.warning, fontWeight: 700 }}>Not sent</span>
        ) : (
          <span style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.5 }}>{paper.name}<br />{Math.max(1, Math.round(paper.bytes / 1024))} KB</span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13.5, color: t.text, flex: 1 }}>{paper.name}</strong>
        {paper.sent && !shown ? <Button size="sm" disabled={state === 'loading'} onClick={onOpen}>{state === 'loading' ? 'Opening…' : 'Open photo'}</Button> : null}
      </div>
      {typeof state === 'string' && state !== 'loading' ? <div role="alert" style={{ fontSize: 12.5, color: t.danger }}>{state}</div> : null}
      {shown ? <div style={{ fontSize: 12, color: t.textMuted }}>Opened by you at {new Date(shown.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Written to the audit log.</div> : null}
    </div>
  );
}

function DecisionDialog({ kind, name, id, onClose, onDone }: { kind: Decision; name: string; id: string; onClose: () => void; onDone: (d: RiderDetail) => void }) {
  const copy = COPY[kind];
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    const call = kind === 'decline' ? ridersAdminApi.decline : kind === 'suspend' ? ridersAdminApi.suspend : ridersAdminApi.reinstate;
    call(id, reason.trim()).then(d => { onDone(d); onClose(); }).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };
  return (
    <Modal title={`${copy.title}: ${name}`} onClose={onClose} width={520}>
      <Field label={kind === 'reinstate' ? 'Why' : 'What the rider will read'} hint={copy.hint}>
        <Textarea value={reason} onChange={setReason} rows={5} placeholder={kind === 'decline' ? 'The photo of your riding licence is cut off at the edge. Please take it again with the whole card in view.' : 'Say it in a sentence or two.'} />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={copy.tone} disabled={busy || reason.trim().length < 5} onClick={go}>{busy ? 'Saving…' : copy.verb}</Button>
      </Actions>
    </Modal>
  );
}
