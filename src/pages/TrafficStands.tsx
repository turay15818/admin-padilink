/**
 * Stands and stops — where people are pointed when they need a bike, a keke, a taxi or a poda poda.
 *
 * <p>Nothing here is worked out. A stand is on the public list because a person at PadiLink typed it in, and it says whether
 * anyone has checked it. Hiding a stand takes it off the public list without deleting it; removing one is kept with its reason.
 * Every change is on the traffic audit chain.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Textarea, Toasts, useToasts } from '../components/ui';
import { Pagination } from '../components/Pagination';
import { trafficApi, type PointList, type PointRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, err } from './trafficParts';

const PAGE = 30;
const KINDS: { flag: number; label: string }[] = [{ flag: 1, label: 'Bike' }, { flag: 2, label: 'Keke' }, { flag: 4, label: 'Taxi' }, { flag: 8, label: 'Poda poda' }];
const kindsText = (mask: number) => KINDS.filter(k => (mask & k.flag) !== 0).map(k => k.label).join(', ');
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : null);

export function TrafficStands({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [list, setList] = useState<PointList | null>(null);
  const [query, setQuery] = useState('');
  const [onlyUnchecked, setOnlyUnchecked] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PointRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<PointRow | null>(null);
  void identity;

  const load = useCallback(() => {
    trafficApi.points(query.trim() || null, onlyUnchecked, page - 1)
      .then(v => { setList(v); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the stands.')));
  }, [query, onlyUnchecked, page]);
  useEffect(() => { const handle = window.setTimeout(load, 180); return () => window.clearTimeout(handle); }, [load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;

  return (
    <>
      <PageHeader
        title="Stands and stops"
        subtitle="Where people find a bike, a keke, a taxi or a poda poda. A stand is shown to the public only because someone here entered it. Say whether it has been checked."
        action={<Button tone="primary" onClick={() => setEditing('new')}>Add a stand</Button>}
      />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 16 }}>
        <Figure label="Stands entered" value={list.total} tone={list.total === 0 ? 'warn' : undefined}
          note={list.total === 0 ? 'People see an empty list until you add some' : 'Counting the ones this search shows'} />
        <Figure label="Not checked yet" value={list.unchecked} tone={list.unchecked > 0 ? 'warn' : undefined}
          note={list.unchecked > 0 ? 'People are told these have not been confirmed' : 'Every stand has been confirmed by a person'} />
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <button
          type="button" aria-pressed={onlyUnchecked} onClick={() => { setOnlyUnchecked(v => !v); setPage(1); }}
          style={{
            padding: '9px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
            border: `1px solid ${onlyUnchecked ? t.brand : t.borderStrong}`, background: onlyUnchecked ? t.brandSoft : t.surface, color: onlyUnchecked ? t.brand : t.text,
          }}
        >Only not checked</button>
        <div style={{ width: 260 }}><Input value={query} onChange={v => { setQuery(v); setPage(1); }} placeholder="Search by name or area" /></div>
      </div>

      <Card pad={0}>
        {list.rows.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted, lineHeight: 1.6 }}>
            {query || onlyUnchecked ? 'Nothing matches.' : 'No stands yet. Add the ones you know: the keke stand at the junction, the taxi rank, the poda poda stop. Stand there, read the position off your phone, and say who confirmed it.'}
          </div>
        ) : (
          <Table head={['Stand', 'Found here', 'Checked', 'Shown', '']}>
            {list.rows.map(r => (
              <Row key={r.id} onClick={() => setEditing(r)}>
                <Cell>
                  <strong>{r.name}</strong>{r.isSample ? <span style={{ marginLeft: 8 }}><Pill>Sample</Pill></span> : null}
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{r.area}</div>
                </Cell>
                <Cell>{kindsText(r.kinds)}</Cell>
                <Cell>{r.checkedAt ? <span>{when(r.checkedAt)}<div style={{ fontSize: 12, color: t.textMuted }}>{r.checkedBy}</div></span> : <Pill tone="warning">Not checked yet</Pill>}</Cell>
                <Cell>{r.published ? <Pill tone="success">Shown</Pill> : <Pill>Hidden</Pill>}</Cell>
                <Cell>
                  <span onClick={e => e.stopPropagation()}><Button size="sm" onClick={() => setRemoving(r)}>Remove</Button></span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {list.total > PAGE ? <Pagination pageIndex={page} pageSize={PAGE} totalCount={list.total} onPage={setPage} noun="stand" /> : null}

      {editing ? <StandDialog existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={m => { push(m); load(); }} /> : null}
      {removing ? <RemoveDialog row={removing} onClose={() => setRemoving(null)} onDone={m => { push(m); load(); }} /> : null}
      <Toasts toasts={toasts} />
    </>
  );
}

const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? NaN : Number(v));

function StandDialog({ existing, onClose, onDone }: { existing: PointRow | null; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useTheme();
  const [name, setName] = useState(existing?.name ?? '');
  const [area, setArea] = useState(existing?.area ?? '');
  const [lat, setLat] = useState(existing ? String(existing.latitude) : '');
  const [lng, setLng] = useState(existing ? String(existing.longitude) : '');
  const [kinds, setKinds] = useState(existing?.kinds ?? 0);
  const [hours, setHours] = useState(existing?.hours ?? '');
  const [fare, setFare] = useState(existing?.fareNote ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [published, setPublished] = useState(existing?.published ?? true);
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (flag: number) => setKinds(k => (k & flag ? k & ~flag : k | flag));
  const ready = name.trim().length >= 3 && area.trim().length >= 2 && !Number.isNaN(num(lat)) && !Number.isNaN(num(lng)) && kinds !== 0 && reason.trim().length >= 3;

  const save = () => {
    setBusy(true); setError(null);
    trafficApi.savePoint({
      id: existing?.id ?? null, name: name.trim(), area: area.trim(), latitude: num(lat), longitude: num(lng), kinds, hours: hours.trim() || null,
      fareNote: fare.trim() || null, note: note.trim() || null, published, markChecked: checked, reason: reason.trim(),
    })
      .then(() => { onDone(existing ? `${name.trim()} saved.` : `${name.trim()} added.`); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={existing ? existing.name : 'Add a stand'} onClose={onClose} width={540}>
      <Field label="Name" hint="As people say it: Hill Station junction stand, Aberdeen Road taxi rank."><Input value={name} onChange={setName} autoFocus placeholder="Hill Station junction stand" /></Field>
      <Field label="Area" hint="Tells two stands with the same name apart."><Input value={area} onChange={setArea} placeholder="Hill Station" /></Field>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
        <Field label="Latitude" hint="Read it off a phone standing at the stand"><Input value={lat} onChange={setLat} type="number" /></Field>
        <Field label="Longitude"><Input value={lng} onChange={setLng} type="number" /></Field>
      </div>
      <Field label="Found here">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Ways of travelling found here">
          {KINDS.map(k => {
            const on = (kinds & k.flag) !== 0;
            return (
              <button key={k.flag} type="button" aria-pressed={on} onClick={() => toggle(k.flag)} style={{
                padding: '9px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                border: `1px solid ${on ? t.brand : t.borderStrong}`, background: on ? t.brandSoft : t.surface, color: on ? t.brand : t.text,
              }}>{k.label}</button>
            );
          })}
        </div>
      </Field>
      <Field label="Hours" hint="Optional. As staff know it: Busiest 07:00 to 09:00."><Input value={hours} onChange={setHours} placeholder="Busiest 07:00 to 09:00" /></Field>
      <Field label="Fare note" hint="Optional. Shown exactly as typed; the app never works a fare out for a stand."><Input value={fare} onChange={setFare} placeholder="Fare Le 5 to Lumley" /></Field>
      <Field label="Note"><Input value={note} onChange={setNote} placeholder="Under the mango tree, opposite the pharmacy" /></Field>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '4px 0 8px', fontSize: 13.5 }}>
        <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} /> Show it to the public
      </label>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '0 0 12px', fontSize: 13.5 }}>
        <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
        I have confirmed this stand is real{existing?.checkedAt ? ` (last checked ${when(existing.checkedAt)})` : ''}
      </label>
      <Field label="Why" hint="Kept on the audit chain with this change."><Textarea value={reason} onChange={setReason} rows={2} placeholder="Visited on Tuesday; the union chair confirmed it." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || !ready} onClick={save}>{busy ? 'Saving…' : existing ? 'Save' : 'Add stand'}</Button>
      </Actions>
    </Modal>
  );
}

function RemoveDialog({ row, onClose, onDone }: { row: PointRow; onClose: () => void; onDone: (message: string) => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    trafficApi.removePoint(row.id, reason.trim())
      .then(() => { onDone(`${row.name} removed.`); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not remove.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={`Remove ${row.name}?`} onClose={onClose} width={460}>
      <p style={{ fontSize: 13.5, lineHeight: 1.6, marginTop: 0 }}>People will stop being pointed here. To keep it but stop showing it, open it and untick “Show it to the public” instead.</p>
      <Field label="Why" hint="Kept on the audit chain."><Textarea value={reason} onChange={setReason} rows={2} placeholder="The stand moved to the new market." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Keep it</Button>
        <Button tone="primary" disabled={busy || reason.trim().length < 3} onClick={go}>{busy ? 'Removing…' : 'Remove'}</Button>
      </Actions>
    </Modal>
  );
}
