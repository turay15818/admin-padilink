/**
 * The command board: who is in command of an incident, what the plan is, who has been asked to do
 * what, and whether they have said yes.
 *
 * It is the page a commander stands at. One name is on the board as the commander — taking it from
 * somebody else needs a sentence that goes on the log. Tasks go to the desk's own people or, from the
 * lead agency, to an agency that is on the case; the person is told by push (and by text if the
 * institution has that on) that there is a task, never what it is. The board does not hide what is
 * overdue and what nobody has acknowledged: those are the first things it counts.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SEVERITY_WORDS, commandApi, errorWords } from '../api';
import type { BoardTask, CommandBoard, CommandsOverview, TaskAssignee } from '../packs';
import { T, severityTone } from '../theme';
import { Actions, Btn, Empty, ErrorLine, Field, Input, Loading, Modal, Panel, Pill, Segmented, Select, Table, Td, Textarea, Th, Tile, Toasts, age, fmtDateTime, minutesWord, useToasts, type PillTone } from '../ui';
import { useCommand } from '../useCommand';
import { AfterActionTab } from './AfterAction';
import { PlaybackTab } from './Playback';
import { IncidentRecords } from './Intel';

export const TASK_STATUS: Record<number, { label: string; tone: PillTone }> = {
  1: { label: 'Issued', tone: 'warn' }, 2: { label: 'Acknowledged', tone: 'info' }, 3: { label: 'In progress', tone: 'accent' },
  4: { label: 'Done', tone: 'good' }, 5: { label: 'Blocked', tone: 'bad' }, 6: { label: 'Cancelled', tone: 'neutral' },
};
const PRIORITY: Record<number, string> = { 1: 'Urgent', 2: 'Normal', 3: 'When free' };
const CHECK_TONE: Record<string, string> = { good: T.good, warn: T.warn, bad: T.bad };

/* ------------------------------------------------------------------ all commands */

export function CommandsPage() {
  const { access, institutionId, tick } = useCommand();
  const navigate = useNavigate();
  const [closed, setClosed] = useState(false);
  const [data, setData] = useState<CommandsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    commandApi.commands({ institutionId, includeClosed: closed, days: 14 }).then(setData).catch(caught => setError(errorWords(caught, 'Could not load the commands.')));
  }, [institutionId, closed, tick]);
  if (access.national && !institutionId) return <Panel><Empty>Commands are shown one institution at a time — pick one at the top of the rail.</Empty></Panel>;
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 1180 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Command</div>
        <span style={{ fontSize: 12, color: T.muted }}>Incidents with a commander, and what is outstanding on them</span>
        <span style={{ flex: 1 }} />
        <Link to="/command/reports" style={{ fontSize: 12, color: T.accent, textDecoration: 'none' }}>After-action reports ›</Link>
        <Segmented size="xs" value={closed ? 1 : 0} options={[[0, 'Open'], [1, 'With finished']] as [number, string][]} onChange={v => setClosed(v === 1)} />
      </div>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      {!data ? (error ? null : <Loading />) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <Tile label="Commands" value={data.rows.length} />
            <Tile label="Open tasks" value={data.openTasks} />
            <Tile label="Overdue" value={data.overdue} tone={data.overdue > 0 ? T.bad : T.subtle} />
            <Tile label="Nobody has said yes" value={data.unacknowledged} tone={data.unacknowledged > 0 ? T.warn : T.subtle} note="issued, not acknowledged" />
          </div>
          <Panel flush>
            {data.rows.length === 0 ? <Empty>No incident has a commander yet. Open one from the queue and take command.</Empty> : (
              <Table minWidth={760}>
                <thead><tr><Th>Incident</Th><Th>Commander</Th><Th>Since</Th><Th right>Units</Th><Th right>Open tasks</Th><Th right>Overdue</Th><Th right>Unacknowledged</Th></tr></thead>
                <tbody>
                  {data.rows.map(r => (
                    <tr key={r.incidentId} onClick={() => navigate(`/command/${r.incidentId}`)} style={{ cursor: 'pointer' }}>
                      <Td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: severityTone(r.severity) }} /><span style={{ fontFamily: T.mono }}>{r.number}</span></span><div style={{ fontSize: 11.5, color: T.muted }}>{r.isSensitive ? 'A private report' : r.words}</div></Td>
                      <Td>{r.commander}</Td>
                      <Td muted>{fmtDateTime(r.openedAt)}</Td>
                      <Td right mono>{r.units}</Td>
                      <Td right mono>{r.openTasks}</Td>
                      <Td right mono><span style={{ color: r.overdue > 0 ? T.bad : T.subtle }}>{r.overdue}</span></Td>
                      <Td right mono><span style={{ color: r.unacknowledged > 0 ? T.warn : T.subtle }}>{r.unacknowledged}</span></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one incident's command */

type Tab = 'board' | 'after' | 'playback' | 'records';
const TABS: [Tab, string][] = [['board', 'Board'], ['playback', 'Playback'], ['records', 'Records'], ['after', 'After action']];

export function CommandPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(t => t[0] === params.get('tab'))?.[0] ?? 'board') as Tab;
  const { tick } = useCommand();
  const { toasts, push } = useToasts();
  const [board, setBoard] = useState<CommandBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { commandApi.board(id).then(b => { setBoard(b); setError(null); }).catch(caught => setError(errorWords(caught, 'Could not open this board.'))); }, [id]);
  useEffect(load, [load, tick]);
  const fail = (caught: unknown, fallback: string) => push(errorWords(caught, fallback), 'error');

  if (error && !board) return <div style={{ display: 'grid', gap: 10 }}><Link to="/command" style={{ fontSize: 12, color: T.muted, textDecoration: 'none' }}>‹ Command</Link><ErrorLine>{error}</ErrorLine></div>;
  if (!board) return <Loading />;
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 1180 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link to="/command" style={{ fontSize: 12, color: T.muted, textDecoration: 'none' }}>‹ Command</Link>
        <span style={{ width: 9, height: 9, borderRadius: 5, background: severityTone(board.severity) }} />
        <div style={{ fontSize: 17, fontWeight: 600, fontFamily: T.mono }}>{board.number}</div>
        <span style={{ fontSize: 13, color: T.muted }}>{board.isSensitive ? 'A private report' : board.words}</span>
        <Pill tone={board.severity === 1 ? 'bad' : board.severity === 2 ? 'warn' : 'info'}>{SEVERITY_WORDS[board.severity] ?? `P${board.severity}`}</Pill>
        {board.place ? <span style={{ fontSize: 12, color: T.subtle }}>{board.place}</span> : null}
        <span style={{ flex: 1 }} />
        <Link to={`/incidents/${board.incidentId}`} style={{ fontSize: 12, color: T.accent, textDecoration: 'none' }}>Open the incident ›</Link>
        <Segmented value={tab} options={TABS} onChange={t => setParams({ tab: t }, { replace: true })} />
      </div>
      {tab === 'board' ? <BoardTab board={board} setBoard={setBoard} push={push} fail={fail} /> : null}
      {tab === 'playback' ? <PlaybackTab incidentId={board.incidentId} /> : null}
      {tab === 'records' ? <IncidentRecords incidentId={board.incidentId} /> : null}
      {tab === 'after' ? <AfterActionTab incidentId={board.incidentId} push={push} fail={fail} /> : null}
      <Toasts toasts={toasts} />
    </div>
  );
}

function BoardTab({ board, setBoard, push, fail }: { board: CommandBoard; setBoard: (b: CommandBoard) => void; push: (m: string, t?: 'ok' | 'error') => void; fail: (c: unknown, f: string) => void }) {
  const [assume, setAssume] = useState(false);
  const [plan, setPlan] = useState(false);
  const [task, setTask] = useState<BoardTask | 'new' | null>(null);
  const [status, setStatus] = useState<{ task: BoardTask; to: number } | null>(null);
  const open = board.tasks.filter(t => ![4, 6].includes(t.status));
  const overdue = open.filter(t => t.overdue).length;
  const noYes = open.filter(t => t.status === 1).length;
  const setTaskStatus = (t: BoardTask, to: number, note?: string) => commandApi.taskStatus(board.incidentId, t.id, to, note ?? null).then(b => { setBoard(b); setStatus(null); }).catch(caught => { setStatus(null); fail(caught, 'Could not change the task.'); });

  return (
    <>
      <Panel title="Commander" action={board.canCommand ? <Btn size="xs" tone={board.commander ? 'subtle' : 'primary'} onClick={() => setAssume(true)}>{board.commander ? (board.commander.me ? 'Update my post' : 'Take command') : 'Take command'}</Btn> : undefined}>
        {board.commander ? (
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <div><div style={{ fontSize: 15, fontWeight: 600 }}>{board.commander.name}{board.commander.me ? ' (you)' : ''}</div><div style={{ fontSize: 11.5, color: T.muted }}>In command since {fmtDateTime(board.commander.openedAt)}</div></div>
            {board.post ? <Pill tone="info">Post: {board.post}</Pill> : null}
          </div>
        ) : <div style={{ fontSize: 13, color: T.warn }}>Nobody is in command. Take it, then write the plan and give the first tasks.</div>}
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <Tile label="Open tasks" value={open.length} />
        <Tile label="Overdue" value={overdue} tone={overdue > 0 ? T.bad : T.subtle} />
        <Tile label="Nobody has said yes" value={noYes} tone={noYes > 0 ? T.warn : T.subtle} />
        <Tile label="Units" value={board.units.length} note={`${board.agencies.length} ${board.agencies.length === 1 ? 'agency' : 'agencies'}`} />
      </div>

      {board.checks.length > 0 ? (
        <Panel title="Look at">
          <div style={{ display: 'grid', gap: 6 }}>{board.checks.map(c => (
            <div key={c.key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}><span style={{ width: 7, height: 7, borderRadius: 4, background: CHECK_TONE[c.tone] ?? T.muted }} />{c.words}</div>
          ))}</div>
        </Panel>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12 }}>
        <Panel title="The plan" action={board.commander && (board.commander.me || board.canCommand) ? <Btn size="xs" onClick={() => setPlan(true)}>Edit</Btn> : undefined}>
          {board.objectives.length === 0 && board.sectors.length === 0 ? <Empty>No objectives or sectors written yet.</Empty> : (
            <div style={{ display: 'grid', gap: 10 }}>
              {board.objectives.length > 0 ? <div><div style={{ fontSize: 10.5, color: T.subtle, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>Objectives</div><ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 3, fontSize: 13 }}>{board.objectives.map((o, i) => <li key={i}>{o}</li>)}</ol></div> : null}
              {board.sectors.length > 0 ? <div><div style={{ fontSize: 10.5, color: T.subtle, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>Sectors</div><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{board.sectors.map(s => <Pill key={s.name} tone="info">{s.name}{s.lead ? ` · ${s.lead}` : ''}</Pill>)}</div></div> : null}
            </div>
          )}
        </Panel>
        <Panel title="Who is on it" note={`${board.units.length} units`}>
          {board.units.length === 0 && board.agencies.length === 0 ? <Empty>Nobody has been sent.</Empty> : (
            <div style={{ display: 'grid', gap: 6 }}>
              {board.agencies.map(a => <div key={a.institutionId} style={{ display: 'flex', gap: 8, fontSize: 12.5, alignItems: 'center' }}><b>{a.name}</b><Pill tone="neutral">{a.role}</Pill><span style={{ color: T.muted }}>{a.units} units · {a.openTasks} open tasks</span></div>)}
              <div style={{ height: 1, background: T.line }} />
              {board.units.map(u => <div key={u.assignmentId} style={{ display: 'flex', gap: 8, fontSize: 12.5, alignItems: 'center' }}><span style={{ flex: 1 }}>{u.who}<span style={{ color: T.subtle }}> · {u.agency}</span></span><Pill tone={u.status >= 5 ? 'good' : 'info'}>{u.statusWords}</Pill></div>)}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Tasks" note="Each is told there is a task, never what it is, by push or text" action={board.canTask ? <Btn size="xs" tone="primary" onClick={() => setTask('new')}>New task</Btn> : undefined} flush>
        {board.tasks.length === 0 ? <Empty>No tasks yet.</Empty> : (
          <Table minWidth={900}>
            <thead><tr><Th width={70}>Priority</Th><Th>Task</Th><Th>For</Th><Th>Due</Th><Th>Status</Th><Th width={60}>Code</Th><Th /></tr></thead>
            <tbody>
              {board.tasks.map(t => {
                const finished = t.status === 4 || t.status === 6;
                return (
                  <tr key={t.id} style={{ opacity: finished ? 0.6 : 1 }}>
                    <Td><Pill tone={t.priority === 1 ? 'bad' : t.priority === 2 ? 'neutral' : 'info'}>{PRIORITY[t.priority]}</Pill></Td>
                    <Td><div style={{ fontWeight: 600 }}>{t.title}</div>{t.detail ? <div style={{ fontSize: 11.5, color: T.muted }}>{t.detail}</div> : null}{t.sector ? <div style={{ fontSize: 11, color: T.subtle }}>Sector: {t.sector}</div> : null}{t.statusNote ? <div style={{ fontSize: 11, color: T.subtle }}>“{t.statusNote}”</div> : null}</Td>
                    <Td>{t.assignee}</Td>
                    <Td muted>{t.dueAt ? <span style={{ color: t.overdue ? T.bad : undefined }}>{fmtDateTime(t.dueAt)}{t.overdue ? ' · overdue' : ''}</span> : '—'}</Td>
                    <Td><Pill tone={TASK_STATUS[t.status]?.tone ?? 'neutral'} dot>{t.statusWords}</Pill>{t.minutesToAcknowledge !== null ? <div style={{ fontSize: 10.5, color: T.subtle }}>yes after {minutesWord(t.minutesToAcknowledge)}</div> : null}</Td>
                    <Td mono muted>{t.code}</Td>
                    <Td right>{!finished && board.canTask ? (
                      <span style={{ display: 'inline-flex', gap: 4 }}>
                        {t.status === 1 ? <Btn size="xs" onClick={() => setTask(t)}>Edit</Btn> : null}
                        <Btn size="xs" onClick={() => setTaskStatus(t, 4)}>Done</Btn>
                        <Btn size="xs" tone="danger" onClick={() => setStatus({ task: t, to: 6 })}>Cancel</Btn>
                      </span>
                    ) : null}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Panel>

      <Panel title="Log" note="Newest first" flush>
        {board.log.length === 0 ? <Empty>Nothing on the log.</Empty> : board.log.map((l, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, padding: '7px 12px', borderBottom: `1px solid ${T.line}`, fontSize: 12.5 }}>
            <span style={{ width: 96, color: T.subtle, flexShrink: 0 }}>{age(Math.max(0, Math.round((Date.now() - new Date(l.at).getTime()) / 60000)))} ago</span>
            <span style={{ flex: 1 }}>{l.message}</span>
            {l.internal ? <Pill tone="neutral">internal</Pill> : null}
          </div>
        ))}
      </Panel>

      {assume ? <AssumeModal board={board} onClose={() => setAssume(false)} onDone={b => { setBoard(b); setAssume(false); push('You are in command.'); }} fail={fail} /> : null}
      {plan ? <PlanModal board={board} onClose={() => setPlan(false)} onDone={b => { setBoard(b); setPlan(false); push('Plan saved.'); }} fail={fail} /> : null}
      {task ? <TaskModal board={board} existing={task === 'new' ? null : task} onClose={() => setTask(null)} onDone={b => { setBoard(b); setTask(null); push('Task issued.'); }} fail={fail} /> : null}
      {status ? <NoteModal title={`Cancel “${status.task.title}”`} verb="Cancel the task" onClose={() => setStatus(null)} onSave={note => setTaskStatus(status.task, status.to, note)} /> : null}
    </>
  );
}

function NoteModal({ title, verb, onClose, onSave }: { title: string; verb: string; onClose: () => void; onSave: (note: string) => void }) {
  const [note, setNote] = useState('');
  return <Modal title={title} onClose={onClose}><Field label="Why"><Textarea value={note} onChange={setNote} rows={2} /></Field><Actions><Btn onClick={onClose}>Back</Btn><Btn tone="danger" disabled={!note.trim()} onClick={() => onSave(note.trim())}>{verb}</Btn></Actions></Modal>;
}

function AssumeModal({ board, onClose, onDone, fail }: { board: CommandBoard; onClose: () => void; onDone: (b: CommandBoard) => void; fail: (c: unknown, f: string) => void }) {
  const takingOver = board.commander && !board.commander.me;
  const [post, setPost] = useState(board.post ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={takingOver ? `Take command from ${board.commander!.name}` : 'Take command'} onClose={onClose}>
      <Field label="Command post" hint="Where you are commanding from. Optional."><Input value={post} onChange={setPost} /></Field>
      {takingOver ? <Field label="Why you are taking command" hint="This goes on the log."><Textarea value={note} onChange={setNote} rows={2} /></Field> : null}
      <Actions><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy || (!!takingOver && !note.trim())} onClick={() => { setBusy(true); commandApi.assumeCommand(board.incidentId, post.trim() || null, note.trim() || null).then(onDone).catch(caught => { fail(caught, 'Could not take command.'); setBusy(false); }); }}>Take command</Btn></Actions>
    </Modal>
  );
}

function PlanModal({ board, onClose, onDone, fail }: { board: CommandBoard; onClose: () => void; onDone: (b: CommandBoard) => void; fail: (c: unknown, f: string) => void }) {
  const [post, setPost] = useState(board.post ?? '');
  const [objectives, setObjectives] = useState(board.objectives.join('\n'));
  const [sectors, setSectors] = useState(board.sectors.map(s => (s.lead ? `${s.name} : ${s.lead}` : s.name)).join('\n'));
  const [busy, setBusy] = useState(false);
  const save = () => {
    setBusy(true);
    commandApi.saveBoard({
      incidentId: board.incidentId, post: post.trim() || null,
      objectives: objectives.split('\n').map(x => x.trim()).filter(Boolean),
      sectors: sectors.split('\n').map(x => x.trim()).filter(Boolean).map(line => { const [name, lead] = line.split(':').map(x => x.trim()); return { name, lead: lead || null }; }),
    }).then(onDone).catch(caught => { fail(caught, 'Could not save the plan.'); setBusy(false); });
  };
  return (
    <Modal title="The plan" onClose={onClose} width={560}>
      <Field label="Command post"><Input value={post} onChange={setPost} /></Field>
      <Field label="Objectives" hint="One per line, in order."><Textarea value={objectives} onChange={setObjectives} rows={4} /></Field>
      <Field label="Sectors" hint="One per line. “Name : who leads it”."><Textarea value={sectors} onChange={setSectors} rows={3} /></Field>
      <Actions><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy} onClick={save}>Save the plan</Btn></Actions>
    </Modal>
  );
}

function TaskModal({ board, existing, onClose, onDone, fail }: { board: CommandBoard; existing: BoardTask | null; onClose: () => void; onDone: (b: CommandBoard) => void; fail: (c: unknown, f: string) => void }) {
  const [title, setTitle] = useState(existing?.title ?? '');
  const [detail, setDetail] = useState(existing?.detail ?? '');
  const [priority, setPriority] = useState(existing?.priority ?? 2);
  const [sector, setSector] = useState(existing?.sector ?? '');
  const [who, setWho] = useState(existing ? (existing.responderId ? `responder:${existing.responderId}` : existing.institutionId ? `agency:${existing.institutionId}` : '') : '');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const label = (a: TaskAssignee) => `${a.name}${a.detail ? ` · ${a.detail}` : ''}`;
  const save = () => {
    const [kind, id] = who.split(':');
    setBusy(true);
    commandApi.saveTask({
      incidentId: board.incidentId, taskId: existing?.id ?? null, title: title.trim(), detail: detail.trim() || null, priority, sector: sector || null,
      responderId: kind === 'responder' ? id : null, institutionId: kind === 'agency' ? id : null,
      dueAt: due ? new Date(due).toISOString() : null,
    }).then(onDone).catch(caught => { fail(caught, 'Could not issue the task.'); setBusy(false); });
  };
  return (
    <Modal title={existing ? 'Change the task' : 'New task'} onClose={onClose} width={560}>
      <Field label="What is to be done"><Input value={title} onChange={setTitle} autoFocus /></Field>
      <Field label="Detail" hint="Only the person it is for will read this, inside the app."><Textarea value={detail} onChange={setDetail} rows={2} /></Field>
      <Field label="For"><Select value={who} onChange={setWho}>
        <option value="">Choose…</option>
        {board.assignees.filter(a => a.kind === 'responder').map(a => <option key={a.id} value={`responder:${a.id}`}>{label(a)}</option>)}
        {board.assignees.some(a => a.kind === 'agency') ? <optgroup label="Agencies on the case">{board.assignees.filter(a => a.kind === 'agency').map(a => <option key={a.id} value={`agency:${a.id}`}>{label(a)}</option>)}</optgroup> : null}
      </Select></Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <Field label="Priority"><Select value={String(priority)} onChange={v => setPriority(Number(v))}>{[1, 2, 3].map(p => <option key={p} value={p}>{PRIORITY[p]}</option>)}</Select></Field>
        <Field label="Sector"><Select value={sector} onChange={setSector}><option value="">None</option>{board.sectors.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}</Select></Field>
        <Field label="Due by"><Input type="datetime-local" value={due} onChange={setDue} /></Field>
      </div>
      <Actions><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy || !title.trim() || (!existing && !who)} onClick={save}>{existing ? 'Save' : 'Issue the task'}</Btn></Actions>
    </Modal>
  );
}
