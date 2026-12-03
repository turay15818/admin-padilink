/**
 * Places — where people say they are going, and the crossings that only the router needs.
 *
 * <p>Two kinds. A <b>destination</b> is somewhere a person would name: a community, a school, a market, a hospital. Those are
 * the only places the public pickers offer. A <b>junction</b> is just where two roads meet; the OpenStreetMap import creates
 * thousands of them, and none should ever reach a person's list. The import brings in every named place as a destination
 * of its own, wherever it stands; a journey to one is joined to the nearest road and counts the walk. When a place was
 * missed, "Find in OpenStreetMap" looks a name up and adds it.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, useToasts } from '../components/ui';
import { Pagination } from '../components/Pagination';
import { trafficApi, type OsmFound, type PlaceList, type PlaceRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err } from './trafficParts';

const PAGE = 40;
type Filter = 'all' | 'destinations' | 'junctions';
const KIND: Record<Filter, number | null> = { all: null, destinations: 2, junctions: 1 };

export function TrafficPlaces({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<PlaceList | null>(null);
  const [filter, setFilter] = useState<Filter>('destinations');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlaceRow | 'new' | null>(null);
  const [finding, setFinding] = useState(false);
  void identity;

  const load = useCallback(() => {
    trafficApi.places(query.trim() || null, KIND[filter], page - 1, PAGE)
      .then(v => { setList(v); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the places.')));
  }, [query, filter, page]);
  useEffect(() => { const handle = window.setTimeout(load, 180); return () => window.clearTimeout(handle); }, [load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  const chip = (value: Filter, label: string, count: number) => {
    const on = filter === value;
    return (
      <button
        key={value} type="button" aria-pressed={on} onClick={() => { setFilter(value); setPage(1); }}
        style={{
          padding: '9px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
          border: `1px solid ${on ? t.brand : t.borderStrong}`, background: on ? t.brandSoft : t.surface, color: on ? t.brand : t.text,
        }}
      >
        {label} <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.8 }}>{count}</span>
      </button>
    );
  };

  const flip = (place: PlaceRow) => {
    trafficApi.savePlace({
      key: place.key, name: place.name, area: place.area, latitude: place.latitude, longitude: place.longitude, kind: place.kind === 2 ? 1 : 2, category: place.category,
    })
      .then(() => { push(place.kind === 2 ? `${place.name} is now a junction.` : `${place.name} is now a place people can choose.`); load(); })
      .catch((caught: unknown) => push(err(caught, 'That did not save.'), 'error'));
  };

  const enough = list.destinations >= 8;

  return (
    <>
      <PageHeader
        title="Places"
        subtitle="The places people choose between. Junctions are only where two roads meet: they keep journeys working, and they stay out of every list a person sees."
        action={(
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={() => setFinding(true)}>Find in OpenStreetMap</Button>
            <Button tone="primary" onClick={() => setEditing('new')}>Add a place</Button>
          </div>
        )}
      />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 16 }}>
        <Figure label="Places people can choose" value={list.destinations} tone={list.destinations === 0 ? 'bad' : enough ? undefined : 'warn'}
          note={list.destinations === 0 ? 'Nobody can plan a journey yet' : enough ? 'Communities and landmarks show in the pickers; the rest are found by typing' : 'Add the communities, markets and landmarks your riders really say'} />
        <Figure label="Junctions" value={list.junctions} note="Used by the router only" />
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        {chip('destinations', 'Places people choose', list.destinations)}
        {chip('junctions', 'Junctions', list.junctions)}
        {chip('all', 'All', list.destinations + list.junctions)}
        <div style={{ width: 260 }}><Input value={query} onChange={v => { setQuery(v); setPage(1); }} placeholder="Search a place" /></div>
      </div>

      <Card pad={0}>
        {list.rows.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted, lineHeight: 1.6 }}>
            {query ? 'Nothing matches.' : filter === 'destinations'
              ? 'No places to choose from yet. Import roads from OpenStreetMap on the Roads page and it will name the suburbs it can, or add the places you know people say.'
              : 'Nothing here.'}
          </div>
        ) : (
          <Table head={['Place', 'Kind', 'Roads', 'Position', '']}>
            {list.rows.map(r => (
              <Row key={r.key} onClick={() => setEditing(r)}>
                <Cell>
                  <strong>{r.name}</strong>{r.isSample ? <span style={{ marginLeft: 8 }}><Pill>Sample</Pill></span> : null}
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{r.area || 'No area'}</div>
                </Cell>
                <Cell>{r.kind === 2 ? <Pill tone="success">{r.category ?? 'People choose it'}</Pill> : <Pill>Junction</Pill>}</Cell>
                <Cell mono>{r.roads}</Cell>
                <Cell mono>{r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}</Cell>
                <Cell>
                  <span onClick={e => e.stopPropagation()}>
                    <Button size="sm" onClick={() => flip(r)}>{r.kind === 2 ? 'Make it a junction' : 'Let people choose it'}</Button>
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {list.total > PAGE ? <Pagination pageIndex={page} pageSize={PAGE} totalCount={list.total} onPage={setPage} noun="place" /> : null}

      {finding ? <FindDialog onClose={() => setFinding(false)} onDone={m => { push(m); load(); }} /> : null}
      {editing ? (
        <PlaceDialog existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={m => { push(m); load(); }} />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? 0 : Number(v));

/** Add a place, or change one. Shared with the Roads page, which adds places while building a road. */
export function PlaceDialog({ existing, onClose, onDone }: { existing?: PlaceRow | null; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [key, setKey] = useState(existing?.key ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [area, setArea] = useState(existing?.area ?? '');
  const [lat, setLat] = useState(existing ? String(existing.latitude) : '');
  const [lng, setLng] = useState(existing ? String(existing.longitude) : '');
  const [kind, setKind] = useState(existing?.kind ?? 2);
  const [category, setCategory] = useState(existing?.category ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setBusy(true); setError(null);
    trafficApi.savePlace({ key: key.trim(), name: name.trim(), area: area.trim(), latitude: num(lat), longitude: num(lng), kind, category: category.trim() || null })
      .then(() => { onDone(existing ? `${name.trim()} saved.` : `${name.trim()} added.`); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const choice = (value: number, title: string, text: string) => (
    <label style={{
      display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10, cursor: 'pointer',
      border: `1px solid ${kind === value ? t.brand : t.border}`, background: kind === value ? t.brandSoft : t.surface,
    }}>
      <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} style={{ marginTop: 3 }} />
      <span>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 800, color: t.text }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: t.textMuted, lineHeight: 1.5 }}>{text}</span>
      </span>
    </label>
  );

  return (
    <Modal title={existing ? existing.name : 'Add a place'} onClose={onClose} width={520}>
      <Field label="Name" hint="The name people say, as they would say it: Cline Town, Lumley roundabout."><Input value={name} onChange={setName} autoFocus placeholder="Lumley roundabout" /></Field>
      <Field label="Key" hint={existing ? 'Cannot change: roads are joined by it.' : 'Lower-case, no spaces.'}>
        <Input value={key} onChange={v => setKey(v.toLowerCase())} placeholder="lumley-roundabout" disabled={!!existing} />
      </Field>
      <Field label="Area"><Input value={area} onChange={setArea} placeholder="West" /></Field>
      <Field label="What it is" hint="Community, School, Market, Hospital … Shown beside the name so two places alike in name can be told apart. Communities, hospitals and markets are offered in the pickers at once; other kinds are found by typing."><Input value={category} onChange={setCategory} placeholder="Community" /></Field>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
        <Field label="Latitude" hint="For example 8.4507"><Input value={lat} onChange={setLat} type="number" /></Field>
        <Field label="Longitude" hint="For example -13.2790"><Input value={lng} onChange={setLng} type="number" /></Field>
      </div>
      <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        {choice(2, 'Somewhere people choose', 'Shown in the pickers on the phone and the web, and used for Home and Work.')}
        {choice(1, 'Only a junction', 'Where roads meet. Journeys pass through it; nobody picks it.')}
      </div>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || name.trim().length < 2 || key.trim().length < 2 || lat.trim() === '' || lng.trim() === ''} onClick={save}>
          {busy ? 'Saving…' : existing ? 'Save' : 'Add place'}
        </Button>
      </Actions>
    </Modal>
  );
}

const AREAS = [
  ['freetown', 'All of Freetown'], ['freetown-centre', 'Central Freetown'], ['freetown-west', 'West Freetown'], ['freetown-east', 'East Freetown'],
  ['freetown-hills', 'Hill communities'], ['bo', 'Bo'], ['kenema', 'Kenema'], ['makeni', 'Makeni'], ['koidu', 'Koidu'], ['lungi', 'Lungi'], ['port-loko', 'Port Loko'],
] as const;

/**
 * Look a name up in OpenStreetMap and add what is found. For the place the import did not bring in: a community OpenStreetMap
 * tags in an unusual way, a school, a clinic. Nothing is added until a result is chosen.
 */
function FindDialog({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<string>('freetown');
  const [found, setFound] = useState<OsmFound[] | null>(null);
  const [credit, setCredit] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const look = () => {
    setBusy(true); setError(null); setFound(null); setNote(null);
    trafficApi.osmFind(query.trim(), area)
      .then(r => { setFound(r.found); setCredit(r.credit); setNote(r.note ?? null); })
      .catch((caught: unknown) => setError(err(caught, 'OpenStreetMap could not be reached. Try again in a few minutes.')))
      .finally(() => setBusy(false));
  };
  const add = (f: OsmFound) => {
    setAdding(f.key); setError(null);
    const areaName = AREAS.find(a => a[0] === area)?.[1] ?? '';
    trafficApi.savePlace({ key: f.key, name: f.name, area: areaName, latitude: f.latitude, longitude: f.longitude, kind: 2, category: f.category })
      .then(() => { onDone(`${f.name} added.`); setFound(list => (list ?? []).map(x => (x.key === f.key ? { ...x, alreadyThere: true } : x))); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setAdding(null));
  };

  return (
    <Modal title="Find a place in OpenStreetMap" onClose={onClose} width={600}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        Type part of a name, such as <em>old school</em>. Pick the place you mean and it is added with its position, ready for people to choose.
        If it is not there, add it by hand with its latitude and longitude.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 190px', gap: 10, alignItems: 'end' }}>
        <Field label="Name"><Input value={query} onChange={setQuery} onEnter={() => query.trim().length >= 3 && !busy && look()} autoFocus placeholder="Old School" /></Field>
        <Field label="Where">
          <select value={area} onChange={e => setArea(e.target.value)} style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.borderStrong}`, background: t.surfaceMuted, color: t.text, fontSize: 13.5, fontFamily: 'inherit' }}>
            {AREAS.map(a => <option key={a[0]} value={a[0]}>{a[1]}</option>)}
          </select>
        </Field>
      </div>
      <div style={{ marginBottom: 14 }}><Button tone="primary" disabled={busy || query.trim().length < 3} onClick={look}>{busy ? 'Asking OpenStreetMap…' : 'Look it up'}</Button></div>

      {found ? (
        found.length === 0 ? (
          <div style={{ fontSize: 13.5, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
            {note ? 'OpenStreetMap did not answer for every part of this area, so this is not proof the place is missing. Look it up again in a minute, or add it by hand.' : 'OpenStreetMap has nothing with that name in this area. Try fewer letters, or another part of Freetown, or add the place by hand.'}
          </div>
        ) : (
          <div style={{ maxHeight: 280, overflow: 'auto', border: `1px solid ${t.border}`, borderRadius: 10, marginBottom: 10 }}>
            <Table head={['Found', 'Kind', 'Position', '']}>
              {found.map(f => (
                <Row key={f.key}>
                  <Cell><strong>{f.name}</strong></Cell>
                  <Cell>{f.category}</Cell>
                  <Cell mono>{f.latitude.toFixed(4)}, {f.longitude.toFixed(4)}</Cell>
                  <Cell>{f.alreadyThere ? <Pill>On the list</Pill> : <Button size="sm" tone="primary" disabled={adding === f.key} onClick={() => add(f)}>{adding === f.key ? 'Adding…' : 'Add'}</Button>}</Cell>
                </Row>
              ))}
            </Table>
          </div>
        )
      ) : null}
      {note && found ? <div style={{ marginBottom: 12 }}><ErrorNote message={note} /></div> : null}
      {credit && found && found.length > 0 ? <div style={{ fontSize: 12, color: t.textSubtle, marginBottom: 10 }}>{credit}</div> : null}
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions><Button tone="subtle" onClick={onClose}>Close</Button></Actions>
    </Modal>
  );
}
