/**
 * Link analysis: the people, vehicles, phones, places and organisations an institution keeps a note of,
 * and what ties them to its incidents and to each other.
 *
 * It exists so a commander can see "that van again" before the fifth time. It is the institution's own:
 * a record is written by one institution and never seen by another, and a record marked restricted is for
 * supervisors only. Every look at a record is written to the institution's ledger, so reading is not
 * free of consequence — the page says so where the record opens. A private report's description is
 * never shown here; only that it is linked.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SEVERITY_WORDS, commandApi, errorWords } from '../api';
import type { GraphNode, IncidentIntel, IntelEntityRow, IntelEntityView, IntelGraph, IntelLinkRow, IntelList, IntelPatterns } from '../packs';
import { T, severityTone } from '../theme';
import { Actions, Btn, Check, Empty, ErrorLine, Field, Input, Loading, Modal, Panel, Pill, Segmented, Select, Table, Td, Textarea, Th, Tile, Toasts, fmtDateTime, useToasts } from '../ui';
import { useCommand } from '../useCommand';

export const INTEL_KINDS: [number, string][] = [[1, 'Person'], [2, 'Vehicle'], [3, 'Phone'], [4, 'Place'], [5, 'Organisation'], [9, 'Other']];
const kindTone = (kind: number | null | undefined) => (kind === null || kind === undefined ? T.muted : T.series[[1, 2, 3, 4, 5, 9].indexOf(kind) % T.series.length] ?? T.muted);

function KindMark({ kind, words }: { kind: number; words: string }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: T.muted }}><span style={{ width: 8, height: 8, borderRadius: 4, background: kindTone(kind) }} />{words}</span>;
}

/* ------------------------------------------------------------------ the graph */

type Placed = GraphNode & { x: number; y: number; depth: number };
const GW = 720;
const GH = 460;

/** Rings by distance from the centre; each ring ordered by where its parent sits so lines do not tangle. */
function layout(graph: IntelGraph): Placed[] {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const adjacent = new Map<string, string[]>();
  graph.edges.forEach(e => {
    if (!byId.has(e.from) || !byId.has(e.to)) return;
    adjacent.set(e.from, [...(adjacent.get(e.from) ?? []), e.to]);
    adjacent.set(e.to, [...(adjacent.get(e.to) ?? []), e.from]);
  });
  const centre = byId.has(graph.centre) ? graph.centre : graph.nodes[0]?.id;
  if (!centre) return [];
  const depth = new Map<string, number>([[centre, 0]]);
  const parent = new Map<string, string>();
  const queue = [centre];
  while (queue.length) {
    const id = queue.shift()!;
    for (const next of adjacent.get(id) ?? []) {
      if (!depth.has(next)) { depth.set(next, depth.get(id)! + 1); parent.set(next, id); queue.push(next); }
    }
  }
  // Anything the walk did not reach (it should not happen) sits on the outer ring.
  const maxDepth = Math.max(0, ...depth.values());
  graph.nodes.forEach(n => { if (!depth.has(n.id)) depth.set(n.id, maxDepth + 1); });
  const rings = Math.max(1, ...depth.values());
  const angle = new Map<string, number>([[centre, 0]]);
  const placed: Placed[] = [];
  const cx = GW / 2, cy = GH / 2;
  const rx = (GW / 2 - 90) / rings, ry = (GH / 2 - 40) / rings;
  for (let d = 0; d <= rings; d++) {
    const ring = graph.nodes.filter(n => depth.get(n.id) === d).sort((a, b) => (angle.get(parent.get(a.id) ?? '') ?? 0) - (angle.get(parent.get(b.id) ?? '') ?? 0) || a.label.localeCompare(b.label));
    ring.forEach((n, i) => {
      if (d === 0) { placed.push({ ...n, x: cx, y: cy, depth: 0 }); return; }
      const parentAngle = angle.get(parent.get(n.id) ?? '');
      const base = (i / ring.length) * Math.PI * 2 - Math.PI / 2 + (d % 2 === 0 ? Math.PI / ring.length : 0);
      const a = d === 1 || parentAngle === undefined ? base : base;
      angle.set(n.id, a);
      placed.push({ ...n, x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d, depth: d });
    });
  }
  return placed;
}

const short = (s: string, n = 20) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function LinkGraph({ graph, onOpen }: { graph: IntelGraph; onOpen: (node: GraphNode) => void }) {
  const nodes = useMemo(() => layout(graph), [graph]);
  const at = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const [hover, setHover] = useState<string | null>(null);
  const labelled = graph.edges.length <= 24;
  const lit = useMemo(() => {
    if (!hover) return null;
    const set = new Set<string>([hover]);
    graph.edges.forEach(e => { if (e.from === hover) set.add(e.to); if (e.to === hover) set.add(e.from); });
    return set;
  }, [hover, graph]);

  if (graph.nodes.length === 0) return <Empty>Nothing is linked to this yet.</Empty>;
  return (
    <div>
      <svg viewBox={`0 0 ${GW} ${GH}`} role="img" aria-label="Link graph" style={{ display: 'block', width: '100%', height: 'auto', background: T.bg, borderRadius: T.radius }}>
        {[1, 2, 3].map(r => <ellipse key={r} cx={GW / 2} cy={GH / 2} rx={((GW / 2 - 90) / Math.max(1, Math.max(...nodes.map(n => n.depth)))) * r} ry={((GH / 2 - 40) / Math.max(1, Math.max(...nodes.map(n => n.depth)))) * r} fill="none" stroke={T.line} strokeDasharray="2 5" display={r <= Math.max(...nodes.map(n => n.depth)) ? undefined : 'none'} />)}
        {graph.edges.map((e, i) => {
          const a = at.get(e.from), b = at.get(e.to);
          if (!a || !b) return null;
          const dim = lit && !(lit.has(e.from) && lit.has(e.to));
          return (
            <g key={i} opacity={dim ? 0.18 : 1}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={T.line2} strokeWidth={1.5} />
              {labelled ? <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 3} textAnchor="middle" fontSize={9.5} fill={T.subtle}>{short(e.role, 18)}</text> : null}
            </g>
          );
        })}
        {nodes.map(n => {
          const isIncident = n.type === 'incident';
          const colour = isIncident ? severityTone(n.severity ?? 3) : kindTone(n.kind);
          const r = 8 + Math.min(8, n.weight * 1.4);
          const dim = lit && !lit.has(n.id);
          return (
            <g key={n.id} opacity={dim ? 0.25 : 1} style={{ cursor: 'pointer' }} onClick={() => onOpen(n)} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}>
              {n.id === graph.centre ? <circle cx={n.x} cy={n.y} r={r + 8} fill={colour} fillOpacity={0.14} /> : null}
              {isIncident
                ? <rect x={n.x - r * 0.8} y={n.y - r * 0.8} width={r * 1.6} height={r * 1.6} transform={`rotate(45 ${n.x} ${n.y})`} fill={colour} stroke={T.bg} strokeWidth={2} />
                : <circle cx={n.x} cy={n.y} r={r} fill={colour} stroke={n.watch ? T.bad : T.bg} strokeWidth={n.watch ? 3 : 2} />}
              <text x={n.x} y={n.y + r + 13} textAnchor="middle" fontSize={11} fill={T.text} fontFamily={isIncident ? T.mono : undefined}>{short(n.label)}</text>
              {n.sub ? <text x={n.x} y={n.y + r + 25} textAnchor="middle" fontSize={9.5} fill={T.subtle}>{short(n.sub, 24)}</text> : null}
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: '8px 2px 0', fontSize: 11.5, color: T.muted }}>
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 9, height: 9, background: T.severity[1], transform: 'rotate(45deg)' }} />Incident</span>
        {INTEL_KINDS.filter(([k]) => graph.nodes.some(n => n.kind === k)).map(([k, w]) => <span key={k} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 9, height: 9, borderRadius: 5, background: kindTone(k) }} />{w}</span>)}
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 9, height: 9, borderRadius: 5, border: `2px solid ${T.bad}` }} />On the watchlist</span>
        {graph.hidden > 0 ? <span style={{ color: T.warn }}>{graph.hidden} {graph.hidden === 1 ? 'link' : 'links'} to incidents this desk may not see are not drawn</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ record form */

function RecordModal({ record, institutionId, canRestrict, onClose, onSaved, fail }: { record: IntelEntityRow | null; institutionId: string | null; canRestrict: boolean; onClose: () => void; onSaved: (v: IntelEntityView) => void; fail: (c: unknown, f: string) => void }) {
  const [kind, setKind] = useState(record?.kind ?? 2);
  const [label, setLabel] = useState(record?.label ?? '');
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [watch, setWatch] = useState(record?.watch ?? false);
  const [restricted, setRestricted] = useState(record?.restricted ?? false);
  const [busy, setBusy] = useState(false);
  const hint: Record<number, string> = { 1: 'A name the institution already holds. No national ID numbers.', 2: 'The plate as written, e.g. ABC 123.', 3: 'The number with its code, e.g. +232 76 000000.', 4: 'A named place: a junction, a compound, a market.', 5: 'A group or business, as the desk knows it.', 9: 'Anything else worth recognising a second time.' };
  const save = () => {
    setBusy(true);
    commandApi.intelSave({ id: record?.id ?? null, institutionId, kind, label: label.trim(), notes: notes.trim() || null, watch, restricted })
      .then(onSaved).catch(caught => { setBusy(false); fail(caught, 'Could not save the record.'); });
  };
  return (
    <Modal title={record ? 'Change record' : 'New record'} onClose={onClose} width={480}>
      <Field label="Kind"><Segmented value={kind} options={INTEL_KINDS} onChange={setKind} /></Field>
      <Field label="Name or number" hint={hint[kind]}><Input autoFocus value={label} onChange={setLabel} mono={kind === 2 || kind === 3} /></Field>
      <Field label="Notes" hint="Facts the desk can act on. Not opinions about a person."><Textarea rows={3} value={notes} onChange={setNotes} /></Field>
      <Check checked={watch} onChange={setWatch}>On the watchlist — raise it whenever it turns up in a new incident</Check>
      {canRestrict ? <Check checked={restricted} onChange={setRestricted}>Restricted — supervisors only</Check> : null}
      <Actions>
        <Btn tone="ghost" onClick={onClose}>Cancel</Btn>
        <Btn tone="primary" disabled={busy || label.trim().length < 2} onClick={save}>{record ? 'Save' : 'Add record'}</Btn>
      </Actions>
    </Modal>
  );
}

/* ------------------------------------------------------------------ the page */

export function IntelPage() {
  const { id } = useParams();
  const { access, institutionId, tick } = useCommand();
  const navigate = useNavigate();
  const { toasts, push } = useToasts();
  const fail = useCallback((caught: unknown, fallback: string) => push(errorWords(caught, fallback), 'error'), [push]);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [watchOnly, setWatchOnly] = useState(false);
  const [list, setList] = useState<IntelList | null>(null);
  const [patterns, setPatterns] = useState<IntelPatterns | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    const body = { institutionId, query: query.trim() || null, kind: kind ? Number(kind) : null, watchOnly, take: 200 };
    commandApi.intelList(body).then(r => { setList(r); setError(null); }).catch(caught => setError(errorWords(caught, 'Could not load the records.')));
  }, [institutionId, query, kind, watchOnly]);
  useEffect(() => { const t = window.setTimeout(load, query ? 250 : 0); return () => window.clearTimeout(t); }, [load, tick, query]);
  useEffect(() => { commandApi.intelPatterns({ institutionId, days: 30 }).then(setPatterns).catch(() => setPatterns(null)); }, [institutionId, tick]);

  if (access.national && !institutionId) return <Panel><Empty>Records belong to one institution — pick one at the top of the rail.</Empty></Panel>;
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 1240 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Link analysis</div>
        <span style={{ fontSize: 12, color: T.muted }}>Records, the incidents they appear in, and what repeats</span>
        <span style={{ flex: 1 }} />
        {list?.canWrite ? <Btn tone="primary" onClick={() => setCreating(true)}>New record</Btn> : null}
      </div>
      {error ? <ErrorLine>{error}</ErrorLine> : null}

      {patterns && patterns.patterns.length > 0 ? (
        <Panel title="What is repeating" note={`last ${patterns.days} days`}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10 }}>
            {patterns.patterns.map(p => (
              <div key={p.key} style={{ border: `1px solid ${p.severity >= 3 ? 'rgba(255,77,94,.4)' : T.line2}`, borderRadius: 8, padding: '9px 11px', background: p.severity >= 3 ? T.badSoft : T.surface2 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <b style={{ fontSize: 13, flex: 1, minWidth: 0 }}>{p.title}</b>
                  <Pill tone={p.severity >= 3 ? 'bad' : 'warn'}>{p.severity >= 3 ? 'Act on' : 'Watch'}</Pill>
                </div>
                <div style={{ fontSize: 12, color: T.muted, margin: '3px 0 6px' }}>{p.words}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {p.incidents.slice(0, 6).map(i => <Link key={i.id} to={`/incidents/${i.id}`} style={{ fontFamily: T.mono, fontSize: 11, textDecoration: 'none', color: T.text, padding: '1px 6px', borderRadius: 4, background: T.surface3, borderLeft: `3px solid ${severityTone(i.severity)}` }}>{i.number}</Link>)}
                  {p.entityId ? <Btn size="xs" tone="ghost" onClick={() => navigate(`/intel/${p.entityId}`)}>Open the record ›</Btn> : null}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: id ? 'minmax(300px, 0.8fr) minmax(0, 1.4fr)' : 'minmax(0, 1fr)', gap: 12, alignItems: 'start' }}>
        <Panel title="Records" note={list ? `${list.total} in ${list.scope}` : undefined} flush>
          <div style={{ display: 'flex', gap: 8, padding: 10, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${T.line}` }}>
            <div style={{ flex: 1, minWidth: 160 }}><Input value={query} onChange={setQuery} placeholder="Search a name, plate or number" /></div>
            <div style={{ width: 140 }}><Select value={kind} onChange={setKind}><option value="">All kinds</option>{INTEL_KINDS.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</Select></div>
            <Segmented size="xs" value={watchOnly ? 1 : 0} options={[[0, 'All'], [1, 'Watchlist']] as [number, string][]} onChange={v => setWatchOnly(v === 1)} />
          </div>
          {!list ? <Loading /> : list.rows.length === 0 ? <Empty>{query || kind || watchOnly ? 'Nothing matches.' : 'No records yet. Add the first from an incident, or here.'}</Empty> : (
            <Table minWidth={id ? 0 : 640}>
              <thead><tr><Th>Record</Th>{id ? null : <Th>Kind</Th>}<Th right>Incidents</Th>{id ? null : <Th>Last seen</Th>}</tr></thead>
              <tbody>
                {list.rows.map(r => (
                  <tr key={r.id} onClick={() => navigate(`/intel/${r.id}`)} style={{ cursor: 'pointer', background: r.id === id ? T.accentSoft : undefined }}>
                    <Td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <b style={{ fontWeight: 600, fontFamily: r.kind === 2 || r.kind === 3 ? T.mono : undefined }}>{r.label}</b>
                        {r.watch ? <Pill tone="bad">Watch</Pill> : null}
                        {r.restricted ? <Pill tone="warn">Restricted</Pill> : null}
                      </div>
                      {id ? <KindMark kind={r.kind} words={r.kindWords} /> : null}
                    </Td>
                    {id ? null : <Td><KindMark kind={r.kind} words={r.kindWords} /></Td>}
                    <Td right mono>{r.incidents}</Td>
                    {id ? null : <Td muted>{fmtDateTime(r.lastSeen)}</Td>}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
        {id ? <RecordDetail key={id} id={id} institutionId={institutionId} canRestrict={list?.canRestrict ?? false} others={list?.rows ?? []} push={push} fail={fail} onGone={() => { navigate('/intel'); load(); }} onChanged={load} /> : null}
      </div>

      {creating ? <RecordModal record={null} institutionId={institutionId} canRestrict={list?.canRestrict ?? false} onClose={() => setCreating(false)} fail={fail} onSaved={v => { setCreating(false); push('Record added.'); load(); navigate(`/intel/${v.entity.id}`); }} /> : null}
      <Toasts toasts={toasts} />
    </div>
  );
}

/* ------------------------------------------------------------------ one record */

function RecordDetail({ id, institutionId, canRestrict, others, push, fail, onGone, onChanged }: { id: string; institutionId: string | null; canRestrict: boolean; others: IntelEntityRow[]; push: (m: string, t?: 'ok' | 'error') => void; fail: (c: unknown, f: string) => void; onGone: () => void; onChanged: () => void }) {
  const navigate = useNavigate();
  const [view, setView] = useState<IntelEntityView | null>(null);
  const [graph, setGraph] = useState<IntelGraph | null>(null);
  const [depth, setDepth] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [link, setLink] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let alive = true;
    commandApi.intelEntity(id).then(v => { if (alive) setView(v); }).catch(caught => { if (alive) setError(errorWords(caught, 'Could not open this record.')); });
    return () => { alive = false; };
  }, [id]);
  useEffect(() => {
    let alive = true;
    commandApi.intelGraph({ entityId: id, depth }).then(g => { if (alive) setGraph(g); }).catch(() => { if (alive) setGraph(null); });
    return () => { alive = false; };
  }, [id, depth, view]);

  if (error && !view) return <ErrorLine>{error}</ErrorLine>;
  if (!view) return <Loading />;
  const e = view.entity;
  const unlink = (l: IntelLinkRow) => commandApi.intelUnlink(l.id).then(v => { if (v) setView(v); push('Link removed.'); onChanged(); }).catch(caught => fail(caught, 'Could not remove the link.'));
  const open = (n: GraphNode) => { if (n.id.startsWith('e:')) navigate(`/intel/${n.id.slice(2)}`); else if (n.id.startsWith('i:')) navigate(`/incidents/${n.id.slice(2)}`); };

  return (
    <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
      <Panel title={e.kindWords} action={<div style={{ display: 'flex', gap: 6 }}>{view.canWrite ? <><Btn size="xs" onClick={() => setLink(true)}>Link to a record</Btn><Btn size="xs" onClick={() => setEdit(true)}>Change</Btn><Btn size="xs" tone="danger" onClick={() => setRemoving(true)}>Remove</Btn></> : null}<Btn size="xs" tone="ghost" onClick={() => navigate('/intel')}>Close</Btn></div>}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ fontSize: 18, fontWeight: 600, fontFamily: e.kind === 2 || e.kind === 3 ? T.mono : undefined }}>{e.label}</div>
          {e.watch ? <Pill tone="bad" dot>On the watchlist</Pill> : null}
          {e.restricted ? <Pill tone="warn">Restricted</Pill> : null}
        </div>
        {e.notes ? <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{e.notes}</p> : <p style={{ margin: '8px 0 0', fontSize: 12.5, color: T.subtle }}>No notes.</p>}
        <div style={{ marginTop: 10, fontSize: 11.5, color: T.subtle }}>Added {fmtDateTime(e.createdAt)}{e.createdBy ? ` by ${e.createdBy}` : ''}. Opening this record was written to the ledger.</div>
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
        <Tile label="Incidents" value={e.incidents} />
        <Tile label="Links" value={e.links} />
        <Tile label="Last seen" value={e.lastSeen ? fmtDateTime(e.lastSeen) : '—'} />
      </div>

      <Panel title="Link graph" action={<Segmented size="xs" value={depth} options={[[1, '1 hop'], [2, '2 hops'], [3, '3 hops']] as [number, string][]} onChange={setDepth} />} note="Click a node to open it">
        {graph ? <LinkGraph graph={graph} onOpen={open} /> : <Loading />}
      </Panel>

      <Panel title="Links" note={`${view.links.length}${view.hiddenIncidents > 0 ? ` · ${view.hiddenIncidents} hidden from this desk` : ''}`} flush>
        {view.links.length === 0 ? <Empty>Not linked to anything yet.</Empty> : (
          <Table minWidth={520}>
            <thead><tr><Th>To</Th><Th>How</Th><Th>By</Th><Th /></tr></thead>
            <tbody>
              {view.links.map(l => (
                <tr key={l.id}>
                  <Td>
                    {l.incidentId ? (
                      <><Link to={`/incidents/${l.incidentId}`} style={{ fontFamily: T.mono, color: T.text, textDecoration: 'none', borderLeft: `3px solid ${severityTone(l.severity ?? 3)}`, paddingLeft: 6 }}>{l.incidentNumber}</Link>
                        <div style={{ fontSize: 11.5, color: T.muted }}>{l.incidentWords ?? 'A private report'} · {SEVERITY_WORDS[l.severity ?? 3] ?? ''}{l.district ? ` · ${l.district}` : ''}</div></>
                    ) : (
                      <a href={`/intel/${l.otherEntityId}`} onClick={ev => { ev.preventDefault(); navigate(`/intel/${l.otherEntityId}`); }} style={{ color: T.text, textDecoration: 'none' }}><b style={{ fontWeight: 600 }}>{l.otherLabel}</b> {l.otherKind ? <KindMark kind={l.otherKind} words={INTEL_KINDS.find(k => k[0] === l.otherKind)?.[1] ?? 'Other'} /> : null}</a>
                    )}
                  </Td>
                  <Td>{l.role}{l.note ? <div style={{ fontSize: 11.5, color: T.muted }}>{l.note}</div> : null}</Td>
                  <Td muted>{l.createdBy ?? '—'}<div style={{ fontSize: 11 }}>{fmtDateTime(l.at)}</div></Td>
                  <Td right>{view.canWrite ? <Btn size="xs" tone="ghost" onClick={() => void unlink(l)}>Unlink</Btn> : null}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      {edit ? <RecordModal record={e} institutionId={institutionId} canRestrict={canRestrict} onClose={() => setEdit(false)} fail={fail} onSaved={v => { setView(v); setEdit(false); push('Record saved.'); onChanged(); }} /> : null}
      {link ? <LinkToRecordModal entity={e} others={others.filter(o => o.id !== e.id)} onClose={() => setLink(false)} fail={fail} onDone={v => { setView(v); setLink(false); push('Linked.'); onChanged(); }} /> : null}
      {removing ? (
        <Modal title="Remove this record?" onClose={() => setRemoving(false)} width={420}>
          <p style={{ fontSize: 13, lineHeight: 1.5, marginTop: 0 }}>The record and its links come off the board. The removal is written to the ledger with your name.</p>
          <Actions><Btn tone="ghost" onClick={() => setRemoving(false)}>Keep it</Btn><Btn tone="danger" onClick={() => commandApi.intelRemove(e.id).then(() => { push('Record removed.'); onGone(); }).catch(caught => { setRemoving(false); fail(caught, 'Could not remove the record.'); })}>Remove</Btn></Actions>
        </Modal>
      ) : null}
    </div>
  );
}

function LinkToRecordModal({ entity, others, onClose, onDone, fail }: { entity: IntelEntityRow; others: IntelEntityRow[]; onClose: () => void; onDone: (v: IntelEntityView) => void; fail: (c: unknown, f: string) => void }) {
  const [other, setOther] = useState('');
  const [role, setRole] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Link ${entity.label}`} onClose={onClose} width={460}>
      <Field label="To which record"><Select value={other} onChange={setOther}><option value="">Choose…</option>{others.map(o => <option key={o.id} value={o.id}>{o.label} · {o.kindWords}</option>)}</Select></Field>
      <Field label="How are they connected" hint="A few words: owner of, seen with, registered to."><Input value={role} onChange={setRole} /></Field>
      <Field label="Note"><Input value={note} onChange={setNote} /></Field>
      <Actions><Btn tone="ghost" onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy || !other || role.trim().length < 2} onClick={() => { setBusy(true); commandApi.intelLink({ entityId: entity.id, otherEntityId: other, role: role.trim(), note: note.trim() || null }).then(onDone).catch(caught => { setBusy(false); fail(caught, 'Could not link them.'); }); }}>Link</Btn></Actions>
    </Modal>
  );
}

/* ------------------------------------------------------------------ on an incident */

/** The records tied to one incident, and a way to tie more: an existing one, or a new one written on the spot. */
export function IncidentRecords({ incidentId }: { incidentId: string }) {
  const { institutionId } = useCommand();
  const navigate = useNavigate();
  const { toasts, push } = useToasts();
  const fail = useCallback((caught: unknown, fallback: string) => push(errorWords(caught, fallback), 'error'), [push]);
  const [data, setData] = useState<IncidentIntel | null>(null);
  const [graph, setGraph] = useState<IntelGraph | null>(null);
  const [all, setAll] = useState<IntelList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    commandApi.intelForIncident(incidentId).then(d => { setData(d); setError(null); }).catch(caught => setError(errorWords(caught, 'Could not load the records.')));
    commandApi.intelGraph({ incidentId, depth: 2 }).then(setGraph).catch(() => setGraph(null));
  }, [incidentId]);
  useEffect(load, [load]);

  const openAdd = () => { setAdding(true); if (!all) commandApi.intelList({ institutionId, take: 200 }).then(setAll).catch(() => undefined); };
  const open = (n: GraphNode) => { if (n.id.startsWith('e:')) navigate(`/intel/${n.id.slice(2)}`); else if (n.id.startsWith('i:') && n.id.slice(2) !== incidentId) navigate(`/command/${n.id.slice(2)}`); };

  if (error && !data) return <ErrorLine>{error}</ErrorLine>;
  if (!data) return <Loading />;
  const linked = new Set(data.entities.map(x => x.id));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Panel title="Records tied to this incident" note={`${data.entities.length}`} action={data.canWrite ? <Btn size="xs" tone="primary" onClick={openAdd}>Add a record</Btn> : undefined} flush>
        {data.entities.length === 0 ? <Empty>No vehicle, phone, person or place is tied to this incident yet.</Empty> : (
          <Table minWidth={560}>
            <thead><tr><Th>Record</Th><Th>How</Th><Th right>Other incidents</Th><Th /></tr></thead>
            <tbody>
              {data.entities.map(e => {
                const l = data.links.find(x => x.otherEntityId === e.id);
                return (
                  <tr key={e.id} onClick={() => navigate(`/intel/${e.id}`)} style={{ cursor: 'pointer' }}>
                    <Td><b style={{ fontWeight: 600, fontFamily: e.kind === 2 || e.kind === 3 ? T.mono : undefined }}>{e.label}</b> {e.watch ? <Pill tone="bad">Watch</Pill> : null} {e.restricted ? <Pill tone="warn">Restricted</Pill> : null}<div><KindMark kind={e.kind} words={e.kindWords} /></div></Td>
                    <Td>{l?.role ?? <span style={{ color: T.subtle }}>—</span>}</Td>
                    <Td right mono><span style={{ color: e.incidents > 2 ? T.warn : undefined }}>{Math.max(0, e.incidents - 1)}</span></Td>
                    <Td right>{data.canWrite ? <span onClick={ev => ev.stopPropagation()}><Btn size="xs" tone="ghost" onClick={() => { if (l) void commandApi.intelUnlink(l.id).then(() => { push('Link removed.'); load(); }).catch(caught => fail(caught, 'Could not remove the link.')); }}>Unlink</Btn></span> : null}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Panel>
      <Panel title="Link graph" note="Click a node to open it">
        {graph ? <LinkGraph graph={graph} onOpen={open} /> : <Loading />}
      </Panel>
      {adding ? <AddToIncidentModal incidentId={incidentId} institutionId={institutionId} canRestrict={all?.canRestrict ?? false} existing={(all?.rows ?? []).filter(r => !linked.has(r.id))} onClose={() => setAdding(false)} fail={fail} onDone={() => { setAdding(false); push('Record tied to the incident.'); load(); }} /> : null}
      <Toasts toasts={toasts} />
    </div>
  );
}

function AddToIncidentModal({ incidentId, institutionId, canRestrict, existing, onClose, onDone, fail }: { incidentId: string; institutionId: string | null; canRestrict: boolean; existing: IntelEntityRow[]; onClose: () => void; onDone: () => void; fail: (c: unknown, f: string) => void }) {
  const [mode, setMode] = useState<'existing' | 'new'>(existing.length > 0 ? 'existing' : 'new');
  const [pick, setPick] = useState('');
  const [kind, setKind] = useState(2);
  const [label, setLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [watch, setWatch] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [role, setRole] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = role.trim().length >= 2 && (mode === 'existing' ? !!pick : label.trim().length >= 2);
  const go = async () => {
    setBusy(true);
    try {
      let entityId = pick;
      if (mode === 'new') entityId = (await commandApi.intelSave({ institutionId, kind, label: label.trim(), notes: notes.trim() || null, watch, restricted })).entity.id;
      await commandApi.intelLink({ entityId, incidentId, role: role.trim(), note: note.trim() || null });
      onDone();
    } catch (caught) { setBusy(false); fail(caught, 'Could not tie the record to the incident.'); }
  };
  return (
    <Modal title="Tie a record to this incident" onClose={onClose} width={500}>
      <div style={{ marginBottom: 12 }}><Segmented value={mode} options={[['existing', 'A record we have'], ['new', 'A new record']] as ['existing' | 'new', string][]} onChange={setMode} /></div>
      {mode === 'existing' ? (
        <Field label="Record"><Select value={pick} onChange={setPick}><option value="">Choose…</option>{existing.map(o => <option key={o.id} value={o.id}>{o.label} · {o.kindWords}</option>)}</Select></Field>
      ) : (
        <>
          <Field label="Kind"><Segmented value={kind} options={INTEL_KINDS} onChange={setKind} /></Field>
          <Field label="Name or number"><Input autoFocus value={label} onChange={setLabel} mono={kind === 2 || kind === 3} /></Field>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={setNotes} /></Field>
          <Check checked={watch} onChange={setWatch}>On the watchlist</Check>
          {canRestrict ? <Check checked={restricted} onChange={setRestricted}>Restricted — supervisors only</Check> : null}
        </>
      )}
      <Field label="How does it figure in this incident" hint="A few words: vehicle at scene, caller's phone, suspect named by witness."><Input value={role} onChange={setRole} /></Field>
      <Field label="Note"><Input value={note} onChange={setNote} /></Field>
      <Actions><Btn tone="ghost" onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy || !ready} onClick={() => void go()}>Tie it</Btn></Actions>
    </Modal>
  );
}
