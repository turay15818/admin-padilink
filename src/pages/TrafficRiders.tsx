/**
 * Riders — the people who asked PadiLink to list them, and what staff decided.
 *
 * <p>Nobody is told a rider exists until a person here has looked at the papers and said yes. The queue is oldest first and
 * nothing jumps it. A phone number, a plate and a stand are all a reviewer needs to find a rider; the photos are opened one at
 * a time from the review page, and each opening is written to the audit chain.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Card, Cell, EmptyState, ErrorNote, Input, Loading, PageHeader, Row, Table, Toasts, useToasts, Modal, Actions, Field } from '../components/ui';
import { Pagination } from '../components/Pagination';
import { RIDER_SOURCES, ridersAdminApi, trafficApi, type Overview, type RiderList, type SwitchRow } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, Toggle, err } from './trafficParts';
import { Initials, Plate, RIDER_TABS, StatusPill, tabButton, waitingWords } from './riderParts';

const PAGE = 30;
const SETTING_KEYS = ['traffic.riderapply', 'traffic.rides', 'traffic.rideradiuskm', 'traffic.ridewaitminutes', 'traffic.rideronlinehours', 'traffic.ridemaxoffers', 'traffic.riderawayminutes'];

export function TrafficRiders({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const navigate = useNavigate();
  const [status, setStatus] = useState<number | null>(1);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<RiderList | null>(null);
  const [error, setError] = useState<string | null>(null);
  void identity;

  const load = useCallback(() => {
    ridersAdminApi.list(status, query.trim() || null, source, page - 1)
      .then(v => { setList(v); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the riders.')));
  }, [status, query, source, page]);
  useEffect(() => { const h = window.setTimeout(load, 180); return () => window.clearTimeout(h); }, [load]);
  // The waiting list is watched, so it should not go stale.
  useEffect(() => {
    if (status !== 1) return undefined;
    const h = window.setInterval(load, 30000);
    return () => window.clearInterval(h);
  }, [status, load]);

  if (error && !list) return <ErrorNote message={error} />;
  if (!list) return <Loading />;
  const tab = RIDER_TABS.find(x => x.status === status) ?? RIDER_TABS[0];
  const c = list.counts;
  const countOf = (s: number | null) => (s === 1 ? c.waiting : s === 2 ? c.approved : s === 3 ? c.declined : s === 4 ? c.suspended : c.all);

  return (
    <>
      <style>{'@media (max-width: 980px) { .vac-riders-grid { grid-template-columns: minmax(0, 1fr) !important; } }'}</style>
      <PageHeader
        title="Riders"
        subtitle="People with a bike, keke or taxi who asked to be listed. Open an application to see the papers, then approve it or tell the rider what to fix. A rider can be paused at once."
        action={<Button onClick={() => navigate('/traffic/riders/agents')}>Stand leaders and field agents</Button>}
      />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 16 }}>
        <Figure label="Waiting" value={c.waiting} tone={c.waiting > 0 ? 'warn' : undefined} note={c.waiting > 0 ? 'Not visible to anyone until approved' : 'Nothing to look at'} />
        <Figure label="Approved" value={c.approved} />
        <Figure label="Online now" value={c.online} note="Position kept only while online" />
        <Figure label="Suspended" value={c.suspended} tone={c.suspended > 0 ? 'bad' : undefined} />
      </div>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr) minmax(250px, 300px)', alignItems: 'start' }} className="vac-riders-grid">
        <div style={{ minWidth: 0 }}>
          <div role="tablist" aria-label="Rider lists" style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {RIDER_TABS.map(x => (
              <button key={x.label} role="tab" aria-selected={x.status === status} onClick={() => { setStatus(x.status); setPage(1); }} style={tabButton(t, x.status === status)}>
                {x.label}{countOf(x.status) > 0 && x.status === 1 ? ` · ${countOf(x.status)}` : ''}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ flex: '1 1 220px', maxWidth: 340 }}><Input value={query} onChange={v => { setQuery(v); setPage(1); }} placeholder="Search by name, plate or phone" /></div>
            {[2, 3].map(s => (
              <button key={s} type="button" aria-pressed={source === s} onClick={() => { setSource(v => (v === s ? null : s)); setPage(1); }} style={tabButton(t, source === s)}>
                Signed up by a {s === 2 ? 'stand leader' : 'field agent'}
              </button>
            ))}
          </div>

          <Card pad={0}>
            {list.rows.length === 0 ? (
              <EmptyState icon="🏍" title={tab.label === 'Waiting' && !query ? 'All clear' : 'Nothing here'} message={query || source ? 'No rider matches.' : tab.empty} />
            ) : (
              <Table head={['Applicant', 'Plate', 'Vehicle', 'Stand', 'Came from', status === 1 ? 'Waiting' : 'Status']}>
                {list.rows.map(r => (
                  <Row key={r.id} onClick={() => navigate(`/traffic/riders/${r.id}`)}>
                    <Cell>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <Initials name={r.fullName} />
                        <span><strong>{r.fullName}</strong>{r.isSample ? <span style={{ marginLeft: 8, fontSize: 11, color: t.textSubtle }}>Sample</span> : null}
                          <div style={{ fontSize: 12, color: t.textMuted }}>{r.phone}{r.online ? ' · online' : ''}</div></span>
                      </span>
                    </Cell>
                    <Cell><Plate size={12.5}>{r.plate}</Plate></Cell>
                    <Cell>{r.vehicleName}</Cell>
                    <Cell>{r.standName ?? <span style={{ color: t.textMuted }}>Their own words</span>}</Cell>
                    <Cell>{RIDER_SOURCES[r.source] ?? '—'}{r.agentName ? <div style={{ fontSize: 12, color: t.textMuted }}>{r.agentName}</div> : null}</Cell>
                    <Cell>
                      {r.status === 1
                        ? <strong style={{ color: r.waitingMinutes > 1440 ? t.warning : t.text }}>{waitingWords(r.waitingMinutes)}</strong>
                        : <StatusPill status={r.status} name={r.statusName} />}
                    </Cell>
                  </Row>
                ))}
              </Table>
            )}
          </Card>
          {list.total > PAGE ? <Pagination pageIndex={page} pageSize={PAGE} totalCount={list.total} onPage={setPage} noun="rider" /> : null}
          <p style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.55, margin: '10px 2px 0' }}>Oldest first. Anyone waiting more than a day is in the same list; there is no separate fast lane.</p>
        </div>

        <RiderSettings />
      </div>
    </>
  );
}

function RiderSettings() {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditing] = useState<SwitchRow | null>(null);
  const [flip, setFlip] = useState<SwitchRow | null>(null);
  useEffect(() => { trafficApi.overview().then(setOverview).catch((caught: unknown) => setFailed(err(caught, 'The settings could not load.'))); }, []);

  const rows = overview ? SETTING_KEYS.map(k => overview.switches.find(s => s.key === k)).filter((s): s is SwitchRow => !!s) : [];
  return (
    <aside aria-label="Rider settings">
      <Card>
        <div style={{ fontWeight: 800, fontSize: 15, color: t.text, marginBottom: 12 }}>Rider settings</div>
        {failed ? <ErrorNote message={failed} /> : !overview ? <Loading /> : rows.length === 0 ? <div style={{ fontSize: 13, color: t.textMuted }}>These settings are not in this build yet.</div> : (
          <div style={{ display: 'grid', gap: 14 }}>
            {rows.map(r => (
              <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: t.text }}>{r.label}</div>
                  <div style={{ fontSize: 12, color: t.textMuted, lineHeight: 1.45 }}>{r.description}</div>
                </div>
                {r.kind === 'switch'
                  ? <Toggle on={r.on} label={r.label} disabled={r.locked} onChange={() => setFlip(r)} />
                  : <Button size="sm" onClick={() => setEditing(r)}>{r.number ?? '—'}</Button>}
              </div>
            ))}
          </div>
        )}
        <p style={{ fontSize: 12, color: t.textMuted, margin: '14px 0 0' }}>Every change is kept with a reason in the audit log.</p>
      </Card>
      {editing ? <NumberDialog row={editing} onClose={() => setEditing(null)} onDone={o => { setOverview(o); push('Saved.'); }} /> : null}
      {flip ? <NumberDialog row={flip} asSwitch onClose={() => setFlip(null)} onDone={o => { setOverview(o); push('Saved.'); }} /> : null}
      <Toasts toasts={toasts} />
    </aside>
  );
}

function NumberDialog({ row, asSwitch, onClose, onDone }: { row: SwitchRow; asSwitch?: boolean; onClose: () => void; onDone: (o: Overview) => void }) {
  const [value, setValue] = useState(String(row.number ?? ''));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = asSwitch ? (row.on ? 'false' : 'true') : value.trim();
  const save = () => {
    setBusy(true); setError(null);
    trafficApi.setSwitch(row.key, next, reason.trim())
      .then(o => { onDone(o); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={asSwitch ? `${row.on ? 'Switch off' : 'Switch on'}: ${row.label}` : row.label} onClose={onClose} width={460}>
      <div style={{ fontSize: 13, lineHeight: 1.6, marginBottom: 12 }}>{row.description}</div>
      {asSwitch ? null : <Field label="New value"><Input value={value} onChange={setValue} autoFocus type="number" /></Field>}
      <Field label="Why" hint="Kept with the change in the audit log."><Input value={reason} onChange={setReason} autoFocus={asSwitch} placeholder="Say it in a sentence." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || next === '' || reason.trim().length < 3} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
