/**
 * Stand leaders and field agents — the people staff trust to sign riders up in person.
 *
 * <p>An agent must already have a PadiLink account. What an agent vouches for is only that they saw the rider's face and papers
 * and know them; staff still decide. A leader whose sign-ups are often declined is flagged, so someone can talk to them before
 * it becomes a habit. Ending an appointment keeps the riders they signed up and the reason it ended.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, fmtDate, useToasts } from '../components/ui';
import { ridersAdminApi, trafficApi, type AgentList, type AgentRow, type PointRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { err } from './trafficParts';
import { tabButton } from './riderParts';

/** More than one in four declined, from at least four sign-ups: worth a conversation. */
const flagged = (a: AgentRow) => a.signedUp >= 4 && a.declined * 4 > a.signedUp;

export function TrafficRiderAgents({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<AgentList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appointing, setAppointing] = useState(false);
  const [removing, setRemoving] = useState<AgentRow | null>(null);
  void identity;

  const load = useCallback(() => { ridersAdminApi.agents().then(v => { setList(v); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load the agents.'))); }, []);
  useEffect(() => { load(); }, [load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  return (
    <>
      <div style={{ marginBottom: 12 }}><Link to="/traffic/riders" style={{ color: t.brand, fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>← All riders</Link></div>
      <PageHeader
        title="Stand leaders and field agents"
        subtitle="People you trust to sign riders up on the spot, which is how most riders will arrive. They vouch that they saw the rider and the papers. You still decide."
        action={<Button tone="primary" onClick={() => setAppointing(true)}>Appoint someone</Button>}
      />
      <Card pad={0}>
        {list.rows.length === 0 ? (
          <EmptyState icon="🧭" title="No agents yet" message="Appoint a stand leader or a field agent, and they will see a Sign up a rider button in the PadiLink app." />
        ) : (
          <Table head={['Name', 'Role', 'Where', 'Signed up', 'Declined later', 'Appointed', '']}>
            {list.rows.map(a => (
              <Row key={a.id}>
                <Cell><strong>{a.name}</strong>{flagged(a) ? <div style={{ marginTop: 4 }}><Pill tone="warning">Many declined. Have a word.</Pill></div> : null}</Cell>
                <Cell>{a.roleName}</Cell>
                <Cell>{a.standName ?? a.area ?? '—'}</Cell>
                <Cell mono>{a.signedUp}</Cell>
                <Cell mono>{a.declined}</Cell>
                <Cell>{fmtDate(a.appointed)}<div style={{ fontSize: 12, color: t.textMuted }}>by {a.appointedBy}</div></Cell>
                <Cell><Button size="sm" onClick={() => setRemoving(a)}>End appointment</Button></Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {appointing ? <AppointDialog onClose={() => setAppointing(false)} onDone={l => { setList(l); push('Appointed. They can sign riders up now.'); }} /> : null}
      {removing ? <RemoveDialog agent={removing} onClose={() => setRemoving(null)} onDone={l => { setList(l); push('Appointment ended.'); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function AppointDialog({ onClose, onDone }: { onClose: () => void; onDone: (l: AgentList) => void }) {
  const { t } = useTheme();
  const [who, setWho] = useState('');
  const [role, setRole] = useState(1);
  const [stands, setStands] = useState<PointRow[]>([]);
  const [find, setFind] = useState('');
  const [stand, setStand] = useState<PointRow | null>(null);
  const [area, setArea] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (role !== 1) return undefined;
    const h = window.setTimeout(() => { trafficApi.points(find.trim() || null, false, 0).then(l => setStands(l.rows.slice(0, 6))).catch(() => undefined); }, 200);
    return () => window.clearTimeout(h);
  }, [find, role]);

  const ready = who.trim().length >= 5 && reason.trim().length >= 5 && (role === 1 ? !!stand : area.trim().length >= 2);
  const save = () => {
    setBusy(true); setError(null);
    ridersAdminApi.appoint(who.trim(), role, role === 1 ? stand?.id ?? null : null, role === 2 ? area.trim() : null, reason.trim())
      .then(l => { onDone(l); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="Appoint someone" onClose={onClose} width={520}>
      <Field label="Their phone number or email" hint="They must already have a PadiLink account. This finds it."><Input value={who} onChange={setWho} autoFocus placeholder="076 123 456" /></Field>
      <Field label="Role">
        <div style={{ display: 'flex', gap: 8 }} role="radiogroup" aria-label="Role">
          {[{ r: 1, l: 'Stand leader' }, { r: 2, l: 'Field agent' }].map(o => (
            <button key={o.r} type="button" role="radio" aria-checked={role === o.r} onClick={() => setRole(o.r)} style={tabButton(t, role === o.r)}>{o.l}</button>
          ))}
        </div>
      </Field>
      {role === 1 ? (
        <Field label="Their stand" hint="A leader can sign up riders for this stand.">
          <Input value={find} onChange={setFind} placeholder="Search stands" />
          <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
            {stands.map(s => (
              <button key={s.id} type="button" aria-pressed={stand?.id === s.id} onClick={() => setStand(s)} style={{ ...tabButton(t, stand?.id === s.id), textAlign: 'left' }}>
                {s.name} <span style={{ color: t.textMuted, fontWeight: 600 }}>· {s.area}</span>
              </button>
            ))}
            {stands.length === 0 ? <div style={{ fontSize: 12.5, color: t.textMuted }}>No stand matches. Add it under Stands and stops first.</div> : null}
          </div>
        </Field>
      ) : (
        <Field label="The area they cover" hint="In your words, as staff will recognise it."><Input value={area} onChange={setArea} placeholder="Kissy and Wellington" /></Field>
      )}
      <Field label="Why" hint="Kept with the appointment in the audit log."><Input value={reason} onChange={setReason} placeholder="Known to the union, vouched for by the Congo Cross chair." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || !ready} onClick={save}>{busy ? 'Saving…' : 'Appoint'}</Button>
      </Actions>
    </Modal>
  );
}

function RemoveDialog({ agent, onClose, onDone }: { agent: AgentRow; onClose: () => void; onDone: (l: AgentList) => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    ridersAdminApi.removeAgent(agent.id, reason.trim()).then(l => { onDone(l); onClose(); }).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };
  return (
    <Modal title={`End ${agent.name}'s appointment`} onClose={onClose} width={480}>
      <div style={{ fontSize: 13, lineHeight: 1.6, marginBottom: 12 }}>They stop being able to sign riders up. Riders they already signed up stay, and keep their history.</div>
      <Field label="Why" hint="Kept in the audit log."><Input value={reason} onChange={setReason} autoFocus placeholder="Say it in a sentence." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="danger" disabled={busy || reason.trim().length < 5} onClick={go}>{busy ? 'Saving…' : 'End appointment'}</Button>
      </Actions>
    </Modal>
  );
}
