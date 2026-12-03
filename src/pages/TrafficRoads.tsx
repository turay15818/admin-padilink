/**
 * Roads and usual speeds — the network the whole module stands on.
 *
 * <p>A road joins two places and has four speeds that define it: free-flow (a clear day), "counts as slow below",
 * "counts as stopped below", and the legal limit. Beside those sits a week of usual speeds, one for each hour of each day,
 * which is what a road does when nobody has reported anything. New roads start from a rush-hour-shaped guess; the first
 * job on a real network is to overwrite the guess on the busiest roads, and the table says which roads still have one.</p>
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, useToasts,
} from '../components/ui';
import { Select } from '../components/Select';
import { Pagination } from '../components/Pagination';
import {
  DAYS, ROAD_CLASSES, trafficApi, type PlaceRow, type SaveSegment, type SegmentDetail, type SegmentList, type SegmentRow,
} from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { BasisTag, LevelPill, err } from './trafficParts';
import { TrafficImport } from './TrafficImport';
import { PlaceDialog } from './TrafficPlaces';

const PAGE = 25;

export function TrafficRoads({ identity, startImporting = false }: { identity: AdminIdentity; startImporting?: boolean }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<SegmentList | null>(null);
  const [places, setPlaces] = useState<PlaceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [needsLook, setNeedsLook] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<SegmentRow | 'new' | null>(null);
  const [placing, setPlacing] = useState(false);
  const [importing, setImporting] = useState(startImporting);
  void identity;

  const load = useCallback(() => {
    trafficApi.segments(query.trim() || null, area || null, needsLook, page - 1)
      .then(v => { setList(v); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the roads.')));
  }, [query, area, needsLook, page]);
  useEffect(() => { const handle = window.setTimeout(load, 180); return () => window.clearTimeout(handle); }, [load]);
  const loadPlaces = useCallback(() => { trafficApi.places(null, null, 0, 3000).then(v => setPlaces(v.rows)).catch(() => undefined); }, []);
  useEffect(loadPlaces, [loadPlaces]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  return (
    <>
      <PageHeader
        title="Roads and speeds"
        subtitle="Every road the map and the journey times know about, and what each one usually does at every hour. Set the usual speeds for the busiest roads first: until you do, they start from a rush-hour-shaped guess."
        action={(
          <div style={{ display: 'flex', gap: 8 }}>
            <Button onClick={() => setImporting(true)}>Import from OpenStreetMap</Button>
            <Button onClick={() => setPlacing(true)}>Add a place</Button>
            <Button tone="primary" onClick={() => setEditing('new')} disabled={places.length < 2}>Add a road</Button>
          </div>
        )}
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ width: 260 }}><Input value={query} onChange={v => { setQuery(v); setPage(1); }} placeholder="Search a road" /></div>
        <div style={{ width: 200 }}>
          <Select value={area || null} onChange={v => { setArea(v); setPage(1); }} placeholder="Every area" clearable clearLabel="Every area"
            options={list.areas.map(a => ({ value: a, label: a }))} />
        </div>
        <button
          type="button" aria-pressed={needsLook} onClick={() => { setNeedsLook(!needsLook); setPage(1); }}
          style={{
            padding: '9px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
            border: `1px solid ${needsLook ? t.warning : t.borderStrong}`, background: needsLook ? t.warningSoft : t.surface,
            color: needsLook ? t.warning : t.text,
          }}
        >
          Needs a look
        </button>
        <span style={{ fontSize: 12.5, color: t.textMuted }}>{list.total} {list.total === 1 ? 'road' : 'roads'}</span>
      </div>

      <Card pad={0}>
        {list.rows.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted, lineHeight: 1.6 }}>
            {list.total === 0 && !query && !area && !needsLook
              ? 'No roads yet. Import the main roads from OpenStreetMap, load the sample network from the Traffic overview, or add a place and a road.'
              : 'Nothing matches.'}
          </div>
        ) : (
          <Table head={['Road', 'Class', 'Limit', 'Free flow', 'Usual now', 'Now', 'Based on', 'Look']}>
            {list.rows.map(r => (
              <Row key={r.id} onClick={() => setEditing(r)}>
                <Cell>
                  <strong>{r.name}</strong>{r.isSample ? <span style={{ marginLeft: 8 }}><Pill>Sample</Pill></span> : null}
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{r.area || 'No area'} · {(r.lengthMeters / 1000).toFixed(1)} km</div>
                </Cell>
                <Cell>{ROAD_CLASSES[r.roadClass] ?? r.roadClass}</Cell>
                <Cell mono>{r.speedLimitKph}</Cell>
                <Cell mono>{r.freeFlowKph}</Cell>
                <Cell mono>{r.usualNowKph.toFixed(0)}</Cell>
                <Cell><LevelPill level={r.level}>{r.nowKph.toFixed(0)} km/h</LevelPill></Cell>
                <Cell><BasisTag basis={r.basis} /></Cell>
                <Cell>{r.look ? <Pill tone="warning">{r.look}</Pill> : <span style={{ color: t.textSubtle }}>—</span>}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {list.total > PAGE ? <Pagination pageIndex={page} pageSize={PAGE} totalCount={list.total} onPage={setPage} noun="road" /> : null}

      {editing ? (
        <RoadDialog
          existing={editing === 'new' ? null : editing} places={places}
          onClose={() => setEditing(null)}
          onDone={m => { push(m); load(); }}
        />
      ) : null}
      {importing ? <TrafficImport onClose={() => setImporting(false)} onDone={m => { push(m); load(); loadPlaces(); }} /> : null}
      {placing ? <PlaceDialog onClose={() => setPlacing(false)} onDone={m => { push(m); loadPlaces(); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

/* ---------------------------------------------------------------- a road */

const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? 0 : Number(v));

function RoadDialog({ existing, places, onClose, onDone }: {
  existing: SegmentRow | null; places: PlaceRow[]; onClose: () => void; onDone: (message: string) => void;
}) {
  const { t } = useTheme();
  const [detail, setDetail] = useState<SegmentDetail | null>(null);
  const [form, setForm] = useState({
    key: existing?.key ?? '', name: existing?.name ?? '', area: existing?.area ?? '', roadClass: existing?.roadClass ?? 1,
    fromKey: existing?.fromKey ?? '', toKey: existing?.toKey ?? '', length: String(existing?.lengthMeters ?? ''),
    limit: String(existing?.speedLimitKph ?? 40), free: String(existing?.freeFlowKph ?? 32),
    slow: String(existing?.slowBelowKph ?? 16), stopped: String(existing?.stoppedBelowKph ?? 7), note: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    if (!existing) return;
    trafficApi.segment(existing.id).then(d => { setDetail(d); set('note', d.note ?? ''); }).catch((caught: unknown) => setError(err(caught, 'Could not load the road.')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const save = () => {
    setBusy(true); setError(null);
    const body: SaveSegment = {
      id: existing?.id ?? null, key: form.key.trim(), name: form.name.trim(), area: form.area.trim(), roadClass: form.roadClass,
      fromKey: form.fromKey, toKey: form.toKey, lengthMeters: num(form.length), speedLimitKph: num(form.limit), freeFlowKph: num(form.free),
      slowBelowKph: num(form.slow), stoppedBelowKph: num(form.stopped), note: form.note.trim() || null, reason: null,
    };
    trafficApi.saveSegment(body)
      .then(d => { onDone(existing ? `${d.segment.name} saved.` : `${d.segment.name} added.`); if (existing) setDetail(d); else onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const placeOptions = places.map(p => ({ value: p.key, label: p.name, detail: p.area }));

  return (
    <Modal title={existing ? existing.name : 'Add a road'} onClose={onClose} width={780}>
      <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Field label="Name" hint="As people say it."><Input value={form.name} onChange={v => set('name', v)} autoFocus={!existing} placeholder="Wilkinson Road" /></Field>
        <Field label="Key" hint="Lower-case, no spaces. Never shown to people."><Input value={form.key} onChange={v => set('key', v.toLowerCase())} placeholder="wilkinson-road-a" /></Field>
        <Field label="Area"><Input value={form.area} onChange={v => set('area', v)} placeholder="West" /></Field>
        <Field label="Kind of road">
          <Select value={String(form.roadClass)} onChange={v => set('roadClass', Number(v))}
            options={Object.entries(ROAD_CLASSES).map(([value, label]) => ({ value, label }))} />
        </Field>
        <Field label="From"><Select value={form.fromKey || null} onChange={v => set('fromKey', v)} placeholder="Pick a place" options={placeOptions} /></Field>
        <Field label="To"><Select value={form.toKey || null} onChange={v => set('toKey', v)} placeholder="Pick a place" options={placeOptions} /></Field>
        <Field label="Length (metres)"><Input value={form.length} onChange={v => set('length', v)} type="number" /></Field>
        <Field label="Speed limit (km/h)"><Input value={form.limit} onChange={v => set('limit', v)} type="number" /></Field>
        <Field label="Free flow (km/h)" hint="What traffic really does on a clear day."><Input value={form.free} onChange={v => set('free', v)} type="number" /></Field>
        <Field label="Counts as slow below"><Input value={form.slow} onChange={v => set('slow', v)} type="number" /></Field>
        <Field label="Counts as stopped below"><Input value={form.stopped} onChange={v => set('stopped', v)} type="number" /></Field>
        <Field label="Note for staff"><Input value={form.note} onChange={v => set('note', v)} placeholder="Optional" /></Field>
      </div>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        {existing ? <Button tone="danger" onClick={() => setRemoving(true)}>Remove road</Button> : null}
        <span style={{ flex: 1 }} />
        <Button tone="subtle" onClick={onClose}>{existing ? 'Close' : 'Cancel'}</Button>
        <Button tone="primary" disabled={busy || !form.name.trim() || !form.key.trim() || !form.fromKey || !form.toKey} onClick={save}>
          {busy ? 'Saving…' : existing ? 'Save details' : 'Add road'}
        </Button>
      </Actions>

      {existing && detail ? (
        <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${t.border}` }}>
          <UsualEditor detail={detail} onSaved={d => { setDetail(d); onDone('Usual speeds saved.'); }} />
        </div>
      ) : null}

      {removing && existing ? (
        <Modal title={`Remove ${existing.name}`} onClose={() => setRemoving(false)} width={460}>
          <p style={{ margin: '0 0 14px', fontSize: 13.5, color: t.textMuted, lineHeight: 1.6 }}>
            The road leaves the map and journey times stop using it. Reports waiting on it fade. A road with a live closure cannot be removed: cancel the closure first.
          </p>
          <Actions>
            <Button tone="subtle" onClick={() => setRemoving(false)}>Keep it</Button>
            <Button tone="danger" onClick={() => trafficApi.removeSegment(existing.id).then(() => { onDone('Road removed.'); onClose(); }).catch((caught: unknown) => { setRemoving(false); setError(err(caught, 'That did not work.')); })}>Remove</Button>
          </Actions>
        </Modal>
      ) : null}
    </Modal>
  );
}

/* ---------------------------------------------------------------- usual speeds */

const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [0, 6];

function UsualEditor({ detail, onSaved }: { detail: SegmentDetail; onSaved: (d: SegmentDetail) => void }) {
  const { t } = useTheme();
  const [view, setView] = useState(1);
  const [hours, setHours] = useState<string[]>(() => detail.usual[1].map(v => String(v)));
  const [apply, setApply] = useState<number[]>([1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ceiling = Math.round(detail.segment.speedLimitKph * 1.2);
  const free = detail.segment.freeFlowKph;

  const pick = (day: number) => { setView(day); setHours(detail.usual[day].map(v => String(v))); setApply([day]); };
  const bars = useMemo(() => hours.map(h => Math.min(1, Math.max(0, num(h)) / Math.max(1, free))), [hours, free]);
  const toggle = (day: number) => setApply(a => (a.includes(day) ? a.filter(d => d !== day) : [...a, day]));

  const save = () => {
    setBusy(true); setError(null);
    trafficApi.saveUsual(detail.segment.id, apply, hours.map(num), null)
      .then(onSaved).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: t.text }}>Usual speed by hour</div>
        <div style={{ fontSize: 12.5, color: t.textMuted }}>
          {detail.segment.look === 'No usual speeds set' ? 'None set yet; the map is using a starting guess.' : detail.learnedFromWeeks > 0 ? `Learned from ${detail.learnedFromWeeks} weeks of data.` : 'Typed in by staff, or still the starting guess. Overwrite any hour.'}
        </div>
      </div>

      <div role="tablist" aria-label="Day to view" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '12px 0' }}>
        {DAYS.map((d, i) => (
          <button key={d} role="tab" aria-selected={view === i} type="button" onClick={() => pick(i)}
            style={{
              padding: '6px 12px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
              border: `1px solid ${view === i ? t.brand : t.borderStrong}`, background: view === i ? t.brandSoft : t.surface, color: view === i ? t.brand : t.text,
            }}>
            {d.slice(0, 3)}
          </button>
        ))}
      </div>

      <div aria-hidden style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 90, padding: '0 2px' }}>
        {bars.map((v, h) => {
          const slow = num(hours[h]) < detail.segment.slowBelowKph;
          return <div key={h} style={{ flex: 1, height: `${Math.max(4, v * 100)}%`, borderRadius: '4px 4px 0 0', background: slow ? t.accent : t.series[0], opacity: 0.9 }} />;
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 5, marginTop: 8 }}>
        {hours.map((h, i) => (
          <label key={i} style={{ display: 'block' }}>
            <span style={{ display: 'block', fontSize: 10.5, color: t.textSubtle, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{String(i).padStart(2, '0')}</span>
            <input
              value={h} inputMode="decimal" aria-label={`Speed at ${String(i).padStart(2, '0')}:00`}
              onChange={e => setHours(list => list.map((x, j) => (j === i ? e.target.value : x)))}
              style={{
                width: '100%', boxSizing: 'border-box', padding: '6px 2px', textAlign: 'center', borderRadius: 7, fontSize: 12.5, fontFamily: 'inherit',
                border: `1px solid ${t.borderStrong}`, background: t.surfaceMuted, color: t.text,
              }}
            />
          </label>
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: t.textSubtle, marginTop: 6 }}>km/h, between 1 and {ceiling}. Orange bars are below this road's “slow” line.</div>

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: t.text, marginBottom: 6 }}>Write these speeds to</div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {DAYS.map((d, i) => (
            <label key={d} style={{ display: 'inline-flex', gap: 5, alignItems: 'center', fontSize: 13, color: t.text, cursor: 'pointer' }}>
              <input type="checkbox" checked={apply.includes(i)} onChange={() => toggle(i)} /> {d.slice(0, 3)}
            </label>
          ))}
          <Button size="sm" tone="subtle" onClick={() => setApply(WEEKDAYS)}>Weekdays</Button>
          <Button size="sm" tone="subtle" onClick={() => setApply(WEEKEND)}>Weekend</Button>
          <Button size="sm" tone="subtle" onClick={() => setApply([0, 1, 2, 3, 4, 5, 6])}>Every day</Button>
        </div>
      </div>
      {error ? <div style={{ marginTop: 12 }}><ErrorNote message={error} /></div> : null}
      <div style={{ marginTop: 14 }}>
        <Actions><Button tone="primary" disabled={busy || apply.length === 0} onClick={save}>{busy ? 'Saving…' : 'Save usual speeds'}</Button></Actions>
      </div>
    </div>
  );
}
