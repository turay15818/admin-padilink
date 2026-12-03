/**
 * Import roads and named places from OpenStreetMap.
 *
 * <p>Staff choose an area; the API asks OpenStreetMap for its roads there and for every named community, school, market,
 * hospital and so on, and answers with a preview, which writes nothing: how many roads were found, how many are new, how
 * many places people could choose. Only the second button, with a reason, adds them. Imported roads have no usual speeds of
 * their own, so they start from a guess and show as "needs a look" on the roads page until somebody sets them.
 * OpenStreetMap asks to be credited; the public map says so whenever imported roads are on it.</p>
 *
 * <p>The public OpenStreetMap servers are volunteer-run and are often busy. The API tries several and tries each twice,
 * and when none answers it says so: wait a few minutes, or pick a smaller area, which is much kinder to them.</p>
 */
import { useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Cell, ErrorNote, Field, Input, Loading, Modal, Pill, Row, Table } from '../components/ui';
import { Select } from '../components/Select';
import { trafficApi, type OsmArea, type OsmAreaPick, type OsmImportResult, type OsmPreview, type OsmStatus } from '../api/traffic';
import { Figure, err } from './trafficParts';

const CUSTOM = '__box__';

export function TrafficImport({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [status, setStatus] = useState<OsmStatus | null>(null);
  const [area, setArea] = useState<string>('');
  const [box, setBox] = useState({ south: '', west: '', north: '', east: '', label: '' });
  const [local, setLocal] = useState(false);
  const [streets, setStreets] = useState(false);
  const [preview, setPreview] = useState<OsmPreview | null>(null);
  const [result, setResult] = useState<OsmImportResult | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    trafficApi.osmStatus().then(setStatus).catch((caught: unknown) => setError(err(caught, 'Could not load the areas.')));
  }, []);

  if (!status) return <Modal title="Import roads from OpenStreetMap" onClose={onClose} width={560}>{error ? <ErrorNote message={error} /> : <Loading />}</Modal>;

  const custom = area === CUSTOM;
  const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const pick: OsmAreaPick = custom
    ? { areaKey: null, south: num(box.south), west: num(box.west), north: num(box.north), east: num(box.east), label: box.label.trim() || null, includeLocal: local || streets, includeStreets: streets }
    : { areaKey: area || null, south: null, west: null, north: null, east: null, label: null, includeLocal: local || streets, includeStreets: streets };
  const ready = custom
    ? [pick.south, pick.west, pick.north, pick.east].every(v => v !== null) && box.label.trim().length >= 2
    : area !== '';

  const look = () => {
    setBusy(true); setError(null); setPreview(null);
    trafficApi.osmPreview(pick)
      .then(setPreview)
      .catch((caught: unknown) => setError(err(caught, 'OpenStreetMap could not be reached. Try again in a few minutes.')))
      .finally(() => setBusy(false));
  };
  const add = () => {
    if (!preview) return;
    setBusy(true); setError(null);
    trafficApi.osmImport(pick, preview.token, reason.trim())
      .then(r => { setResult(r); onDone(r.message); })
      .catch((caught: unknown) => setError(err(caught, 'The import did not complete.')))
      .finally(() => setBusy(false));
  };

  if (result) {
    return (
      <Modal title="Roads imported" onClose={onClose} width={520}>
        <div style={{ fontSize: 14, color: t.text, lineHeight: 1.6, marginBottom: 10 }}>{result.message}</div>
        <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 14 }}>
          {result.destinationsNamed > 0 ? `${result.destinationsNamed} named places can now be chosen as a start or an end of a journey. Communities, hospitals and markets appear in the pickers at once; schools, clinics and the rest are found when someone types their name. Check the Places page and rename any that people call something else. ` : 'No named places were added. If the area has communities that OpenStreetMap does not name, add them on the Places page. '}
          The roads start from a guess at their usual speeds. They appear under &quot;Needs a look&quot; until you set the busiest ones.
        </div>
        <Actions><Button tone="primary" onClick={onClose}>Done</Button></Actions>
      </Modal>
    );
  }

  return (
    <Modal title="Import roads from OpenStreetMap" onClose={onClose} width={620}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        Pick an area. The console asks OpenStreetMap for its roads and for every named community, school, market and hospital there, and shows what it found before anything is added. Anything already on the map is left alone. A neighbourhood at a time is quicker and kinder to OpenStreetMap than a whole city.
      </div>

      <Field label="Area">
        <Select
          value={area || null} onChange={v => { setArea(v); setPreview(null); }} placeholder="Choose an area"
          options={[
            ...status.areas.map((a: OsmArea) => ({ value: a.key, label: a.name })),
            { value: CUSTOM, label: 'Another area (draw a box)', detail: 'Give all four sides; at most one degree across' },
          ]}
        />
      </Field>

      {custom ? (
        <>
          <Field label="Name for this area"><Input value={box.label} onChange={v => { setBox({ ...box, label: v }); setPreview(null); }} placeholder="For example, Waterloo" /></Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="South (latitude)"><Input value={box.south} onChange={v => { setBox({ ...box, south: v }); setPreview(null); }} type="number" /></Field>
            <Field label="North (latitude)"><Input value={box.north} onChange={v => { setBox({ ...box, north: v }); setPreview(null); }} type="number" /></Field>
            <Field label="West (longitude)"><Input value={box.west} onChange={v => { setBox({ ...box, west: v }); setPreview(null); }} type="number" /></Field>
            <Field label="East (longitude)"><Input value={box.east} onChange={v => { setBox({ ...box, east: v }); setPreview(null); }} type="number" /></Field>
          </div>
        </>
      ) : null}

      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: t.text, lineHeight: 1.5, marginBottom: 10, cursor: 'pointer' }}>
        <input type="checkbox" checked={local || streets} disabled={streets} onChange={e => { setLocal(e.target.checked); setPreview(null); }} style={{ marginTop: 3 }} />
        <span>Also bring in the smaller roads that connect them (marked as secondary roads).</span>
      </label>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: t.text, lineHeight: 1.5, marginBottom: 14, cursor: 'pointer' }}>
        <input type="checkbox" checked={streets} onChange={e => { setStreets(e.target.checked); setPreview(null); }} style={{ marginTop: 3 }} />
        <span>
          <strong>Streets inside neighbourhoods</strong> too, so a journey can start at a house in a community like Old School. This is a lot of roads:
          use it for one neighbourhood at a time.
        </span>
      </label>

      <div style={{ marginBottom: 14 }}>
        <Button tone={preview ? 'ghost' : 'primary'} disabled={busy || !ready} onClick={look}>{busy && !preview ? 'Asking OpenStreetMap…' : preview ? 'Look again' : 'Look at what is there'}</Button>
      </div>

      {preview ? (
        <div style={{ borderTop: `1px solid ${t.border}`, paddingTop: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: t.text, marginBottom: 10 }}>{preview.label}</div>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', marginBottom: 12 }}>
            <Figure label="Would be added" value={preview.segmentsNew} note={`${preview.kmNew.toFixed(1)} km`} />
            <Figure label="Already there" value={preview.segmentsExisting} />
            <Figure label="New junctions" value={preview.placesNew} />
            <Figure label="With a name" value={`${preview.namedPercent}%`} tone={preview.namedPercent < 50 ? 'warn' : undefined} />
            <Figure label="New named places" value={preview.destinationsFound} tone={preview.destinationsFound === 0 ? 'warn' : undefined} note="Communities, schools, markets, hospitals" />
          </div>
          {preview.destinationSample && preview.destinationSample.length > 0 ? (
            <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
              <strong style={{ color: t.text }}>Places found:</strong> {preview.destinationSample.join(', ')}
              {preview.destinationsFound > preview.destinationSample.length ? ` and ${preview.destinationsFound - preview.destinationSample.length} more` : ''}.
              Crossings stay junctions that only the router uses.
            </div>
          ) : null}
          {preview.warning ? <div style={{ marginBottom: 12 }}><ErrorNote message={preview.warning} /></div> : null}
          {preview.tooMany ? (
            <div style={{ marginBottom: 12 }}><ErrorNote message={`That is more than ${status.maxSegments} roads. Choose a smaller area.`} /></div>
          ) : null}
          {preview.sample.length > 0 ? (
            <div style={{ maxHeight: 190, overflow: 'auto', marginBottom: 12, border: `1px solid ${t.border}`, borderRadius: 10 }}>
              <Table head={['Longest roads found', 'Kind', 'Length', '']}>
                {preview.sample.map((s, i) => (
                  <Row key={`${s.name}-${i}`}>
                    <Cell>{s.name}</Cell>
                    <Cell>{s.kind}</Cell>
                    <Cell mono>{(s.meters / 1000).toFixed(1)} km</Cell>
                    <Cell>{s.isNew ? <Pill tone="success">New</Pill> : <Pill>On the map</Pill>}</Cell>
                  </Row>
                ))}
              </Table>
            </div>
          ) : null}
          <div style={{ fontSize: 12, color: t.textSubtle, marginBottom: 12 }}>{preview.credit}</div>

          {(preview.segmentsNew > 0 || preview.destinationsFound > 0) && !preview.tooMany ? (
            <>
              <Field label="Why" hint="Kept with the import in the audit log.">
                <Input value={reason} onChange={setReason} placeholder="Say it in a sentence." />
              </Field>
              <Actions>
                <Button tone="subtle" onClick={onClose}>Cancel</Button>
                <Button tone="primary" disabled={busy || reason.trim().length < 3} onClick={add}>{busy ? 'Adding…' : preview.segmentsNew > 0 ? `Add ${preview.segmentsNew} roads and ${preview.destinationsFound} places` : `Add ${preview.destinationsFound} places`}</Button>
              </Actions>
            </>
          ) : (
            <Actions><Button tone="subtle" onClick={onClose}>Close</Button></Actions>
          )}
        </div>
      ) : (
        <Actions><Button tone="subtle" onClick={onClose}>Cancel</Button></Actions>
      )}
      {error ? <div style={{ marginTop: 12 }}><ErrorNote message={error} /></div> : null}
    </Modal>
  );
}
