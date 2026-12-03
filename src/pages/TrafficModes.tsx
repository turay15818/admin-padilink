/**
 * Ways to travel — private car, taxi, poda poda, keke, bike and walking.
 *
 * <p>A journey is timed for a car along the roads. This page says how each other way differs from a car on the same road:
 * how fast it goes, how much of a traffic jam it feels, how long you wait for it, how often it stops, how far it is worth
 * taking, and what it charges. The numbers that ship are reasoned guesses, and every app says "starting guess" beside a time
 * until somebody has looked at the row here and saved it with a reason. A fare is shown to the public only once it has been
 * typed in here: the console never invents a price.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, useToasts } from '../components/ui';
import { trafficApi, type ModeList, type ModeRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { err } from './trafficParts';

const text = (v: number | null) => (v === null ? '' : String(v));
const parse = (v: string): number | null => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function TrafficModes({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<ModeList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ModeRow | null>(null);
  void identity;

  const load = useCallback(() => {
    trafficApi.modes().then(v => { setList(v); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load the ways of travelling.')));
  }, []);
  useEffect(load, [load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  const unchecked = list.rows.filter(r => r.enabled && !r.reviewed && r.key !== 'car' && r.key !== 'walk').length;
  const money = (v: number | null) => (v === null ? '—' : `${list.currency} ${v}`);
  const fare = (r: ModeRow) => (r.farePerKm === null && r.fareBase === null ? 'None set' : `${money(r.fareBase)} + ${money(r.farePerKm)}/km`);

  return (
    <>
      <PageHeader
        title="Ways to travel"
        subtitle="How long a taxi, a poda poda, a keke, a bike or a walk takes, compared with a car on the same road, and what each charges. People see these beside every journey."
      />

      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 13.5, color: t.text, lineHeight: 1.65 }}>
          <strong>These numbers are a starting guess, not a measurement.</strong>{' '}
          {unchecked > 0
            ? `${unchecked} of the shared ways have not been checked yet, and the apps say so. `
            : 'Every shared way has been checked by staff. '}
          Ride a few real trips on the routes your riders use, compare, and change how fast each goes or how long people wait. Every change is saved with a reason.
          No fare is shown to the public until you type one in here.
        </div>
      </Card>

      <Card pad={0}>
        <Table head={['Way', 'Speed vs a car', 'Feels jams', 'Top speed', 'Waiting', 'Fare', 'Status']}>
          {list.rows.map(r => (
            <Row key={r.key} onClick={() => setEditing(r)}>
              <Cell>
                <strong>{r.name}</strong>{!r.enabled ? <span style={{ marginLeft: 8 }}><Pill tone="warning">Off</Pill></span> : null}
                <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2, maxWidth: 360, lineHeight: 1.45 }}>{r.short}</div>
              </Cell>
              <Cell mono>{Math.round(r.speedFactor * 100)}%</Cell>
              <Cell mono>{Math.round(r.congestionShare * 100)}%</Cell>
              <Cell mono>{r.maxKph} km/h</Cell>
              <Cell mono>{r.waitMinutes > 0 ? `${r.waitMinutes} min` : 'None'}</Cell>
              <Cell>{fare(r)}</Cell>
              <Cell>{r.reviewed ? <Pill tone="success">Checked</Pill> : <Pill tone="warning">Starting guess</Pill>}</Cell>
            </Row>
          ))}
        </Table>
      </Card>
      <div style={{ fontSize: 12, color: t.textSubtle, marginTop: 10, lineHeight: 1.6 }}>
        Walking is always timed along the shortest way, at walking pace, whatever the traffic is doing. Currency shown beside fares: {list.currency}.
        Change it in any row, under what it charges.
      </div>

      {editing ? <ModeDialog row={editing} currency={list.currency} onClose={() => setEditing(null)} onSaved={(next, name) => { setList(next); push(`${name} saved.`); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function ModeDialog({ row, currency, onClose, onSaved }: { row: ModeRow; currency: string; onClose: () => void; onSaved: (list: ModeList, name: string) => void }) {
  const walking = row.key === 'walk';
  const [short, setShort] = useState(row.short);
  const [speed, setSpeed] = useState(String(Math.round(row.speedFactor * 100)));
  const [jam, setJam] = useState(String(Math.round(row.congestionShare * 100)));
  const [top, setTop] = useState(String(row.maxKph));
  const [wait, setWait] = useState(String(row.waitMinutes));
  const [stops, setStops] = useState(String(row.stopSecondsPerKm));
  const [far, setFar] = useState(text(row.maxKm));
  const [onFoot, setOnFoot] = useState(row.accessOnFoot);
  const [fareBase, setFareBase] = useState(text(row.fareBase));
  const [farePerKm, setFarePerKm] = useState(text(row.farePerKm));
  const [fareMin, setFareMin] = useState(text(row.fareMin));
  const [fareNote, setFareNote] = useState(row.fareNote ?? '');
  const [enabled, setEnabled] = useState(row.enabled);
  const [label, setLabel] = useState(currency);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTheme();

  const save = () => {
    setBusy(true); setError(null);
    trafficApi.saveMode({
      key: row.key, short: short.trim(), speedFactor: (parse(speed) ?? 100) / 100, congestionShare: (parse(jam) ?? 100) / 100,
      maxKph: parse(top) ?? row.maxKph, waitMinutes: parse(wait) ?? 0, stopSecondsPerKm: Math.round(parse(stops) ?? 0), maxKm: parse(far),
      fareBase: parse(fareBase), farePerKm: parse(farePerKm), fareMin: parse(fareMin), fareNote: fareNote.trim() || null,
      enabled, reason: reason.trim(), accessOnFoot: onFoot, currency: label.trim() && label.trim() !== currency ? label.trim() : null,
    })
      .then(next => { onSaved(next, row.name); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const two = { display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' } as const;

  return (
    <Modal title={row.name} onClose={onClose} width={580}>
      <Field label="What it is" hint="One line, shown to people so they know what they would be choosing."><Input value={short} onChange={setShort} /></Field>

      <div style={{ fontSize: 12, fontWeight: 800, color: t.textSubtle, letterSpacing: 0.5, textTransform: 'uppercase', margin: '4px 0 8px' }}>How long it takes</div>
      <div style={two}>
        <Field label="Speed compared with a car (%)" hint="100 is as fast as a car on the same road. 80 is a fifth slower."><Input value={speed} onChange={setSpeed} type="number" disabled={walking} /></Field>
        <Field label="Top speed (km/h)" hint={walking ? 'Walking pace, between 2 and 8.' : 'It never goes faster than this, whatever the road allows.'}><Input value={top} onChange={setTop} type="number" /></Field>
        <Field label="How much of a jam it feels (%)" hint="100 sits in the queue like a car. A bike that slips between cars might feel 35. Walking feels none."><Input value={jam} onChange={setJam} type="number" disabled={walking} /></Field>
        <Field label="Waiting before it moves (minutes)" hint="Finding a taxi, or waiting for a poda poda to fill. Zero for your own car."><Input value={wait} onChange={setWait} type="number" /></Field>
        <Field label="Stopping (seconds for every km)" hint="A poda poda stops for passengers; a taxi mostly does not."><Input value={stops} onChange={setStops} type="number" disabled={walking} /></Field>
        <Field label="Longest trip worth taking (km)" hint="Leave empty for no limit. Over this, the apps say it is too far instead of giving a time."><Input value={far} onChange={setFar} type="number" /></Field>
      </div>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: t.text, lineHeight: 1.5, marginBottom: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={onFoot} disabled={walking} onChange={e => setOnFoot(e.target.checked)} style={{ marginTop: 3 }} />
        <span>People walk to the road to catch it, and walk from it. Otherwise it comes to the door.</span>
      </label>

      <div style={{ fontSize: 12, fontWeight: 800, color: t.textSubtle, letterSpacing: 0.5, textTransform: 'uppercase', margin: '4px 0 8px' }}>What it charges ({label || currency})</div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr 1fr' }}>
        <Field label="Starting charge"><Input value={fareBase} onChange={setFareBase} type="number" /></Field>
        <Field label="For each km"><Input value={farePerKm} onChange={setFarePerKm} type="number" /></Field>
        <Field label="At least"><Input value={fareMin} onChange={setFareMin} type="number" /></Field>
      </div>
      <Field label="Currency label" hint="Printed before every fare, for all ways of travelling: Le, NLe."><Input value={label} onChange={setLabel} /></Field>
      <Field label="What to tell people about the fare" hint="For example: Fixed by the union. Or: Agree the fare with the driver first. Leave all the amounts empty to show no fare at all.">
        <Input value={fareNote} onChange={setFareNote} />
      </Field>

      <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, color: t.text, marginBottom: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
        <span>Offer this way of travelling</span>
      </label>

      <Field label="Why" hint="Kept in the audit log with what changed. Say what you checked: which trips, which hour."><Input value={reason} onChange={setReason} placeholder="Rode Wilberforce to Congo Cross on a weekday morning, 22 minutes" /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || reason.trim().length < 3} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
