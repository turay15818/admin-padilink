/**
 * Privacy and security — what is protected, the limits that protect it, and who has to agree before a limit is loosened.
 *
 * <p>The list of protections is read from the running system, not written here: a line says "in force" only when the thing
 * it describes is true now. Tightening a limit (keep less, ask more phones to agree, switch sharing off) takes one
 * administrator. Loosening one (keep more, ask fewer, switch sharing on) is only a request until a second administrator
 * agrees, and the page shows the queue of those requests with who asked and why. Phone sharing is opt-in on the phone as
 * well: this switch only makes it available.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, useToasts, fmtDateTime } from '../components/ui';
import { trafficApi, APPROVAL_STATUS, type ApprovalRow, type Approvals, type Privacy, type SwitchRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err } from './trafficParts';

const SHARING = 'traffic.sharing';

export function TrafficPrivacy({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [data, setData] = useState<Privacy | null>(null);
  const [approvals, setApprovals] = useState<Approvals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SwitchRow | null>(null);
  const [sharing, setSharing] = useState<'on' | 'off' | null>(null);
  const [deciding, setDeciding] = useState<{ row: ApprovalRow; approve: boolean } | null>(null);
  void identity;

  const load = useCallback(() => {
    Promise.all([trafficApi.privacy(), trafficApi.approvals()])
      .then(([p, a]) => { setData(p); setApprovals(a); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load privacy.')));
  }, []);
  useEffect(load, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data || !approvals) return <Loading />;
  const limits = data.settings.filter(s => s.kind === 'number');
  const sharingWaiting = approvals.waiting.some(a => a.key === SHARING);

  const withdraw = (row: ApprovalRow) => {
    trafficApi.withdrawApproval(row.id)
      .then(a => { setApprovals(a); push('Request withdrawn.'); load(); })
      .catch((caught: unknown) => push(err(caught, 'That did not work.'), 'error'));
  };

  return (
    <>
      <PageHeader title="Privacy and security" subtitle="What this module keeps, what it never keeps, how what it sends is protected, and who must agree before a protection is loosened." />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 16 }}>
        <Figure label="Smallest group shown" value={`${data.minPhones} phones`} note="Nothing from fewer is ever shown" />
        <Figure label="Raw points kept" value={`${data.keepRawHours} h`} note="Then deleted" />
        <Figure label="Road speeds kept" value={`${data.keepSpeedsMonths} months`} note="Roads only, never people" />
        <Figure label="Phone sharing" value={data.sharingOn ? 'On' : 'Off'} note={data.sharingOn ? 'Only phones that opted in' : 'Nothing is collected'} tone={data.sharingOn ? 'warn' : undefined} />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Phone speed sharing</div>
              <Pill tone={data.sharingOn ? 'warning' : 'neutral'}>{data.sharingOn ? 'Available' : 'Off'}</Pill>
              {sharingWaiting ? <Pill tone="info">Waiting for a second administrator</Pill> : null}
            </div>
            <div style={{ fontSize: 13, color: t.textMuted, marginTop: 6, lineHeight: 1.6 }}>
              When this is on, phones whose owners switched sharing on inside the app send their speed while the Traffic screen is open and the phone is moving.
              A road shows a live speed only when at least {data.minPhones} different phones agree. Nobody&apos;s position is stored: it is matched to a road and dropped.
              Switching it off deletes every raw reading at once.
            </div>
            {data.sharingOn ? (
              <div style={{ fontSize: 12.5, color: t.textSubtle, marginTop: 8 }}>
                Now: {data.pingsHeld} raw {data.pingsHeld === 1 ? 'reading' : 'readings'} held
                {data.oldestPingHours !== null ? `, oldest ${data.oldestPingHours} h` : ''} · {data.phonesNow} {data.phonesNow === 1 ? 'phone' : 'phones'} in the last 10 minutes · {data.roadsLive} {data.roadsLive === 1 ? 'road' : 'roads'} showing a live speed.
              </div>
            ) : null}
          </div>
          {data.sharingOn
            ? <Button tone="danger" onClick={() => setSharing('off')}>Switch off</Button>
            : <Button tone="primary" disabled={sharingWaiting} onClick={() => setSharing('on')}>{sharingWaiting ? 'Request waiting' : 'Ask to switch on'}</Button>}
        </div>
      </Card>

      {approvals.waiting.length > 0 ? (
        <Card pad={0} style={{ marginBottom: 16, borderColor: t.warning }}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Waiting for a second administrator</div>
            <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>These loosen a protection, so nobody can do them alone. A request nobody decides lapses after 72 hours.</div>
          </div>
          {approvals.waiting.map(a => (
            <div key={a.id} style={{ padding: '14px 20px', borderBottom: `1px solid ${t.border}` }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{a.label}: {a.fromText} → {a.toText}</div>
                  <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3, lineHeight: 1.55 }}>
                    Asked by {a.mine ? 'you' : a.requestedBy} on {fmtDateTime(a.requestedAt)}. Lapses {fmtDateTime(a.expiresAt)}.
                  </div>
                  <div style={{ fontSize: 13, color: t.text, marginTop: 6, lineHeight: 1.55 }}>Why: {a.reason}</div>
                  {a.reviewNote ? <div style={{ fontSize: 13, color: t.text, marginTop: 4, lineHeight: 1.55 }}>Privacy review: {a.reviewNote}</div> : null}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {a.canDecide ? (
                    <>
                      <Button tone="subtle" onClick={() => setDeciding({ row: a, approve: false })}>Decline</Button>
                      <Button tone="primary" onClick={() => setDeciding({ row: a, approve: true })}>Approve</Button>
                    </>
                  ) : null}
                  {a.mine ? <Button tone="subtle" onClick={() => withdraw(a)}>Withdraw</Button> : null}
                </div>
              </div>
              {a.mine ? <div style={{ fontSize: 12, color: t.textSubtle, marginTop: 6 }}>You asked for this, so somebody else has to decide it.</div> : null}
            </div>
          ))}
        </Card>
      ) : null}

      <Card pad={0} style={{ marginBottom: 16 }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Protections in force</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>Checked when this page opened. A line is marked as a problem when the system finds it untrue.</div>
        </div>
        {data.protections.map(p => (
          <div key={p.label} style={{ display: 'flex', gap: 14, padding: '13px 20px', borderBottom: `1px solid ${t.border}`, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 76 }}><Pill tone={p.ok ? 'success' : 'danger'}>{p.ok ? 'In force' : 'Not in force'}</Pill></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{p.label}</div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.55 }}>{p.detail}</div>
            </div>
          </div>
        ))}
      </Card>

      <Card pad={0} style={{ marginBottom: 16 }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Limits</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>
            Making a limit stricter applies at once. Making it looser is a request that a second administrator has to approve. Both are written to the audit log with the reason.
          </div>
        </div>
        {limits.map(s => (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{s.label}</div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.5 }}>{s.description}</div>
            </div>
            <strong style={{ fontSize: 16, color: t.text, minWidth: 28, textAlign: 'right' }}>{s.number}</strong>
            <Button size="sm" disabled={approvals.waiting.some(a => a.key === s.key)} onClick={() => setEditing(s)}>Change</Button>
          </div>
        ))}
      </Card>

      {approvals.recent.length > 0 ? (
        <Card pad={0}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Recent decisions</div>
          </div>
          {approvals.recent.map(a => (
            <div key={a.id} style={{ display: 'flex', gap: 12, padding: '12px 20px', borderBottom: `1px solid ${t.border}`, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 84 }}><Pill tone={a.status === 2 ? 'success' : a.status === 3 ? 'danger' : 'neutral'}>{APPROVAL_STATUS[a.status] ?? 'Closed'}</Pill></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: t.text }}>{a.label}: {a.fromText} → {a.toText}</div>
                <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.5 }}>
                  Asked by {a.requestedBy}{a.decidedBy ? `, decided by ${a.decidedBy}` : ''}{a.decidedAt ? ` on ${fmtDateTime(a.decidedAt)}` : ''}.
                  {a.decisionNote ? ` ${a.decisionNote}` : ''}
                </div>
              </div>
            </div>
          ))}
        </Card>
      ) : null}

      {editing ? <LimitDialog row={editing} onClose={() => setEditing(null)} onDone={m => { push(m); load(); }} /> : null}
      {sharing ? <SharingDialog turnOn={sharing === 'on'} onClose={() => setSharing(null)} onDone={m => { push(m); load(); }} /> : null}
      {deciding ? <DecideDialog row={deciding.row} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={m => { push(m); load(); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function LimitDialog({ row, onClose, onDone }: { row: SwitchRow; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [value, setValue] = useState(String(row.number ?? ''));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setBusy(true); setError(null);
    trafficApi.changePrivacy(row.key, value.trim(), reason.trim(), null)
      .then(o => { onDone(o.message); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={row.label} onClose={onClose} width={480}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>{row.description}</div>
      <Field label="New value" hint="A stricter value applies at once. A looser one is sent to a second administrator."><Input value={value} onChange={setValue} autoFocus type="number" /></Field>
      <Field label="Why" hint="Kept with the change in the audit log."><Input value={reason} onChange={setReason} placeholder="Say it in a sentence." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || value.trim() === '' || reason.trim().length < 3} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}

function SharingDialog({ turnOn, onClose, onDone }: { turnOn: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [review, setReview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    trafficApi.changePrivacy(SHARING, turnOn ? 'true' : 'false', reason.trim(), turnOn ? review.trim() : null)
      .then(o => { onDone(o.message); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };
  const ready = reason.trim().length >= 3 && (!turnOn || review.trim().length >= 20);
  return (
    <Modal title={turnOn ? 'Ask to switch phone sharing on' : 'Switch phone sharing off'} onClose={onClose} width={520}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        {turnOn
          ? 'Phones would start sending their speed, but only the ones whose owners switched sharing on inside the app, and only while the Traffic screen is open. This is a request: a second administrator has to read the privacy review below and agree before anything is collected.'
          : 'Phones stop sending at once and every raw reading held is deleted. The combined hourly road figures stay: they describe roads, not people.'}
      </div>
      <Field label="Why"><Input value={reason} onChange={setReason} autoFocus placeholder="Say it in a sentence." /></Field>
      {turnOn ? (
        <Field label="Privacy review" hint="Who reviewed this, when, and where the note is kept. At least 20 characters. The second administrator sees it.">
          <Textarea value={review} onChange={setReview} rows={3} placeholder="Reviewed by the data officer on … ; the note is in …" />
        </Field>
      ) : null}
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={turnOn ? 'primary' : 'danger'} disabled={busy || !ready} onClick={go}>{busy ? 'Saving…' : turnOn ? 'Send for approval' : 'Switch off'}</Button>
      </Actions>
    </Modal>
  );
}

function DecideDialog({ row, approve, onClose, onDone }: { row: ApprovalRow; approve: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [note, setNote] = useState('');
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsReview = approve && row.reviewNote !== null;
  const go = () => {
    setBusy(true); setError(null);
    trafficApi.decideApproval(row.id, approve, note.trim() || null, seen)
      .then(() => { onDone(approve ? 'Approved. The change is in effect.' : 'Declined.'); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not work.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={approve ? 'Approve this change' : 'Decline this change'} onClose={onClose} width={520}>
      <div style={{ fontSize: 13.5, color: t.text, lineHeight: 1.6, marginBottom: 10 }}>
        <strong>{row.label}</strong>: {row.fromText} → {row.toText}
      </div>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 6 }}>Asked by {row.requestedBy}. Why: {row.reason}</div>
      {row.reviewNote ? <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>Privacy review: {row.reviewNote}</div> : null}
      {needsReview ? (
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: t.text, lineHeight: 1.5, marginBottom: 12, cursor: 'pointer' }}>
          <input type="checkbox" checked={seen} onChange={e => setSeen(e.target.checked)} style={{ marginTop: 3 }} />
          <span>I have read the privacy review and I am satisfied it covers this change.</span>
        </label>
      ) : null}
      <Field label={approve ? 'Note (optional)' : 'Why not'} hint={approve ? undefined : 'The person who asked will see this.'}>
        <Input value={note} onChange={setNote} placeholder={approve ? '' : 'Say it in a sentence.'} />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={approve ? 'primary' : 'danger'} disabled={busy || (needsReview && !seen) || (!approve && note.trim().length < 3)} onClick={go}>
          {busy ? 'Saving…' : approve ? 'Approve' : 'Decline'}
        </Button>
      </Actions>
    </Modal>
  );
}
