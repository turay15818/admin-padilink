/**
 * Adding a person to the desk, and changing one, as a page.
 *
 * It was a dialog, and a dialog this long (account, duty, role, region, district, chiefdom, office)
 * scrolled off the screen with its buttons underneath. A page has room: who they are on top, where
 * they stand beneath in two columns, and the buttons pinned to the bottom edge so they are always in
 * reach. The page loads the desk once when it opens and never again by itself, so nothing the person
 * is typing is replaced by a refresh.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { commandApi, errorWords, type CommandLookupResult, type CommandPeople, type CommandPerson } from '../api';
import { AreaFields } from '../../geo/AreaFields';
import { areaKit } from '../areaKit';
import { T } from '../theme';
import { Btn, Check, Empty, ErrorLine, Field, Input, Loading, Panel, Pill, Segmented } from '../ui';
import { useCommand } from '../useCommand';
import { DutyFields, Standing, usePlacement } from './People';

const bar = { position: 'sticky', bottom: 0, zIndex: 5, display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', padding: '10px 14px', margin: '0 -14px -14px', background: T.surface, borderTop: `1px solid ${T.line}` } as const;

function useDesk() {
  const { institutionId } = useCommand();
  const [data, setData] = useState<CommandPeople | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    commandApi.people(institutionId).then(d => { if (live) { setData(d); setError(null); } }).catch(caught => { if (live) setError(errorWords(caught, 'Could not load the desk.')); });
    return () => { live = false; };
  }, [institutionId]);
  return { data, error, institutionId };
}

function Header({ title, note }: { title: string; note?: string }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <Link to="/people" style={{ fontSize: 12, color: T.muted, textDecoration: 'none' }}>← People</Link>
      <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{title}</h1>
      {note ? <div style={{ fontSize: 12.5, color: T.muted, maxWidth: 720, lineHeight: 1.5 }}>{note}</div> : null}
    </div>
  );
}

const done = (navigate: ReturnType<typeof useNavigate>, message: string) => navigate('/people', { state: { flash: message } });

/* ----------------------------------------------------------------- a new person */

export function PersonNew() {
  const { data, error, institutionId } = useDesk();
  const { access } = useCommand();
  if (access.national && !institutionId) return <Panel><Empty>A national desk manages people one institution at a time — pick one at the top of the rail, then come back.</Empty></Panel>;
  if (error) return <div style={{ display: 'grid', gap: 12 }}><Header title="Add a person to the desk" /><ErrorLine>{error}</ErrorLine></div>;
  if (!data) return <Loading />;
  if (!data.canManage) return <div style={{ display: 'grid', gap: 12 }}><Header title="Add a person to the desk" /><Panel><Empty>You do not manage this desk, so you cannot add people to it.</Empty></Panel></div>;
  return <NewForm data={data} />;
}

function NewForm({ data }: { data: CommandPeople }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'find' | 'new'>('find');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<CommandLookupResult | null>(null);
  const [looking, setLooking] = useState(false);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState(1);
  const [title, setTitle] = useState('');
  const place = usePlacement(data);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const look = () => {
    setLooking(true); setError(null); setFound(null);
    commandApi.lookup(query.trim(), data.institutionId).then(setFound).catch(caught => setError(errorWords(caught, 'Could not look that up.'))).finally(() => setLooking(false));
  };
  const ready = place.ready && (mode === 'find' ? Boolean(found?.found && !found.alreadyOnDesk) : Boolean(first.trim() && email.trim().includes('@')));
  const save = () => {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    const body = mode === 'find'
      ? { userId: found?.userId ?? null, institutionId: data.institutionId, ...place.body, role, title: title || null, active }
      : { newAccount: { firstName: first.trim(), lastName: last.trim(), email: email.trim(), phone: phone.trim() || null }, institutionId: data.institutionId, ...place.body, role, title: title || null, active };
    commandApi.savePerson(body).then(r => done(navigate, r.message)).catch(caught => { setError(errorWords(caught, 'That did not save.')); setBusy(false); });
  };

  return (
    <form onSubmit={e => { e.preventDefault(); if (mode === 'find' && !found) { if (query.trim().length >= 3) look(); } else save(); }} style={{ display: 'grid', gap: 12, maxWidth: 980 }}>
      <Header title="Add a person to the desk" note={`${data.institutionName}. Find a colleague who already has a Vacancy account, or start an account for one who has none. Then say what they do and where they stand: they will see only what is inside that place.`} />
      <Standing data={data} />

      <Panel title="Who they are">
        <div style={{ marginBottom: 12 }}><Segmented value={mode} onChange={m => { setMode(m); setError(null); }} options={[['find', 'Has a Vacancy account'], ['new', 'Needs an account']]} /></div>
        {mode === 'find' ? (<>
          <Field label="Their e-mail address or phone number" hint="Exact — this is not a search. The desk finds the account; it does not browse them.">
            <div style={{ display: 'flex', gap: 6, maxWidth: 560 }}>
              <Input value={query} onChange={v => { setQuery(v); setFound(null); }} autoFocus placeholder="fatmata@nems.gov.sl or +232 76 …" />
              <Btn onClick={look} disabled={looking || query.trim().length < 3}>{looking ? '…' : 'Find'}</Btn>
            </div>
          </Field>
          {found ? (
            <div style={{ padding: '8px 10px', borderRadius: 8, background: found.found ? (found.alreadyOnDesk ? T.warnSoft : T.goodSoft) : T.surface2, fontSize: 12.5, lineHeight: 1.5, maxWidth: 560 }}>
              {found.found
                ? <><b>{found.name}</b> <span style={{ color: T.muted }}>· {found.maskedEmail ?? 'no e-mail'} {found.maskedPhone ?? ''}</span><div style={{ color: found.alreadyOnDesk || !found.maskedEmail ? T.warn : T.good }}>{found.message}</div></>
                : <><div>{found.message}</div><Btn size="xs" tone="ghost" onClick={() => setMode('new')}>Start an account for them</Btn></>}
            </div>
          ) : null}
        </>) : (<>
          <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            <Field label="First name"><Input value={first} onChange={setFirst} autoFocus /></Field>
            <Field label="Last name"><Input value={last} onChange={setLast} /></Field>
            <Field label="E-mail" hint="Where the setup link goes. It is the only way into the account."><Input value={email} onChange={setEmail} type="email" /></Field>
            <Field label="Phone"><Input value={phone} onChange={setPhone} mono /></Field>
          </div>
          <div style={{ fontSize: 11.5, color: T.muted, lineHeight: 1.5, padding: '8px 10px', borderRadius: 8, background: T.surface2, maxWidth: 720 }}>The account is created without a usable password. They choose their own through the link, which works for fourteen days; nobody — not you, not Vacancy — can set it for them. Until they do, their row says <i>awaiting setup</i>.</div>
        </>)}
      </Panel>

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
        <Panel title="What they do" style={{ minWidth: 0 }}>
          <DutyFields data={data} role={role} setRole={setRole} title={title} setTitle={setTitle} place={place} />
          <Check checked={active} onChange={setActive}>Active — can sign in</Check>
        </Panel>
        <Panel title="Where they stand" style={{ minWidth: 0 }}>
          <AreaFields kit={areaKit} picker={place.picker} level={place.level} choice={place.choice} onChange={place.setChoice} />
        </Panel>
      </div>

      {error ? <ErrorLine>{error}</ErrorLine> : null}
      <div style={bar}>
        <Btn onClick={() => navigate('/people')}>Cancel</Btn>
        <Btn type="submit" tone="primary" disabled={busy || !ready}>{busy ? 'Saving…' : mode === 'new' ? 'Create and send the link' : 'Add to the desk'}</Btn>
      </div>
    </form>
  );
}

/* ----------------------------------------------------------------- one who is there */

export function PersonEdit() {
  const { id } = useParams();
  const { data, error } = useDesk();
  if (error) return <div style={{ display: 'grid', gap: 12 }}><Header title="Person" /><ErrorLine>{error}</ErrorLine></div>;
  if (!data) return <Loading />;
  const person = data.people.find(p => p.id === id);
  if (!person) return <div style={{ display: 'grid', gap: 12 }}><Header title="Person" /><Panel><Empty>This person is not on this desk, or was removed.</Empty></Panel></div>;
  if (!data.canManage || !person.manageable) return <div style={{ display: 'grid', gap: 12 }}><Header title={person.name} /><Panel><Empty>This person is not yours to change.</Empty></Panel></div>;
  return <EditForm data={data} person={person} />;
}

function EditForm({ data, person }: { data: CommandPeople; person: CommandPerson }) {
  const navigate = useNavigate();
  const [role, setRole] = useState(person.role);
  const [title, setTitle] = useState(person.title ?? '');
  const place = usePlacement(data, person);
  const [active, setActive] = useState(person.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    if (!place.ready || busy) return;
    setBusy(true); setError(null);
    commandApi.savePerson({ id: person.id, institutionId: data.institutionId, ...place.body, role, title: title || null, active }).then(r => done(navigate, r.message)).catch(caught => { setError(errorWords(caught, 'That did not save.')); setBusy(false); });
  };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} style={{ display: 'grid', gap: 12, maxWidth: 980 }}>
      <Header title={person.name} note={`${data.institutionName}. A person is moved to another place by removing and adding them again; their role, title and whether they can sign in are changed here.`} />
      <Panel title="Account">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, color: T.muted }}>
          <span className="cc-num">{person.email ?? 'no e-mail'}</span>{person.phone ? <span className="cc-num">· {person.phone}</span> : null}
          {person.awaitingSetup ? <Pill tone="warn" dot>awaiting setup</Pill> : !person.canSignIn ? <Pill tone="bad" dot>no e-mail</Pill> : <Pill tone="good" dot>ready</Pill>}
        </div>
      </Panel>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
        <Panel title="What they do" style={{ minWidth: 0 }}>
          <DutyFields data={data} role={role} setRole={setRole} title={title} setTitle={setTitle} place={place} fixedPlace />
          {!person.isMe ? <Check checked={active} onChange={setActive}>Active — can sign in</Check> : <div style={{ fontSize: 11.5, color: T.subtle }}>You cannot demote or deactivate yourself — another supervisor does that.</div>}
        </Panel>
        <Panel title="Where they stand" style={{ minWidth: 0 }}>
          <AreaFields kit={areaKit} picker={place.picker} level={place.level} choice={place.choice} onChange={place.setChoice} frozen />
        </Panel>
      </div>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      <div style={bar}>
        <Btn onClick={() => navigate('/people')}>Cancel</Btn>
        <Btn type="submit" tone="primary" disabled={busy || !place.ready}>{busy ? 'Saving…' : 'Save'}</Btn>
      </div>
    </form>
  );
}
