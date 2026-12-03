/**
 * The sealing key — what every request from the web, the phone and this console is wrapped in.
 *
 * <p>The platform keeps one current key and, for a while after a change, the one before it, so an app that has not fetched
 * the new key yet is not locked out. Changing the key is routine (it happens by itself every month); retiring the old one
 * at once is the answer to a suspected leak and locks out anything that has not caught up, which is why it asks for its own
 * reason and says so. The private half of a retired key is deleted. No key material is shown on this page: only a short
 * fingerprint, so staff can tell two keys apart.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Loading, Modal, PageHeader, Pill, Row, Table, Textarea, Toasts, useToasts, fmtDate, fmtDateTime } from '../components/ui';
import { sealingApi, SEALING_STATUS, type Audit, type SealingKeyRow, type SealingStatus } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err, whenWords } from './trafficParts';

export function SealingKeys({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [data, setData] = useState<SealingStatus | null>(null);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rotating, setRotating] = useState<'routine' | 'leak' | null>(null);
  const [retiring, setRetiring] = useState<SealingKeyRow | null>(null);
  void identity;

  const load = useCallback(() => {
    Promise.all([sealingApi.status(), sealingApi.audit(null, 0)])
      .then(([s, a]) => { setData(s); setAudit(a); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the sealing key.')));
  }, []);
  useEffect(load, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="Sealing key" subtitle="The key every app uses to seal what it sends. It changes by itself on a schedule; you can change it now, or retire an old one early." />

      {data.degraded && data.problem ? (
        <div style={{ marginBottom: 16 }}><ErrorNote message={data.problem} /></div>
      ) : null}

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 16 }}>
        <Figure label="Current key" value={<span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 20 }}>{data.currentKeyId || '—'}</span>} note={`Version ${data.currentVersion}`} />
        <Figure label="Age" value={`${data.ageDays} ${data.ageDays === 1 ? 'day' : 'days'}`} />
        <Figure label="Next change" value={data.auto && data.nextChange && data.canGenerate ? fmtDate(data.nextChange) : 'Not scheduled'}
          note={data.auto ? (data.canGenerate ? `Every ${data.rotateDays} days` : 'Cannot run yet') : 'Automatic change is off'} tone={data.auto && !data.canGenerate ? 'warn' : undefined} />
        <Figure label="Old key kept" value={`${data.overlapDays} days`} note="So apps can catch up" />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Change the key</div>
            <div style={{ fontSize: 13, color: t.textMuted, marginTop: 6, lineHeight: 1.6 }}>
              A new key is made and handed out at once. The one before it keeps working for {data.overlapDays} days, and apps fetch the new one on their own.
              {!data.canGenerate && data.blocker ? ` ${data.blocker}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button tone="primary" disabled={!data.canGenerate} onClick={() => setRotating('routine')}>Change now</Button>
            <Button tone="danger" disabled={!data.canGenerate} onClick={() => setRotating('leak')}>I think it leaked</Button>
          </div>
        </div>
      </Card>

      <Card pad={0} style={{ marginBottom: 16 }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Keys</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>Newest first. A retired key opens nothing and its private half is deleted.</div>
        </div>
        <Table head={['Version', 'Key', 'Made', 'Status', 'Changed by', '']}>
          {data.keys.map(k => (
            <Row key={k.version}>
              <Cell mono>{k.version}</Cell>
              <Cell mono>{k.keyId}<div style={{ fontSize: 11.5, color: t.textMuted, fontFamily: 'inherit' }}>{k.source}</div></Cell>
              <Cell>{fmtDateTime(k.activatedAt)}</Cell>
              <Cell>
                <Pill tone={k.status === 1 ? 'success' : k.status === 2 ? 'warning' : 'neutral'}>{SEALING_STATUS[k.status] ?? 'Unknown'}</Pill>
                {k.status === 2 && k.retireAt ? <div style={{ fontSize: 11.5, color: t.textMuted, marginTop: 3 }}>Stops {fmtDate(k.retireAt)}</div> : null}
                {k.status === 3 && k.retiredAt ? <div style={{ fontSize: 11.5, color: t.textMuted, marginTop: 3 }}>Stopped {fmtDate(k.retiredAt)}</div> : null}
              </Cell>
              <Cell style={{ maxWidth: 260 }}>{k.changedBy ?? 'Set up by hand'}{k.reason ? <div style={{ fontSize: 12, color: t.textMuted }}>{k.reason}</div> : null}</Cell>
              <Cell>{k.status === 2 ? <Button size="sm" tone="danger" onClick={() => setRetiring(k)}>Retire now</Button> : null}</Cell>
            </Row>
          ))}
        </Table>
      </Card>

      <Card pad={0} style={{ marginBottom: 16 }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Protections</div>
        </div>
        {data.notes.map(p => (
          <div key={p.label} style={{ display: 'flex', gap: 14, padding: '13px 20px', borderBottom: `1px solid ${t.border}`, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 76 }}><Pill tone={p.ok ? 'success' : 'danger'}>{p.ok ? 'In force' : 'Not in force'}</Pill></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{p.label}</div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.55 }}>{p.detail}</div>
            </div>
          </div>
        ))}
      </Card>

      {audit ? (
        <Card pad={0}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Record of changes</div>
            <Pill tone={audit.intact ? 'success' : 'danger'}>{audit.intact ? 'Chain intact' : 'Chain broken'}</Pill>
          </div>
          {audit.entries.length === 0 ? (
            <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted }}>The key has not been changed from here yet.</div>
          ) : (
            <Table head={['When', 'Who', 'What', 'Detail']}>
              {audit.entries.map((e, i) => (
                <Row key={`${e.fingerprint}-${i}`}>
                  <Cell style={{ whiteSpace: 'nowrap' }}>{whenWords(e.at)}</Cell>
                  <Cell>{e.who}</Cell>
                  <Cell><strong>{e.action}</strong></Cell>
                  <Cell style={{ color: t.textMuted, maxWidth: 380 }}>{e.detail ?? '—'}</Cell>
                </Row>
              ))}
            </Table>
          )}
        </Card>
      ) : null}

      {rotating ? (
        <RotateDialog leak={rotating === 'leak'} overlapDays={data.overlapDays} onClose={() => setRotating(null)}
          onDone={m => { push(m); load(); }} />
      ) : null}
      {retiring ? <RetireDialog row={retiring} onClose={() => setRetiring(null)} onDone={m => { push(m); load(); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function RotateDialog({ leak, overlapDays, onClose, onDone }: { leak: boolean; overlapDays: number; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    sealingApi.rotate(reason.trim(), leak)
      .then(o => { onDone(o.message); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'The key was not changed.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={leak ? 'Replace the key and stop the old one now' : 'Change the sealing key'} onClose={onClose} width={520}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        {leak
          ? 'The previous key stops working immediately and its private half is deleted. Any app open right now fetches the new key on its next request and sends the same thing again, so most people notice nothing; one that cannot do that will have to be reopened.'
          : `The new key is used from now on. The previous one keeps working for ${overlapDays} days, so nothing breaks for apps that have not fetched the new one.`}
      </div>
      <label style={{ display: 'block', marginBottom: 12 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: t.text, marginBottom: 5 }}>Why</div>
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="Say it in a sentence." />
      </label>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={leak ? 'danger' : 'primary'} disabled={busy || reason.trim().length < 3} onClick={go}>{busy ? 'Changing…' : leak ? 'Replace and stop the old one' : 'Change the key'}</Button>
      </Actions>
    </Modal>
  );
}

function RetireDialog({ row, onClose, onDone }: { row: SealingKeyRow; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    sealingApi.retire(row.version, reason.trim())
      .then(o => { onDone(o.message); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'The key was not retired.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={`Retire key ${row.keyId} now`} onClose={onClose} width={500}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        It stops opening anything now instead of on {fmtDate(row.retireAt)}, and its private half is deleted. An app still holding it will fetch the current key and try once more.
      </div>
      <label style={{ display: 'block', marginBottom: 12 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: t.text, marginBottom: 5 }}>Why</div>
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="Say it in a sentence." />
      </label>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="danger" disabled={busy || reason.trim().length < 3} onClick={go}>{busy ? 'Retiring…' : 'Retire it'}</Button>
      </Actions>
    </Modal>
  );
}
