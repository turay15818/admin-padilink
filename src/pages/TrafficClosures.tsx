/**
 * Closures and events — what staff know that no usual speed could.
 *
 * <p>A burst water main, a procession, a road shut for a funeral: these are published here with a start, an end and the
 * words people will read. A closure is a draft until it is published; a published one begins and ends by itself at its
 * times. "Closed" can make routes go around it; "slower" and "event" lower the speed by a percentage without closing.
 * People see a closure tagged as a closure, never as a measured speed.</p>
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, useToasts } from '../components/ui';
import { Select } from '../components/Select';
import { CLOSURE_KINDS, trafficApi, type ClosureRow, type Closures, type SaveClosure } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Toggle, err, toLocalInput, whenWords } from './trafficParts';

const PHASE: Record<ClosureRow['phase'], { word: string; tone: 'success' | 'info' | 'neutral' | 'warning' | 'danger' }> = {
  live: { word: 'Live now', tone: 'danger' },
  scheduled: { word: 'Scheduled', tone: 'info' },
  draft: { word: 'Draft', tone: 'warning' },
  ended: { word: 'Ended', tone: 'neutral' },
  cancelled: { word: 'Cancelled', tone: 'neutral' },
};

export function TrafficClosures({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [data, setData] = useState<Closures | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ClosureRow | 'new' | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  void identity;

  const load = useCallback(() => {
    trafficApi.closures().then(c => { setData(c); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load closures.')));
  }, []);
  useEffect(load, [load]);

  const act = (row: ClosureRow, action: 'publish' | 'end' | 'cancel') => {
    setActing(row.id);
    trafficApi.closureAction(row.id, action)
      .then(c => { setData(c); push(action === 'publish' ? 'Published.' : action === 'end' ? 'Ended.' : 'Cancelled.'); })
      .catch((caught: unknown) => push(err(caught, 'That did not work.'), 'error'))
      .finally(() => setActing(null));
  };

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader
        title="Closures and events"
        subtitle="Road works, burst mains, processions, funerals. Publish what you know and people see it on the map and in their journey times, tagged as a closure."
        action={<Button tone="primary" onClick={() => setEditing('new')}>New closure</Button>}
      />

      <WeekStrip rows={data.rows} />

      {data.rows.length === 0 ? (
        <Card><EmptyState icon="🚧" title="No closures" message="Nothing is published or planned. Add one when you hear of road works or an event." /></Card>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {data.rows.map(r => {
            const ph = PHASE[r.phase];
            return (
              <Card key={r.id} pad={0}>
                <div style={{ display: 'flex', gap: 16, padding: '14px 18px', alignItems: 'flex-start', flexWrap: 'wrap', opacity: r.phase === 'ended' || r.phase === 'cancelled' ? 0.7 : 1 }}>
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Pill tone={ph.tone}>{ph.word}</Pill>
                      <strong style={{ fontSize: 15, color: t.text }}>{r.title}</strong>
                    </div>
                    <div style={{ fontSize: 13.5, color: t.text, marginTop: 6 }}>
                      {r.segmentName} · {CLOSURE_KINDS[r.kind]}{r.kind !== 1 ? `, ${r.slowdownPercent}% slower` : r.affectsRouting ? ', routes go around' : ', routes still pass'}
                    </div>
                    <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 4 }}>{whenWords(r.startsAt)} to {whenWords(r.endsAt)}</div>
                    {r.publicMessage ? <div style={{ fontSize: 13, color: t.textMuted, marginTop: 6, lineHeight: 1.5 }}>People read: “{r.publicMessage}”</div> : null}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {r.phase === 'draft' ? <Button size="sm" tone="primary" disabled={acting === r.id} onClick={() => act(r, 'publish')}>Publish</Button> : null}
                    {r.phase === 'live' ? <Button size="sm" disabled={acting === r.id} onClick={() => act(r, 'end')}>End now</Button> : null}
                    {r.phase !== 'ended' && r.phase !== 'cancelled' ? <Button size="sm" onClick={() => setEditing(r)}>Edit</Button> : null}
                    {r.phase !== 'ended' && r.phase !== 'cancelled' ? <Button size="sm" tone="danger" disabled={acting === r.id} onClick={() => act(r, 'cancel')}>Cancel</Button> : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {editing ? (
        <ClosureDialog existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={(c, m) => { setData(c); push(m); }} />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

/** The next seven days, one cell each, saying how many closures touch that day. */
function WeekStrip({ rows }: { rows: ClosureRow[] }) {
  const { t } = useTheme();
  const days = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const from = new Date(start); from.setDate(start.getDate() + i);
      const to = new Date(from); to.setDate(from.getDate() + 1);
      const touching = rows.filter(r => (r.phase === 'live' || r.phase === 'scheduled') && new Date(r.startsAt) < to && new Date(r.endsAt) > from);
      return { from, touching };
    });
  }, [rows]);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, marginBottom: 16 }} aria-label="Closures over the next seven days">
      {days.map(d => (
        <div key={d.from.toISOString()} style={{
          background: d.touching.length ? t.dangerSoft : t.surface, border: `1px solid ${d.touching.length ? t.danger : t.border}`,
          borderRadius: 12, padding: '10px 10px 12px', minHeight: 70,
        }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: t.textSubtle, textTransform: 'uppercase', letterSpacing: 0.4 }}>
            {d.from.toLocaleDateString('en-GB', { weekday: 'short' })} {d.from.getDate()}
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: d.touching.length ? t.danger : t.textSubtle, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {d.touching.length || '—'}
          </div>
        </div>
      ))}
    </div>
  );
}

function ClosureDialog({ existing, onClose, onDone }: { existing: ClosureRow | null; onClose: () => void; onDone: (c: Closures, message: string) => void }) {
  const { t } = useTheme();
  const hourFromNow = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; };
  const [segmentId, setSegmentId] = useState<string | null>(existing?.segmentId ?? null);
  const [kind, setKind] = useState(existing?.kind ?? 1);
  const [slowdown, setSlowdown] = useState(String(existing?.slowdownPercent || 40));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [message, setMessage] = useState(existing?.publicMessage ?? '');
  const [starts, setStarts] = useState(toLocalInput((existing ? new Date(existing.startsAt) : hourFromNow()).toISOString()));
  const [ends, setEnds] = useState(toLocalInput((existing ? new Date(existing.endsAt) : new Date(hourFromNow().getTime() + 4 * 3600000)).toISOString()));
  const [routing, setRouting] = useState(existing?.affectsRouting ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = (publish: boolean) => {
    if (!segmentId) { setError('Pick the road this applies to.'); return; }
    setBusy(true); setError(null);
    const body: SaveClosure = {
      id: existing?.id ?? null, segmentId, kind, slowdownPercent: kind === 1 ? 0 : Number(slowdown) || 0, title: title.trim(),
      publicMessage: message.trim() || null, startsAt: new Date(starts).toISOString(), endsAt: new Date(ends).toISOString(),
      affectsRouting: kind === 1 ? routing : false, publish,
    };
    trafficApi.saveClosure(body)
      .then(c => { onDone(c, publish ? 'Published.' : 'Saved as a draft.'); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const alreadyLive = existing?.phase === 'live' || existing?.phase === 'scheduled';

  return (
    <Modal title={existing ? 'Edit closure' : 'New closure'} onClose={onClose} width={640}>
      <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <Field label="Road">
          <Select
            value={segmentId}
            onChange={setSegmentId}
            placeholder="Search a road"
            load={search => trafficApi.segments(search.trim() || null, null, false, 0).then(l => l.rows.map(r => ({ value: r.id, label: r.name, detail: r.area })))}
            options={existing ? [{ value: existing.segmentId, label: existing.segmentName }] : undefined}
          />
        </Field>
        <Field label="What is happening">
          <Select value={String(kind)} onChange={v => setKind(Number(v))} options={Object.entries(CLOSURE_KINDS).map(([value, label]) => ({ value, label }))} />
        </Field>
        <Field label="Title" hint="Short, in words people use."><Input value={title} onChange={setTitle} placeholder="Water main repair" /></Field>
        {kind !== 1 ? <Field label="How much slower (%)" hint="10 to 90."><Input value={slowdown} onChange={setSlowdown} type="number" /></Field> : <div />}
        <Field label="Starts"><Input value={starts} onChange={setStarts} type="datetime-local" /></Field>
        <Field label="Ends"><Input value={ends} onChange={setEnds} type="datetime-local" /></Field>
      </div>
      <Field label="Message people read" hint="One or two sentences. Never put a name, a phone number or a private address here.">
        <Textarea value={message} onChange={setMessage} rows={2} placeholder="Both lanes closed until 6pm. Use Wilberforce Street." />
      </Field>
      {kind === 1 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <Toggle on={routing} onChange={setRouting} label="Routes go around this road" />
          <span style={{ fontSize: 13, color: t.text }}>Journey routes go around this road while it is closed</span>
        </div>
      ) : null}
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        {!alreadyLive ? <Button disabled={busy || !title.trim()} onClick={() => save(false)}>Save draft</Button> : null}
        <Button tone="primary" disabled={busy || !title.trim()} onClick={() => save(true)}>{alreadyLive ? 'Save changes' : 'Publish'}</Button>
      </Actions>
    </Modal>
  );
}
