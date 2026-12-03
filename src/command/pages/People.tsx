/**
 * Who may sign in to this institution's command centre.
 *
 * A supervisor's screen. Find a colleague who already has a Vacancy account by their exact
 * e-mail or phone, or start an account for one who has none — created unusable, finished
 * by the person through a link only their inbox holds, so nobody on the desk ever holds a
 * colleague's password. Roles are three: a dispatcher works incidents, a supervisor also
 * manages the desk, view-only reads. The desk cannot lock itself out: nobody removes or
 * demotes themselves, and the last supervisor stays.
 */
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LEVEL_WORDS, commandApi, deskRoleWords, errorWords, type CommandPeople, type CommandPerson } from '../api';
import { EMPTY_GEO, LEVEL, bodyFor, choiceOf, complete, lockedChoice, type AreaChoice, type GeoPicker } from '../../geo/area';
import { T } from '../theme';
import { Btn, Empty, ErrorLine, Field, Input, Loading, Panel, Pill, Segmented, Table, Td, Th, Tile, Toasts, age, fmtDate, useToasts } from '../ui';
import { useCommand } from '../useCommand';
import { ReasonModal } from './Fleet';
import { SecondKeyDialog, needsSecondKey } from '../secondKey';

export function People() {
  const { tick, access, institutionId } = useCommand();
  const [data, setData] = useState<CommandPeople | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const [removing, setRemoving] = useState<CommandPerson | null>(null);
  const [key, setKey] = useState<{ person: CommandPerson; reason: string } | null>(null);
  const [search, setSearch] = useState('');
  const [rung, setRung] = useState<number>(0);
  const [local, setLocal] = useState(0);
  const { toasts, push } = useToasts();
  // A page that saved sends its message here, so it is shown on the list the person lands on.
  useEffect(() => { if (flash) { push(flash); window.history.replaceState({}, ''); } }, [flash]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setData(null); }, [institutionId]);
  useEffect(() => { commandApi.people(institutionId).then(d => { setData(d); setError(null); }).catch(caught => setError(errorWords(caught, 'Could not load the desk.'))); }, [tick, local, institutionId]);
  const reload = () => setLocal(n => n + 1);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data?.people ?? []).filter(p => (rung === 0 || p.level === rung) && (!needle || `${p.name} ${p.email ?? ''} ${p.title ?? ''} ${p.facilityName ?? ''} ${p.districtName ?? ''}`.toLowerCase().includes(needle)));
  }, [data, search, rung]);
  const byLevel = useMemo(() => [1, 5, 2, 6, 3, 4].map(l => [l, data?.people.filter(p => p.level === l).length ?? 0] as [number, number]).filter(([, n]) => n > 0), [data]);
  const supervisors = data?.people.filter(p => p.role === 2 && p.active).length ?? 0;
  const awaiting = data?.people.filter(p => p.awaitingSetup).length ?? 0;
  const seenToday = data?.people.filter(p => p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < 86_400_000).length ?? 0;

  const resend = (p: CommandPerson) => commandApi.resendSetup(p.id).then(r => push(r.message)).catch(caught => push(errorWords(caught, 'Could not send it.'), 'error'));
  if (access.national && !institutionId) return <Panel><Empty>A national desk manages people one institution at a time — pick one at the top of the rail.</Empty></Panel>;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
        <Tile label="On the desk" value={data?.people.filter(p => p.active).length ?? '—'} note={data ? `${data.people.length - data.people.filter(p => p.active).length} inactive` : undefined} />
        <Tile label="Administrators" value={supervisors} tone={supervisors === 0 ? T.warn : undefined} note={data ? [[3, 'headquarters'], [6, 'regional'], [2, 'district'], [5, 'chiefdom'], [1, 'station']].map(([l, w]) => [data.people.filter(p => p.role === 2 && p.active && p.level === l).length, w] as [number, string]).filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}`).join(' · ') || 'none yet' : undefined} />
        <Tile label="Awaiting setup" value={awaiting} tone={awaiting > 0 ? T.warn : T.subtle} note="have not chosen a password" />
        <Tile label="Seen today" value={seenToday} tone={seenToday > 0 ? T.good : undefined} note="opened the desk in 24 h" />
      </div>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      {data ? <Standing data={data} /> : null}
      <Panel flush title={<>{data?.institutionName ?? 'Desk'} · people</>} action={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {byLevel.length > 1 ? <Segmented size="xs" value={rung} onChange={setRung} options={[[0, 'Everyone'], ...byLevel.map(([l, n]) => [l, `${LEVEL_WORDS[l]} · ${n}`] as [number, string])]} /> : null}
        <div style={{ width: 220 }}><Input value={search} onChange={setSearch} placeholder="Name, title, place…" /></div>
        {data?.canManage ? <Btn size="sm" tone="primary" onClick={() => navigate('/people/new')}>Add a person</Btn> : null}
      </div>}>
        {!data ? <Loading /> : rows.length === 0 ? <Empty>{data.people.length === 0 ? 'Nobody on the desk yet.' : 'Nobody matches.'}</Empty> : (
          <Table minWidth={820}>
            <thead><tr><Th>Name</Th><Th>Role</Th><Th>Stands at</Th><Th>Reaches them</Th><Th>Account</Th><Th>Last on the desk</Th><Th>Since</Th>{data.canManage ? <Th /> : null}</tr></thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id} className="cc-row" style={{ opacity: p.active ? 1 : 0.55 }}>
                  <Td><b>{p.name}</b>{p.isMe ? <Pill tone="accent"> you</Pill> : null}{p.title ? <div style={{ fontSize: 11, color: T.subtle }}>{p.title}</div> : null}</Td>
                  <Td><Pill tone={p.role === 2 ? (p.level === 1 ? 'info' : 'accent') : p.role === 3 ? 'neutral' : 'good'}>{deskRoleWords(p.role, p.facilityId, p.level)}</Pill>{!p.active ? <Pill> inactive</Pill> : null}</Td>
                  <Td muted>{placeOf(p)}</Td>
                  <Td mono muted><div>{p.email ?? '—'}</div><div style={{ fontSize: 11 }}>{p.phone ?? ''}</div></Td>
                  <Td>{!p.canSignIn ? <Pill tone="bad" dot>no e-mail</Pill> : p.awaitingSetup ? <Pill tone="warn" dot>awaiting setup</Pill> : <Pill tone="good" dot>ready</Pill>}</Td>
                  <Td muted>{p.lastSeenAt ? <span className="cc-num">{age(Math.round((Date.now() - new Date(p.lastSeenAt).getTime()) / 60_000))} ago</span> : <span style={{ color: T.subtle }}>never</span>}</Td>
                  <Td muted>{fmtDate(p.addedAt)}</Td>
                  {data.canManage ? <Td right>{p.manageable ? <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                    {p.awaitingSetup ? <Btn size="xs" onClick={() => void resend(p)}>Send link again</Btn> : null}
                    <Btn size="xs" onClick={() => navigate(`/people/${p.id}`)}>Edit</Btn>
                    {!p.isMe || access.national ? <Btn size="xs" tone="danger" onClick={() => setRemoving(p)}>Remove</Btn> : null}
                  </div> : <span style={{ fontSize: 11, color: T.subtle }}>not yours to change</span>}</Td> : null}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      <div style={{ fontSize: 11.5, color: T.subtle, lineHeight: 1.5, maxWidth: 760 }}>
        A <b style={{ color: T.muted }}>dispatcher</b> works incidents on this desk. A <b style={{ color: T.muted }}>supervisor</b> also manages the roll, the roster, the stations and this list: at headquarters they are the head of administration and see the whole country, at a district command they run every station in that district, and at a station they run that station and the offices under it. Each rung appoints the one below it. <b style={{ color: T.muted }}>View only</b> reads everything and changes nothing, and never sees where a private incident is. Everybody signs in to the command centre with their e-mail — an account without one gets no code. Responders — the people who are sent — are a separate roll, under Fleet.
      </div>

      {removing ? <ReasonModal title={`Remove ${removing.name} from the desk`} hint="They can no longer sign in to the command centre. Their Vacancy account is untouched." verb="Remove" required={false} danger onClose={() => setRemoving(null)} onSave={reason => commandApi.removePerson(removing.id, reason).then(() => { setRemoving(null); push('Removed.'); reload(); }).catch(caught => { if (needsSecondKey(caught)) { setKey({ person: removing, reason }); setRemoving(null); } else push(errorWords(caught, 'Could not remove them.'), 'error'); })} /> : null}
      {key ? <SecondKeyDialog kind="people.remove" subjectId={key.person.id} subjectLabel={key.person.name} institutionId={institutionId} title={`Remove ${key.person.name}: second key`} onClose={() => setKey(null)} onKey={approvalId => commandApi.removePerson(key.person.id, key.reason, approvalId).then(() => { setKey(null); push('Removed.'); reload(); }).catch(caught => { setKey(null); push(errorWords(caught, 'Could not remove them.'), 'error'); })} /> : null}
      <Toasts toasts={toasts} />
    </div>
  );
}

function placeOf(p: CommandPerson): string {
  if (p.placeWords) return p.placeWords;
  if (p.level === 1) return p.facilityName ?? 'a station';
  if (p.level === 5) return `${p.chiefdomName ?? 'a'} chiefdom`;
  if (p.level === 2) return `${p.districtName ?? 'a'} district`;
  if (p.level === 6) return p.regionName ?? 'a region';
  return 'Headquarters · nationwide';
}

export function Standing({ data }: { data: CommandPeople }) {
  const words = data.level === 1 ? `You run ${data.managesFacilityName ?? 'your station'}'s desk: you appoint and manage the people at that station and the offices under it.`
    : data.level === 5 ? `You are the chiefdom command for ${data.scopeWords?.split(' · ')[1] ?? 'your chiefdom'}: you see every station in it and appoint the people who work them. The district command appoints the chiefdom's own administrators.`
      : data.level === 2 ? `You are the district command for ${data.managesDistrictName ?? 'your district'}: you see every chiefdom and station in the district and appoint their administrators and staff. Headquarters appoints the district's own administrators.`
        : data.level === 6 ? `You are the regional command for ${data.managesRegionName ?? 'your region'}: you see every district in it and appoint their commands. Headquarters appoints the region's own administrators.`
          : data.level === 4 ? 'You stand as Vacancy: you manage any institution, one at a time.'
            : 'You are headquarters: you appoint administrators at every level — region, district, chiefdom, station — and see everybody, nationwide.';
  const above = data.above ?? [];
  return (
    <div style={{ display: 'grid', gap: 8, padding: '10px 12px', borderRadius: 8, background: T.surface2, border: `1px solid ${T.line}`, fontSize: 12, color: T.muted, lineHeight: 1.5 }}>
      <div><b style={{ color: T.text }}>{LEVEL_WORDS[data.level] ?? 'Desk'}</b> · {words}</div>
      {above.length > 0 ? <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span style={{ color: T.subtle }}>You answer to</span>{above.map((a, i) => <Pill key={`${a.name}-${i}`} tone="neutral">{a.name}{a.title ? ` · ${a.title}` : ''}{a.where ? ` · ${a.where}` : ''}</Pill>)}</div> : null}
    </div>
  );
}

export type Placement = { level: number; setLevel: (l: number) => void; choice: AreaChoice; setChoice: (c: AreaChoice) => void; picker: GeoPicker };

export const adminWords = (level: number) => level === 1 ? 'Station administrator' : level === 2 ? 'District administrator' : level === 5 ? 'Chiefdom administrator' : level === 6 ? 'Regional administrator' : 'Administrator';

export function DutyFields({ data, role, setRole, title, setTitle, place, fixedPlace }: { data: CommandPeople; role: number; setRole: (r: number) => void; title: string; setTitle: (t: string) => void; place: Placement; fixedPlace?: boolean }) {
  const levels = data.levels && data.levels.length > 0 ? data.levels : [{ level: 3, label: 'Headquarters', hint: '' }];
  const here = levels.find(l => l.level === place.level) ?? levels[0];
  const roleHint = role === 2
    ? (place.level === 1 ? "Runs that station's desk: its people, and the offices under it."
      : place.level === 5 ? "The chiefdom's administrator: runs every station in the chiefdom and appoints their people."
        : place.level === 2 ? "The district's administrator: appoints and manages every chiefdom and station in the district."
          : place.level === 6 ? "The region's administrator: appoints and manages every district command in the region."
            : 'Head of administration: manages the whole country, every region, district, chiefdom and station.')
    : role === 3 ? "Reads everything in reach, changes nothing, never sees a private incident's location." : 'Works incidents: acknowledges, sends people, closes.';
  return (<>
    {levels.length > 1 ? (
      <Field label="Stands at" hint={here.hint}>
        <Segmented value={place.level} onChange={place.setLevel} options={levels.map(l => [l.level, l.label] as [number, string])} />
      </Field>
    ) : null}
    <Field label="Role" hint={roleHint}>
      <Segmented value={role} onChange={setRole} options={[[1, 'Dispatcher'], [2, adminWords(place.level)], [3, 'View only']]} />
    </Field>
    <Field label="Title" hint="As the desk knows them."><Input value={title} onChange={setTitle} placeholder={place.level === 2 || place.level === 5 || place.level === 6 ? 'Commander' : 'Duty officer'} /></Field>
    {fixedPlace ? null : null}
  </>);
}

/** The level a person stands at, and the steps of the place picked so far — started from the person's own area, or from the row being edited. */
export function usePlacement(data: CommandPeople, start?: CommandPerson): Placement & { ready: boolean; body: { regionSlug: string | null; districtSlug: string | null; chiefdomId: string | null; facilityId: string | null } } {
  const picker = data.geography ?? EMPTY_GEO;
  const first = data.levels && data.levels.length > 0 ? data.levels[0].level : data.level;
  const [level, setLevel] = useState(start?.level ?? first);
  const [choice, setChoice] = useState<AreaChoice>(() => start
    ? choiceOf(picker, start)
    : { ...lockedChoice(picker), facilityId: data.level === LEVEL.station && data.managesFacilityId ? data.managesFacilityId : '' });
  // Moving between levels keeps the steps they share: Kenema stays chosen when the level goes from district to chiefdom.
  const changeLevel = (next: number) => { setLevel(next); };
  return { level, setLevel: changeLevel, choice, setChoice, picker, ready: complete(level, choice), body: bodyFor(level, choice) };
}
