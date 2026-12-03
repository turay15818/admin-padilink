/**
 * Guard — who read what, who has the keys, and what needs a second pair of hands.
 *
 * The ledger is a hash chain: every time somebody opens an incident or a photograph, exports, signs
 * somebody out or changes the policy, a row is added that carries the hash of the row before it.
 * "Verify" re-reads the whole chain and says whether it still agrees with itself; if anybody has
 * changed or removed a row, it names the row. Headquarters supervisors and the national desk see
 * this; nobody else does, because a view of who read what is itself sensitive.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { commandApi, errorWords } from '../api';
import type { AccessReview, ApprovalRow, ApprovalsView, GuardPolicyData, GuardPolicyView, LedgerChain, LedgerView, ResilienceView } from '../packs';
import { T } from '../theme';
import { Actions, Btn, Check, Empty, ErrorLine, Field, Input, Loading, Modal, Panel, Pill, Segmented, Select, Table, Td, Textarea, Th, Tile, Toasts, fmtDateTime, useToasts, type PillTone } from '../ui';
import { useCommand } from '../useCommand';
import { ReasonModal } from './Fleet';

type Tab = 'ledger' | 'access' | 'approvals' | 'policy' | 'text';
const TABS: [Tab, string][] = [['ledger', 'Ledger'], ['access', 'Access'], ['approvals', 'Second key'], ['policy', 'Policy'], ['text', 'Text fallback']];
const SEV: Record<number, { label: string; tone: PillTone }> = { 1: { label: 'Routine', tone: 'neutral' }, 2: { label: 'Notable', tone: 'warn' }, 3: { label: 'Sensitive', tone: 'bad' } };

export function GuardPage() {
  const { access, institutionId, tick } = useCommand();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(t => t[0] === params.get('tab'))?.[0] ?? 'ledger') as Tab;
  const { toasts, push } = useToasts();
  const [duress, setDuress] = useState(false);

  if (access.national && !institutionId) return <Panel><Empty>The guard is kept one institution at a time — pick one at the top of the rail.</Empty></Panel>;

  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 1180 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Guard</div>
        <span style={{ fontSize: 12, color: T.muted }}>Who read what, who holds the keys</span>
        <span style={{ flex: 1 }} />
        <Segmented value={tab} options={TABS} onChange={t => setParams({ tab: t }, { replace: true })} />
        <Btn size="xs" tone="danger" title="Tell the supervisors you are in danger" onClick={() => setDuress(true)}>Duress</Btn>
      </div>
      {tab === 'ledger' ? <LedgerTab institutionId={institutionId} tick={tick} /> : null}
      {tab === 'access' ? <AccessTab institutionId={institutionId} push={push} /> : null}
      {tab === 'approvals' ? <ApprovalsTab institutionId={institutionId} tick={tick} push={push} /> : null}
      {tab === 'policy' ? <PolicyTab institutionId={institutionId} push={push} /> : null}
      {tab === 'text' ? <TextTab institutionId={institutionId} /> : null}
      {duress ? <DuressModal onClose={() => setDuress(false)} push={push} /> : null}
      <Toasts toasts={toasts} />
    </div>
  );
}

type Push = (message: string, tone?: 'ok' | 'error') => void;

function DuressModal({ onClose, push }: { onClose: () => void; push: Push }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = () => {
    setBusy(true);
    const go = (lat: number | null, lon: number | null) => commandApi.guardDuress(note.trim() || undefined, lat, lon)
      .then(r => { push(r.message); onClose(); }).catch(caught => { push(errorWords(caught, 'Could not send it.'), 'error'); setBusy(false); });
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => go(p.coords.latitude, p.coords.longitude), () => go(null, null), { timeout: 3000 });
    else go(null, null);
  };
  return (
    <Modal title="Send a duress signal" onClose={onClose}>
      <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.55, marginBottom: 10 }}>
        Every supervisor of your institution is told at once, by push and by text message where the institution has that on, and the ledger records it. Use it only if you are being pressed to do something, or are in danger.
      </div>
      <Field label="A word on what is happening" hint="Optional. Short."><Textarea value={note} onChange={setNote} rows={2} /></Field>
      <Actions><Btn onClick={onClose}>Cancel</Btn><Btn tone="danger" disabled={busy} onClick={send}>Send the signal</Btn></Actions>
    </Modal>
  );
}

/* ------------------------------------------------------------------ the ledger */

const KINDS: [string, string][] = [['', 'Everything'], ['incident.', 'Incidents opened'], ['evidence.', 'Files opened'], ['analytics.', 'Exports'], ['guard.', 'Security events'], ['command.', 'Command'], ['intel.', 'Intelligence']];

function LedgerTab({ institutionId, tick }: { institutionId: string | null; tick: number }) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [kind, setKind] = useState('');
  const [min, setMin] = useState(1);
  const [data, setData] = useState<LedgerView | null>(null);
  const [chain, setChain] = useState<LedgerChain | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setError(null);
    commandApi.guardLedger({ institutionId, kind: kind || null, days, minSeverity: min, take: 150, skip: 0 })
      .then(setData).catch(caught => setError(errorWords(caught, 'Could not read the ledger.')));
  }, [institutionId, kind, days, min, tick]);

  const verify = useCallback(() => {
    setChecking(true);
    commandApi.guardVerify(institutionId).then(setChain).catch(caught => setError(errorWords(caught, 'Could not verify the chain.'))).finally(() => setChecking(false));
  }, [institutionId]);
  useEffect(() => { setChain(null); verify(); }, [verify]);

  return (
    <>
      <Panel title="The chain" note="Every row carries the hash of the one before it" action={<Btn size="xs" disabled={checking} onClick={verify}>{checking ? 'Checking…' : 'Verify again'}</Btn>}>
        {!chain ? <Loading label="Reading every row…" /> : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Pill tone={chain.intact ? 'good' : 'bad'} dot>{chain.intact ? 'Intact' : 'Broken'}</Pill>
            <span style={{ fontSize: 13 }}>
              {chain.intact ? `${chain.rows.toLocaleString()} rows agree with each other.` : `The chain stops agreeing with itself at row ${chain.brokenAt}: ${chain.brokenWhy ?? 'a row has been changed or removed'}.`}
            </span>
            <span style={{ flex: 1 }} />
            <span title="The hash of the newest row. Write it down or keep it elsewhere: it is what a rewritten chain could not reproduce." style={{ fontFamily: T.mono, fontSize: 11, color: T.subtle }}>head {chain.head.slice(0, 16)}…</span>
          </div>
        )}
      </Panel>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      {!data ? (error ? null : <Loading />) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <Tile label="Rows" value={data.total.toLocaleString()} note={`last ${data.days} days`} />
            <Tile label="Sensitive" value={data.sensitive} tone={data.sensitive > 0 ? T.bad : T.subtle} note="private reports, exports, duress" />
            <Tile label="Busiest reader" value={data.byActor[0]?.count ?? 0} note={data.byActor[0]?.name ?? '—'} />
            <Tile label="Commonest act" value={data.byKind[0]?.count ?? 0} note={data.byKind[0]?.name ?? '—'} />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <Segmented size="xs" value={days} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']] as [7 | 30 | 90, string][]} onChange={setDays} />
            <span style={{ minWidth: 190 }}><Select value={kind} onChange={setKind}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></span>
            <Segmented size="xs" value={min} options={[[1, 'All'], [2, 'Notable +'], [3, 'Sensitive']] as [number, string][]} onChange={setMin} />
          </div>
          <Panel flush>
            {data.rows.length === 0 ? <Empty>Nothing on the ledger for this view.</Empty> : (
              <Table minWidth={860}>
                <thead><tr><Th width={60}>#</Th><Th width={130}>When</Th><Th>Who</Th><Th>What</Th><Th>Subject</Th><Th width={90}>Level</Th><Th>From</Th></tr></thead>
                <tbody>
                  {data.rows.map(r => (
                    <tr key={r.id}>
                      <Td mono muted>{r.sequence}</Td>
                      <Td muted>{fmtDateTime(r.at)}</Td>
                      <Td><div style={{ fontWeight: 600 }}>{r.actor}</div><div style={{ fontSize: 11, color: T.subtle }}>{r.role}</div></Td>
                      <Td><div>{r.words}</div>{r.detail ? <div style={{ fontSize: 11, color: T.subtle }}>{r.detail}</div> : null}</Td>
                      <Td mono>{r.subject ?? '—'}</Td>
                      <Td><Pill tone={SEV[r.severity]?.tone}>{SEV[r.severity]?.label}</Pill></Td>
                      <Td muted><span title={r.device ?? undefined} style={{ fontFamily: T.mono, fontSize: 11 }}>{r.ip ?? '—'}</span></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ access review */

function AccessTab({ institutionId, push }: { institutionId: string | null; push: Push }) {
  const [data, setData] = useState<AccessReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ userId: string; name: string } | null>(null);
  const load = useCallback(() => { commandApi.guardAccess(institutionId).then(setData).catch(caught => setError(errorWords(caught, 'Could not load the review.'))); }, [institutionId]);
  useEffect(load, [load]);
  if (error) return <ErrorLine>{error}</ErrorLine>;
  if (!data) return <Loading />;
  return (
    <>
      {data.findings.length > 0 ? (
        <Panel title="Look at first">
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: 12.5 }}>{data.findings.map(f => <li key={f}>{f}</li>)}</ul>
        </Panel>
      ) : null}
      <Panel flush title="Who can reach this desk" note={`${data.members.length} people`}>
        <Table minWidth={820}>
          <thead><tr><Th>Person</Th><Th>Role</Th><Th>Where</Th><Th right>Opened (30 d)</Th><Th>Last seen</Th><Th right>Sessions</Th><Th>Flags</Th><Th /></tr></thead>
          <tbody>
            {data.members.map(m => (
              <tr key={m.userId}>
                <Td><div style={{ fontWeight: 600 }}>{m.name}</div><div style={{ fontSize: 11, color: T.subtle }}>{m.email ?? ''}</div></Td>
                <Td>{m.roleWords}</Td>
                <Td muted>{m.place}</Td>
                <Td right mono>{m.views30}</Td>
                <Td muted>{fmtDateTime(m.lastSeenAt)}</Td>
                <Td right mono>{m.sessions}</Td>
                <Td><span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>{m.flags.map(f => <Pill key={f} tone="warn">{f}</Pill>)}</span></Td>
                <Td right>{data.canRevoke ? <Btn size="xs" tone="danger" onClick={() => setOut({ userId: m.userId, name: m.name })}>Sign out everywhere</Btn> : null}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
      {out ? <ReasonModal title={`Sign ${out.name} out everywhere`} hint="Every phone and browser they are signed in on is ended now. They can sign in again with their own details; the ledger keeps the reason." verb="Sign out" danger onClose={() => setOut(null)}
        onSave={reason => commandApi.guardRevoke(out.userId, reason).then(r => { setOut(null); push(r.message); load(); }).catch(caught => { setOut(null); push(errorWords(caught, 'Could not sign them out.'), 'error'); })} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ second key */

function ApprovalCard({ a, onDecide }: { a: ApprovalRow; onDecide?: (a: ApprovalRow) => void }) {
  const tone: PillTone = a.status === 1 ? 'good' : a.status === 3 ? 'info' : a.status === 0 ? 'warn' : 'bad';
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', borderBottom: `1px solid ${T.line}`, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{a.words}{a.subject ? ` — ${a.subject}` : ''}</div>
        <div style={{ fontSize: 11.5, color: T.muted }}>{a.requestedBy} asked {fmtDateTime(a.requestedAt)}: {a.reason}</div>
        {a.decidedBy ? <div style={{ fontSize: 11.5, color: T.subtle }}>{a.decidedBy} {a.status === 2 ? 'refused' : 'answered'} {fmtDateTime(a.decidedAt)}{a.decisionNote ? ` — ${a.decisionNote}` : ''}</div> : null}
      </div>
      <Pill tone={tone} dot>{a.statusWords}</Pill>
      {a.status === 0 ? <span style={{ fontSize: 11, color: T.subtle }}>runs out {fmtDateTime(a.expiresAt)}</span> : null}
      {onDecide && a.canDecide ? <Btn size="xs" tone="primary" onClick={() => onDecide(a)}>Answer</Btn> : null}
    </div>
  );
}

function ApprovalsTab({ institutionId, tick, push }: { institutionId: string | null; tick: number; push: Push }) {
  const [data, setData] = useState<ApprovalsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<ApprovalRow | null>(null);
  const load = useCallback(() => { commandApi.guardApprovals(institutionId).then(setData).catch(caught => setError(errorWords(caught, 'Could not load.'))); }, [institutionId]);
  useEffect(load, [load, tick]);
  if (error) return <ErrorLine>{error}</ErrorLine>;
  if (!data) return <Loading />;
  return (
    <>
      <Panel title="Waiting for your answer" note="Somebody else asked; you are the second key" flush>
        {data.waiting.length === 0 ? <Empty>Nothing is waiting for you.</Empty> : data.waiting.map(a => <ApprovalCard key={a.id} a={a} onDecide={setAnswer} />)}
      </Panel>
      <Panel title="Asked by you" flush>
        {data.mine.length === 0 ? <Empty>You have asked for nothing that is still open.</Empty> : data.mine.map(a => <ApprovalCard key={a.id} a={a} />)}
      </Panel>
      <Panel title="Recent" note="Answered, used or run out" flush>
        {data.recent.length === 0 ? <Empty>Nothing yet.</Empty> : data.recent.map(a => <ApprovalCard key={a.id} a={a} />)}
      </Panel>
      <div style={{ fontSize: 11.5, color: T.subtle, lineHeight: 1.5, maxWidth: 720 }}>
        When the policy asks for it, taking somebody off the desk or exporting incidents stops and asks for a second supervisor. You ask from the page where you tried; the other supervisor answers here. A yes is for that one thing, used once, and runs out.
      </div>
      {answer ? <AnswerModal a={answer} onClose={() => setAnswer(null)} onDone={msg => { setAnswer(null); push(msg); load(); }} onFail={msg => push(msg, 'error')} /> : null}
    </>
  );
}

function AnswerModal({ a, onClose, onDone, onFail }: { a: ApprovalRow; onClose: () => void; onDone: (m: string) => void; onFail: (m: string) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = (approve: boolean) => {
    setBusy(true);
    commandApi.guardDecide(a.id, approve, note.trim() || undefined).then(() => onDone(approve ? 'Approved.' : 'Refused.')).catch(caught => { onFail(errorWords(caught, 'Could not answer.')); setBusy(false); });
  };
  return (
    <Modal title={a.words} onClose={onClose}>
      <div style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 10 }}><b>{a.requestedBy}</b> asks to do this{a.subject ? <> for <b>{a.subject}</b></> : null}: “{a.reason}”</div>
      <Field label="A word back" hint="Optional. They will see it."><Input value={note} onChange={setNote} /></Field>
      <Actions><Btn onClick={onClose}>Not now</Btn><Btn tone="danger" disabled={busy} onClick={() => decide(false)}>Refuse</Btn><Btn tone="primary" disabled={busy} onClick={() => decide(true)}>Approve</Btn></Actions>
    </Modal>
  );
}

/* ------------------------------------------------------------------ policy */

function PolicyTab({ institutionId, push }: { institutionId: string | null; push: Push }) {
  const [view, setView] = useState<GuardPolicyView | null>(null);
  const [draft, setDraft] = useState<GuardPolicyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { commandApi.guardPolicy(institutionId).then(v => { setView(v); setDraft(v.policy); }).catch(caught => setError(errorWords(caught, 'Could not load the policy.'))); }, [institutionId]);
  if (error) return <ErrorLine>{error}</ErrorLine>;
  if (!view || !draft) return <Loading />;
  const set = (patch: Partial<GuardPolicyData>) => setDraft({ ...draft, ...patch });
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.policy);
  const save = () => {
    setBusy(true);
    commandApi.guardSavePolicy(draft, institutionId).then(v => { setView(v); setDraft(v.policy); push('Policy saved.'); }).catch(caught => push(errorWords(caught, 'Could not save.'), 'error')).finally(() => setBusy(false));
  };
  const off = !view.canEdit;
  return (
    <Panel title="Security policy" note={view.scope} action={view.updatedBy ? <span style={{ fontSize: 11, color: T.subtle }}>last changed by {view.updatedBy} {fmtDateTime(view.updatedAt)}</span> : undefined}>
      <div style={{ display: 'grid', gap: 14, maxWidth: 760 }}>
        <Check checked={draft.twoPersonRemoval} onChange={v => !off && set({ twoPersonRemoval: v })}>
          <b>Two people to take somebody off the desk.</b> <span style={{ color: T.muted }}>A removal needs another supervisor's yes first.</span>
        </Check>
        <Check checked={draft.twoPersonExport} onChange={v => !off && set({ twoPersonExport: v })}>
          <b>Two people to export incidents.</b> <span style={{ color: T.muted }}>The CSV carries every report; another supervisor confirms it first.</span>
        </Check>
        <Field label="How long a second key lasts" hint="Minutes. Between 5 and 240."><div style={{ width: 120 }}><Input type="number" value={String(draft.approvalMinutes)} onChange={v => set({ approvalMinutes: Number(v) || 30 })} disabled={off} /></div></Field>
        <Check checked={draft.requireAppLock} onChange={v => !off && set({ requireAppLock: v })}>
          <b>Lock the phone app.</b> <span style={{ color: T.muted }}>The command app on the phone asks for a PIN when it is opened and after it has been idle.</span>
        </Check>
        <Field label="Lock after being idle for" hint="Minutes. 0 means only when it is closed. At most 30."><div style={{ width: 120 }}><Input type="number" value={String(draft.autoLockMinutes)} onChange={v => set({ autoLockMinutes: Number(v) || 0 })} disabled={off || !draft.requireAppLock} /></div></Field>
        <Check checked={draft.smsFallback} onChange={v => !off && set({ smsFallback: v })}>
          <b>Text-message fallback.</b> <span style={{ color: T.muted }}>Tasks and duress signals are also sent as a short text, with no address, no pin and no description. {view.smsAvailable ? '' : 'No text-message service is configured on the server yet, so nothing will go until one is.'}</span>
        </Check>
        <Actions left={off ? <span style={{ fontSize: 11.5, color: T.subtle }}>Only headquarters supervisors change the policy.</span> : undefined}>
          <Btn tone="primary" disabled={off || !dirty || busy} onClick={save}>Save the policy</Btn>
        </Actions>
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ text fallback */

function TextTab({ institutionId }: { institutionId: string | null }) {
  const [data, setData] = useState<ResilienceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { commandApi.resilience(institutionId).then(setData).catch(caught => setError(errorWords(caught, 'Could not load.'))); }, [institutionId]);
  if (error) return <ErrorLine>{error}</ErrorLine>;
  if (!data) return <Loading />;
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <Tile label="Service" value={data.smsAvailable ? 'Ready' : 'Not set up'} tone={data.smsAvailable ? T.good : T.warn} note={data.smsAvailable ? 'A text-message service is configured' : 'The server has no text-message service yet'} />
        <Tile label="Fallback" value={data.smsFallbackOn ? 'On' : 'Off'} tone={data.smsFallbackOn ? T.good : T.subtle} note="Set under Policy" />
        <Tile label="Sent, 7 days" value={data.sent7d} />
        <Tile label="Answered" value={data.replied7d} note="by text, from the right number" />
      </div>
      <Panel title="How people answer" note="They reply to the text; the task changes on the board">
        <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: 12.5, fontFamily: T.mono }}>{data.replies.map(r => <li key={r}>{r}</li>)}</ul>
      </Panel>
      <Panel flush title="Recent texts" note="Supervisors only">
        {data.recent.length === 0 ? <Empty>No texts in the last seven days, or you are not a supervisor.</Empty> : (
          <Table minWidth={560}>
            <thead><tr><Th>Kind</Th><Th>To</Th><Th>Sent</Th><Th>Answer</Th></tr></thead>
            <tbody>{data.recent.map((r, i) => (
              <tr key={i}><Td>{r.kind === 'task' ? 'Task' : r.kind === 'duress' ? 'Duress' : r.kind}</Td><Td>{r.to}</Td><Td muted>{fmtDateTime(r.sentAt)}{r.sent ? '' : ' (failed)'}</Td><Td>{r.repliedAt ? <Pill tone="good">{r.reply}</Pill> : <span style={{ color: T.subtle }}>—</span>}</Td></tr>
            ))}</tbody>
          </Table>
        )}
      </Panel>
    </>
  );
}
