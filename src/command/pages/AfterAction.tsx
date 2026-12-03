/**
 * After action: what happened, what went well, what to change, and who will change it.
 *
 * The facts at the top are worked out from the incident's own record — times to acknowledge, route,
 * reach and resolve; tasks issued and done; escalations — and nobody types them. The words under
 * them are the commander's. A supervisor signs the report, and the signature is tied to the words as
 * they stood: edit afterwards and the report says it was altered after signing, in the open.
 * A private report's report shows no description, as everywhere else.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SEVERITY_WORDS, commandApi, errorWords } from '../api';
import type { AfterActionList, AfterActionView, RecommendationInput } from '../packs';
import { T, severityTone } from '../theme';
import { Actions, Btn, Empty, ErrorLine, Field, Input, Loading, Panel, Pill, Segmented, Table, Td, Textarea, Th, Tile, fmtDate, fmtDateTime, minutesWord } from '../ui';
import { useCommand } from '../useCommand';

type Push = (message: string, tone?: 'ok' | 'error') => void;

const MILESTONE_TONE: Record<string, string> = { created: T.info, routed: T.accent, acknowledged: T.accent, assigned: T.warn, accepted: T.warn, declined: T.bad, enroute: T.warn, onscene: T.good, transporting: T.good, completed: T.good, escalated: T.bad, rerouted: T.warn, closed: T.good, severitychanged: T.warn };

export function AfterActionTab({ incidentId, push, fail }: { incidentId: string; push: Push; fail: (caught: unknown, fallback: string) => void }) {
  const [view, setView] = useState<AfterActionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [wentWell, setWentWell] = useState('');
  const [toImprove, setToImprove] = useState('');
  const [recs, setRecs] = useState<RecommendationInput[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const adopt = (v: AfterActionView) => {
    setView(v);
    setSummary(v.summary); setWentWell(v.wentWell); setToImprove(v.toImprove);
    setRecs(v.recommendations.map(r => ({ text: r.text, owner: r.owner, due: r.due })));
    setDirty(false);
  };
  useEffect(() => {
    let alive = true;
    commandApi.afterAction(incidentId).then(v => { if (alive) adopt(v); }).catch(caught => { if (alive) setError(errorWords(caught, 'Could not open the report.')); });
    return () => { alive = false; };
  }, [incidentId]);

  const edit = <V,>(set: (v: V) => void) => (v: V) => { set(v); setDirty(true); };

  const save = () => {
    if (!view) return;
    setBusy(true);
    commandApi.saveAfterAction({ incidentId, summary, wentWell, toImprove, recommendations: recs.filter(r => r.text.trim()) })
      .then(v => { adopt(v); push('Report saved.'); })
      .catch(caught => fail(caught, 'Could not save the report.'))
      .finally(() => setBusy(false));
  };
  const sign = () => {
    if (!view) return;
    setBusy(true);
    commandApi.signAfterAction(incidentId)
      .then(v => { adopt(v); push('Report signed.'); })
      .catch(caught => fail(caught, 'Could not sign the report.'))
      .finally(() => setBusy(false));
  };
  const download = () => {
    if (!view) return;
    const blob = new Blob([view.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `after-action-${view.number}.txt`; a.click();
    URL.revokeObjectURL(url);
  };

  if (error && !view) return <ErrorLine>{error}</ErrorLine>;
  if (!view) return <Loading />;
  const f = view.facts;
  const open = view.status < 5 && !f.closedAt;
  const readOnly = !view.canEdit;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {view.altered ? (
        <div role="alert" style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid rgba(255,176,32,.4)', background: T.warnSoft, color: T.warn, fontSize: 12.5, fontWeight: 600 }}>
          Altered after signing. {view.signedBy ? `${view.signedBy} signed an earlier version` : 'An earlier version was signed'}{view.signedAt ? ` on ${fmtDateTime(view.signedAt)}` : ''}; the words have changed since. Sign again to stand behind this version.
        </div>
      ) : null}
      {open ? <div style={{ fontSize: 12, color: T.muted }}>This incident is still open. The facts will move until it is closed; the report can be started now.</div> : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <Tile label="To acknowledge" value={minutesWord(f.minutesToAcknowledge)} />
        <Tile label="To route" value={minutesWord(f.minutesToRoute)} />
        <Tile label="To first unit" value={minutesWord(f.minutesToFirstUnit)} />
        <Tile label="To on scene" value={minutesWord(f.minutesToOnScene)} />
        <Tile label="To resolve" value={minutesWord(f.minutesToResolve)} />
        <Tile label="Units · agencies" value={`${f.units} · ${f.agencies}`} />
        <Tile label="Tasks done" value={`${f.tasksDone} / ${f.tasksIssued}`} tone={f.tasksBlocked > 0 ? T.warn : undefined} note={f.tasksBlocked > 0 ? `${f.tasksBlocked} blocked` : f.medianMinutesToAcknowledgeTask !== null ? `median ${minutesWord(f.medianMinutesToAcknowledgeTask)} to say yes` : undefined} />
        <Tile label="Escalations · reroutes" value={`${f.escalations} · ${f.reroutes}`} note={f.alarms > 0 ? `${f.alarms} ${f.alarms === 1 ? 'alarm' : 'alarms'} raised` : undefined} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12, alignItems: 'start' }}>
        <Panel title="What happened, in order" note={`${f.milestones.length} milestones`}>
          {f.milestones.length === 0 ? <Empty>Nothing has been recorded yet.</Empty> : (
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}>
              {f.milestones.map((m, i) => (
                <li key={i} style={{ display: 'grid', gridTemplateColumns: '54px 14px 1fr', gap: 8, alignItems: 'start', padding: '5px 0' }}>
                  <span className="cc-num" style={{ fontSize: 11.5, color: T.subtle, textAlign: 'right' }}>{fmtDateTime(m.at).split(', ').pop()}</span>
                  <span style={{ width: 9, height: 9, borderRadius: 5, background: MILESTONE_TONE[m.kind.toLowerCase()] ?? T.muted, marginTop: 4 }} />
                  <span style={{ fontSize: 12.5 }}>{m.words}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="The commander's account" action={view.signedBy && !view.altered ? <Pill tone="good" dot>Signed by {view.signedBy}</Pill> : undefined}>
          <Field label="What happened" hint="In plain words, for somebody who was not there.">
            <Textarea rows={4} value={summary} onChange={edit(setSummary)} placeholder={readOnly ? '' : 'Where, what, who was affected, how it ended.'} />
          </Field>
          <Field label="What went well">
            <Textarea rows={3} value={wentWell} onChange={edit(setWentWell)} />
          </Field>
          <Field label="What to do better">
            <Textarea rows={3} value={toImprove} onChange={edit(setToImprove)} />
          </Field>
          <div style={{ fontSize: 11, fontWeight: 600, color: T.muted, marginBottom: 6, letterSpacing: 0.3 }}>Recommendations</div>
          <div style={{ display: 'grid', gap: 8 }}>
            {recs.map((r, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 130px auto', gap: 6, alignItems: 'center' }}>
                <Input value={r.text} placeholder="Change this" onChange={v => { setRecs(list => list.map((x, j) => j === i ? { ...x, text: v } : x)); setDirty(true); }} />
                <Input value={r.owner ?? ''} placeholder="Owner" onChange={v => { setRecs(list => list.map((x, j) => j === i ? { ...x, owner: v || null } : x)); setDirty(true); }} />
                <Input type="date" value={r.due ? r.due.slice(0, 10) : ''} onChange={v => { setRecs(list => list.map((x, j) => j === i ? { ...x, due: v || null } : x)); setDirty(true); }} />
                <Btn size="xs" tone="ghost" onClick={() => { setRecs(list => list.filter((_, j) => j !== i)); setDirty(true); }}>Remove</Btn>
              </div>
            ))}
            {recs.length === 0 ? <div style={{ fontSize: 12, color: T.subtle }}>None yet.</div> : null}
            {recs.length < 12 ? <div><Btn size="xs" onClick={() => { setRecs(list => [...list, { text: '', owner: null, due: null }]); setDirty(true); }}>Add a recommendation</Btn></div> : null}
          </div>
          <Actions left={view.updatedAt ? <span style={{ fontSize: 11, color: T.subtle }}>Last changed {fmtDateTime(view.updatedAt)}{view.updatedBy ? ` by ${view.updatedBy}` : ''}</span> : undefined}>
            <Btn onClick={download}>Download as text</Btn>
            {view.canSign ? <Btn disabled={busy || dirty || (!!view.signedBy && !view.altered)} title={dirty ? 'Save your changes first' : undefined} onClick={sign}>{view.signedBy && view.altered ? 'Sign this version' : 'Sign'}</Btn> : null}
            {view.canEdit ? <Btn tone="primary" disabled={busy || !dirty} onClick={save}>Save</Btn> : null}
          </Actions>
        </Panel>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ all reports */

export function AfterActionsPage() {
  const { access, institutionId, tick } = useCommand();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AfterActionList | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    commandApi.afterActions({ institutionId, days }).then(setData).catch(caught => setError(errorWords(caught, 'Could not load the reports.')));
  }, [institutionId, days, tick]);
  const rows = useMemo(() => data?.rows ?? [], [data]);
  if (access.national && !institutionId) return <Panel><Empty>Reports are shown one institution at a time — pick one at the top of the rail.</Empty></Panel>;
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 1180 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link to="/command" style={{ fontSize: 12, color: T.muted, textDecoration: 'none' }}>‹ Command</Link>
        <div style={{ fontSize: 17, fontWeight: 600 }}>After-action reports</div>
        <span style={{ flex: 1 }} />
        <Segmented size="xs" value={days} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']] as [number, string][]} onChange={setDays} />
      </div>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      {!data ? (error ? null : <Loading />) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <Tile label="Closed incidents" value={data.closed} />
            <Tile label="Report written" value={data.written} note={data.closed > 0 ? `${Math.round((data.written / data.closed) * 100)}% of closed` : undefined} tone={data.closed > data.written ? T.warn : undefined} />
            <Tile label="Signed" value={data.signed} tone={data.signed < data.written ? T.warn : T.good} />
          </div>
          <Panel flush>
            {rows.length === 0 ? <Empty>No incident has closed in this time.</Empty> : (
              <Table minWidth={720}>
                <thead><tr><Th>Incident</Th><Th>Closed</Th><Th>Report</Th><Th>Signed by</Th><Th right>Recommendations</Th></tr></thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.incidentId} onClick={() => navigate(`/command/${r.incidentId}?tab=after`)} style={{ cursor: 'pointer' }}>
                      <Td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: severityTone(r.severity) }} /><span style={{ fontFamily: T.mono }}>{r.number}</span><span style={{ fontSize: 11, color: T.subtle }}>{SEVERITY_WORDS[r.severity] ?? `P${r.severity}`}</span></span><div style={{ fontSize: 11.5, color: T.muted }}>{r.isSensitive ? 'A private report' : r.words}</div></Td>
                      <Td muted>{fmtDate(r.closedAt)}</Td>
                      <Td>{r.status === 2 ? <Pill tone="good">Signed</Pill> : r.status === 1 ? <Pill tone="info">Written</Pill> : <Pill tone="warn">Not written</Pill>}</Td>
                      <Td>{r.signedBy ?? <span style={{ color: T.subtle }}>—</span>}</Td>
                      <Td right mono>{r.recommendations}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
