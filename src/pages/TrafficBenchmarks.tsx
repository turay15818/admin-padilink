/**
 * Journey checks — our journey times against a clock.
 *
 * <p>Nothing in this module knows how fast Freetown really moves until somebody times it. Staff add journeys they have
 * driven with a stopwatch (or looked up), and this page shows what we would have said for the same journey at the same
 * hour. A quiet-hour journey can also retune the free-flow speed of the roads it used, in one step, with a reason. A
 * busy-hour journey only measures: how crowded an hour is cannot be fixed from one trip.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, useToasts, fmtDateTime } from '../components/ui';
import { Select } from '../components/Select';
import { BENCHMARK_CONTEXT, trafficApi, type BenchmarkList, type BenchmarkRow, type BenchmarkVerdict } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, ReasonDialog, err, levelStyle } from './trafficParts';

const fmtSeconds = (s: number) => {
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m} min` : `${m} min ${r} s`;
};

const VERDICT: Record<BenchmarkVerdict, { word: string; level: number }> = {
  close: { word: 'Close', level: 1 },
  near: { word: 'Near', level: 2 },
  off: { word: 'Off', level: 4 },
  noroute: { word: 'No route', level: 0 },
};

function GapPill({ row }: { row: BenchmarkRow }) {
  const { t } = useTheme();
  const v = VERDICT[row.verdict];
  const s = levelStyle(t, v.level);
  const text = row.gapPercent === null ? 'No route joins them' : `${row.gapPercent > 0 ? '+' : ''}${row.gapPercent}% · ${v.word}`;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, background: s.bg, color: s.fg,
      border: `1px solid ${s.line}`, fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
    }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: s.fg }} />{text}
    </span>
  );
}

export function TrafficBenchmarks({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<BenchmarkList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<BenchmarkRow | 'new' | null>(null);
  const [matching, setMatching] = useState<BenchmarkRow | null>(null);
  const [removing, setRemoving] = useState<BenchmarkRow | null>(null);
  void identity;

  const load = useCallback(() => {
    trafficApi.benchmarks().then(v => { setList(v); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load the journey checks.')));
  }, []);
  useEffect(load, [load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  const close = list.rows.filter(r => r.verdict === 'close').length;
  const median = list.medianGapPercent;

  return (
    <>
      <PageHeader
        title="Journey checks"
        subtitle="Time a real journey, then see whether our time agrees. It is the only way to find out where the speeds are wrong, and it takes minutes."
        action={<Button tone="primary" onClick={() => setEditing('new')}>Add a journey</Button>}
      />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 16 }}>
        <Figure label="Journeys compared" value={list.compared} tone={list.compared < 4 ? 'warn' : undefined} note={list.compared < 4 ? 'Four or more is a fair picture' : undefined} />
        <Figure label="Within 15%" value={list.compared === 0 ? '—' : `${close} of ${list.compared}`} />
        <Figure
          label="Middle journey" value={median === null ? '—' : `${median > 0 ? '+' : ''}${median}%`}
          tone={median !== null && Math.abs(median) > 20 ? 'warn' : undefined}
          note={median === null ? undefined : median >= 0 ? 'We say longer than the clock' : 'We say shorter than the clock'}
        />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Where we stand</div>
        <p style={{ margin: '8px 0 0', fontSize: 13.5, color: t.textMuted, lineHeight: 1.65, maxWidth: 760 }}>{list.summary}</p>
      </Card>

      <Card pad={0}>
        {list.rows.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted, lineHeight: 1.7, maxWidth: 720 }}>
            Nothing here yet. Pick two places you know, drive or ride between them at a quiet hour with a stopwatch, and add the time. Then do the same at the busiest hour of the day.
          </div>
        ) : (
          <Table head={['Journey', 'The clock', 'Ours', 'Gap', 'Taken', '']}>
            {list.rows.map(r => (
              <Row key={r.id} onClick={() => setEditing(r)}>
                <Cell>
                  <strong>{r.fromName} to {r.toName}</strong>
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{r.via ? `Our route: ${r.via}` : 'No route joins these places'}</div>
                </Cell>
                <Cell>
                  <div style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtSeconds(r.referenceSeconds)}</div>
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{r.source}</div>
                </Cell>
                <Cell mono>{r.ourSeconds === null ? '—' : fmtSeconds(r.ourSeconds)}</Cell>
                <Cell><GapPill row={r} /></Cell>
                <Cell>
                  <div style={{ fontSize: 12.5 }}>{fmtDateTime(r.takenAt)}</div>
                  <div style={{ marginTop: 3 }}><Pill>{BENCHMARK_CONTEXT[r.context]}</Pill>{r.calibratedAt ? <span style={{ marginLeft: 6 }}><Pill tone="success">Speeds matched</Pill></span> : null}</div>
                </Cell>
                <Cell>
                  <span onClick={e => e.stopPropagation()} style={{ display: 'inline-flex', gap: 6 }}>
                    {r.context === 1 && r.verdict !== 'close' && r.verdict !== 'noroute'
                      ? <Button size="sm" tone="primary" onClick={() => setMatching(r)}>Match our speeds</Button> : null}
                    <Button size="sm" onClick={() => setRemoving(r)}>Remove</Button>
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      <Card style={{ marginTop: 16 }}>
        <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Taking a good time</div>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13.5, color: t.textMuted, lineHeight: 1.75, maxWidth: 760 }}>
          <li>Start the stopwatch when the wheels move and stop it at the place&apos;s junction, not at the door.</li>
          <li>Do one early in the morning or late at night for each pair (a quiet hour), and one at the worst hour of the day (a busy hour).</li>
          <li>A mapping service&apos;s time with no traffic data is a free-flow time. Enter it as a quiet hour and say so in the source. Never enter it as a busy hour.</li>
          <li>Matching speeds changes every road on the journey by the same amount. Do it from a clean quiet-hour trip, then check the other journeys that share those roads.</li>
        </ul>
      </Card>

      {editing ? <BenchmarkDialog existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={(l, m) => { setList(l); push(m); }} /> : null}

      {matching ? (
        <ReasonDialog
          title="Match our speeds to this clock" verb="Change the speeds"
          intro={(
            <>
              We say <strong>{fmtSeconds(matching.ourSeconds ?? 0)}</strong> and the clock says <strong>{fmtSeconds(matching.referenceSeconds)}</strong> for {matching.fromName} to {matching.toName}.
              This changes the free-flow speed of every road on our route by the same share, so we agree. It does not touch the usual speeds you typed.
            </>
          )}
          onClose={() => setMatching(null)}
          onSubmit={reason => trafficApi.calibrate(matching.id, reason).then(o => { setList(o.list); push(o.message); })}
        />
      ) : null}

      {removing ? (
        <ReasonDialog
          title="Remove this journey check" verb="Remove it" tone="danger"
          intro={`${removing.fromName} to ${removing.toName} stops counting towards how well we agree. Road speeds it already changed stay as they are.`}
          onClose={() => setRemoving(null)}
          onSubmit={() => trafficApi.removeBenchmark(removing.id).then(l => { setList(l); push('Removed.'); })}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

const SOURCES = ['Stopwatch', 'Mapping service, no traffic'];

/** Sierra Leone keeps GMT all year, and the roads are compared in GMT, so the form speaks GMT whatever the browser's clock says. */
function toGmt(iso: string | null): string {
  return (iso ? new Date(iso) : new Date()).toISOString().slice(0, 16);
}

function BenchmarkDialog({ existing, onClose, onDone }: { existing: BenchmarkRow | null; onClose: () => void; onDone: (list: BenchmarkList, message: string) => void }) {
  const { t } = useTheme();
  const [from, setFrom] = useState(existing?.fromKey ?? '');
  const [to, setTo] = useState(existing?.toKey ?? '');
  const [minutes, setMinutes] = useState(existing ? String(Math.floor(existing.referenceSeconds / 60)) : '');
  const [seconds, setSeconds] = useState(existing ? String(existing.referenceSeconds % 60) : '0');
  const [source, setSource] = useState(existing?.source ?? 'Stopwatch');
  const [context, setContext] = useState(existing?.context ?? 1);
  const [when, setWhen] = useState(toGmt(existing?.takenAt ?? null));
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = (Number(minutes) || 0) * 60 + (Number(seconds) || 0);
  const loadPlaces = (search: string) => trafficApi.places(search.trim() || null, null, 0, 30)
    .then(l => l.rows.map(r => ({ value: r.key, label: r.name, detail: r.kind === 2 ? r.area : 'Junction' })));

  const save = () => {
    setBusy(true); setError(null);
    trafficApi.saveBenchmark({
      id: existing?.id ?? null, fromKey: from, toKey: to, referenceSeconds: total, source: source.trim(), context,
      takenAt: new Date(`${when}:00Z`).toISOString(), note: note.trim() || null,
    })
      .then(l => { onDone(l, existing ? 'Saved.' : 'Added. Here is how we compare.'); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={existing ? 'Change this journey' : 'Add a journey'} onClose={onClose} width={600}>
      <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <Field label="From">
          <Select value={from || null} onChange={setFrom} placeholder="Search a place" load={loadPlaces}
            options={existing ? [{ value: existing.fromKey, label: existing.fromName }] : undefined} />
        </Field>
        <Field label="To">
          <Select value={to || null} onChange={setTo} placeholder="Search a place" load={loadPlaces}
            options={existing ? [{ value: existing.toKey, label: existing.toName }] : undefined} />
        </Field>
      </div>

      <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: '1fr 1fr' }}>
        <Field label="Minutes"><Input value={minutes} onChange={setMinutes} type="number" placeholder="12" /></Field>
        <Field label="Seconds"><Input value={seconds} onChange={setSeconds} type="number" placeholder="0" /></Field>
      </div>

      <Field label="Where the time came from" hint="Said plainly, so anyone reading this later knows how far to trust it.">
        <Input value={source} onChange={setSource} placeholder="Stopwatch, Kissy Road to Cline Town" />
      </Field>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '-4px 0 12px' }}>
        {SOURCES.map(s => (
          <button key={s} type="button" onClick={() => setSource(s)}
            style={{ padding: '4px 10px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.surfaceMuted, color: t.textMuted, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            {s}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <Field label="What kind of hour" hint={context === 1 ? 'Can be used to match our free-flow speeds.' : 'Only compares. Cannot change speeds.'}>
          <Select value={String(context)} onChange={v => setContext(Number(v))}
            options={[
              { value: '1', label: 'Quiet hour', detail: 'Early morning, late night, or a no-traffic time' },
              { value: '2', label: 'Busy hour', detail: 'The worst of the day' },
              { value: '3', label: 'Something else' },
            ]} />
        </Field>
        <Field label="When it was taken (GMT)" hint="Sierra Leone time. We compare at the same day and hour."><Input value={when} onChange={setWhen} type="datetime-local" /></Field>
      </div>
      <Field label="Note"><Input value={note} onChange={setNote} placeholder="Optional. Raining, a checkpoint, a funeral procession…" /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || !from || !to || total < 30 || source.trim().length < 3 || !when} onClick={save}>{busy ? 'Saving…' : existing ? 'Save' : 'Add and compare'}</Button>
      </Actions>
    </Modal>
  );
}
