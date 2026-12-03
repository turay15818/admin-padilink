/**
 * Traffic overview — whether the module is open, which parts of it are, and what needs a look.
 *
 * <p>There are no cameras or tracking devices behind this module. What it shows people is what each road usually does at
 * that hour, adjusted by reports staff have approved and closures staff have published, and the page says so in the
 * "where the numbers come from" panel rather than leaving anyone to assume a live feed.</p>
 *
 * <p>Two kinds of switch. The module itself is a feature and is moved by a super administrator, like every feature. The
 * parts inside it are moved here, by anybody with the traffic permission. Every move asks why.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Toasts, useToasts } from '../components/ui';
import { trafficApi, type Overview, type Readiness, type SampleStatus, type SwitchRow } from '../api/traffic';
import { ReadinessBanner } from './TrafficReadiness';
import type { AdminIdentity } from '../api/admin';
import { Figure, ReasonDialog, SourceBar, Toggle, err, levelStyle } from './trafficParts';

export function TrafficOverview({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [data, setData] = useState<Overview | null>(null);
  const [sample, setSample] = useState<SampleStatus | null>(null);
  const [ready, setReady] = useState<Readiness | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [module, setModule] = useState(false);
  const [flip, setFlip] = useState<SwitchRow | null>(null);
  const [number, setNumber] = useState<SwitchRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(() => {
    Promise.all([trafficApi.overview(), trafficApi.sampleStatus()])
      .then(([o, s]) => { setData(o); setSample(s); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load traffic.')));
    // The check is a convenience here; if it cannot be worked out the rest of the page still opens.
    trafficApi.readiness().then(setReady).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data || !sample) return <Loading />;

  const switches = data.switches.filter(s => s.kind === 'switch' && s.key !== 'traffic.sharing');
  const sharing = data.switches.find(s => s.key === 'traffic.sharing');
  const numbers = data.switches.filter(s => s.kind === 'number' && !['traffic.minphones', 'traffic.keeprawhours', 'traffic.keepspeedsmonths'].includes(s.key));

  const loadSample = () => {
    setBusy(true);
    trafficApi.sampleSeed()
      .then(s => { setSample(s); push('Sample network loaded.'); load(); })
      .catch((caught: unknown) => push(err(caught, 'That did not load.'), 'error'))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <PageHeader
        title="Traffic"
        subtitle="The slow-traffic map, journey times, other routes and road reports. It ships off. Open it when the roads and their usual speeds are right."
        action={(
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Pill tone={data.moduleOn ? 'success' : 'neutral'}>{data.moduleOn ? 'Module on' : 'Module off'}</Pill>
            <Button tone={data.moduleOn ? 'ghost' : 'primary'} disabled={!identity.isSuperAdmin} title={identity.isSuperAdmin ? undefined : 'Only a super administrator opens or closes a module'}
              onClick={() => setModule(true)}>
              {data.moduleOn ? 'Switch the module off' : 'Switch the module on'}
            </Button>
          </div>
        )}
      />

      {ready ? <div style={{ marginBottom: 16 }}><ReadinessBanner data={ready} compact /></div> : null}

      {!data.hasNetwork ? (
        <Card style={{ marginBottom: 16, borderColor: levelStyle(t, 2).line }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>There is no road network yet</div>
          <p style={{ margin: '6px 0 12px', fontSize: 13.5, color: t.textMuted, lineHeight: 1.6, maxWidth: 680 }}>
            A map needs roads. Import the main roads for an area from OpenStreetMap, load the sample Freetown network to see the module working with starting-guess speeds, or add your own places and roads.
            The sample is labelled as sample everywhere and can be removed in one move.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button tone="primary" disabled={busy} onClick={loadSample}>{busy ? 'Loading…' : 'Load the sample Freetown network'}</Button>
            <Link to="/traffic/roads" style={{ textDecoration: 'none' }}><Button>Import or add roads</Button></Link>
          </div>
        </Card>
      ) : null}

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 16 }}>
        <Figure label="Roads on the map" value={data.segments} note={`${data.places} places joined by roads`} />
        <Figure label="Roads with set speeds" value={`${data.roadsWithData}`} note={data.segments > 0 ? `of ${data.segments}. The rest use the starting guess.` : undefined} />
        <Figure label="Reports waiting" value={data.reportsWaiting} tone={data.reportsWaiting > 0 ? 'warn' : undefined} note="For staff to approve or reject" />
        <Figure label="Closures live now" value={data.closuresActive} />
        <Figure label="Phones sharing" value={data.phonesSharing} note={sharing?.on ? 'In the last 10 minutes' : 'Phone sharing is off'} />
      </div>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
        <Card pad={0}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>What people can use</div>
            <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>Each switch turns one part on or off for everybody. The module itself must be on as well.</div>
          </div>
          {switches.map(s => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: `1px solid ${t.border}` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{s.label}</div>
                <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.5 }}>{s.description}</div>
              </div>
              <Toggle on={s.on} label={s.label} onChange={() => setFlip(s)} />
            </div>
          ))}
          {sharing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{sharing.label}</div>
                <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.5 }}>
                  {sharing.description} Changed on the <Link to="/traffic/privacy" style={{ color: t.brand }}>Privacy and security</Link> page, because loosening it needs a second administrator.
                </div>
              </div>
              <Pill tone={sharing.on ? 'warning' : 'neutral'}>{sharing.on ? 'On' : 'Off'}</Pill>
            </div>
          ) : null}
        </Card>

        <div style={{ display: 'grid', gap: 16 }}>
          <Card>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Where the numbers come from</div>
            <div style={{ marginTop: 12 }}><SourceBar live={data.sources.livePercent} reported={data.sources.reportedPercent} usual={data.sources.usualPercent} height={12} /></div>
            <div style={{ display: 'grid', gap: 8, marginTop: 14, fontSize: 13.5 }}>
              <SourceLine colour={t.success} label="Live phones" value={data.sources.livePercent} note={data.sources.livePercent > 0 ? undefined : sharing?.on ? 'no road has enough phones yet' : 'sharing is off'} />
              <SourceLine colour={t.warning} label="Reports and closures" value={data.sources.reportedPercent} />
              <SourceLine colour={t.borderStrong} label="Usual for this hour" value={data.sources.usualPercent} />
            </div>
            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: t.textMuted, lineHeight: 1.55 }}>
              People see the same split on the map: a small tag on every road says whether its speed is usual, reported or closed.
            </p>
          </Card>

          <Card>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Needs a look</div>
            {data.attention.length === 0 ? (
              <p style={{ margin: '10px 0 0', fontSize: 13.5, color: t.textMuted }}>Nothing is waiting.</p>
            ) : (
              <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
                {data.attention.map((a, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, color: t.text, lineHeight: 1.5 }}>
                    <span aria-hidden style={{ width: 9, height: 9, borderRadius: 5, marginTop: 6, flexShrink: 0, background: a.level >= 3 ? t.danger : a.level === 2 ? t.warning : t.textSubtle }} />
                    <span>{a.text}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card style={{ marginTop: 16 }} pad={0}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>How it behaves</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>The numbers behind the switches. Privacy limits are on the Privacy and security page.</div>
        </div>
        {numbers.map(s => (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{s.label}</div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2, lineHeight: 1.5 }}>{s.description}</div>
            </div>
            <strong style={{ fontSize: 16, color: t.text, minWidth: 28, textAlign: 'right' }}>{s.number}</strong>
            <Button size="sm" onClick={() => setNumber(s)}>Change</Button>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>Sample network</div>
            <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 2 }}>
              {sample.loaded ? `${sample.places} sample places and ${sample.segments} sample roads are loaded.` : 'Not loaded.'}
            </div>
          </div>
          {sample.loaded
            ? <Button size="sm" tone="danger" onClick={() => setRemoving(true)}>Remove sample</Button>
            : <Button size="sm" disabled={busy} onClick={loadSample}>Load sample</Button>}
        </div>
      </Card>

      {module ? (
        <ReasonDialog
          title={`Switch the traffic module ${data.moduleOn ? 'off' : 'on'}`}
          intro={data.moduleOn
            ? 'The map, journey times and report buttons stop appearing and the API stops answering for them. Staff pages here keep working.'
            : <>Everybody can then see the parts switched on below. Before you do, check the roads and their usual speeds on <Link to="/traffic/roads" style={{ color: t.brand }}>Roads and speeds</Link>: until they are set, people see starting-guess speeds.</>}
          verb={data.moduleOn ? 'Switch off' : 'Switch on'} tone={data.moduleOn ? 'danger' : 'primary'}
          onClose={() => setModule(false)}
          onSubmit={reason => trafficApi.setSwitch('traffic', data.moduleOn ? 'false' : 'true', reason).then(o => { setData(o); push(`Traffic switched ${o.moduleOn ? 'on' : 'off'}.`); })}
        />
      ) : null}

      {flip ? (
        <ReasonDialog
          title={`Switch ${flip.label.toLowerCase()} ${flip.on ? 'off' : 'on'}`}
          intro={flip.description}
          verb={flip.on ? 'Switch off' : 'Switch on'} tone={flip.on ? 'danger' : 'primary'}
          onClose={() => setFlip(null)}
          onSubmit={reason => trafficApi.setSwitch(flip.key, flip.on ? 'false' : 'true', reason).then(o => { setData(o); push('Saved.'); })}
        />
      ) : null}

      {number ? <NumberDialog row={number} onClose={() => setNumber(null)} onDone={o => { setData(o); push('Saved.'); }} /> : null}

      {removing ? (
        <ReasonDialog
          title="Remove the sample network" verb="Remove it" tone="danger"
          intro="Removes the sample places and roads, with their usual speeds, reports and closures. Roads you added yourself stay. If one of yours uses a sample place, nothing is removed and you are told which."
          onClose={() => setRemoving(false)}
          onSubmit={() => trafficApi.samplePurge().then(s => { setSample(s); push('Sample network removed.'); load(); })}
        />
      ) : null}

      <Toasts toasts={toasts} />
    </>
  );
}

function SourceLine({ colour, label, value, note }: { colour: string; label: string; value: number; note?: string }) {
  const { t } = useTheme();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: colour }} />
      <span style={{ flex: 1, color: t.text }}>{label}{note ? <span style={{ color: t.textSubtle }}> · {note}</span> : null}</span>
      <strong style={{ fontVariantNumeric: 'tabular-nums', color: t.text }}>{value}%</strong>
    </div>
  );
}

function NumberDialog({ row, onClose, onDone }: { row: SwitchRow; onClose: () => void; onDone: (o: Overview) => void }) {
  const { t } = useTheme();
  const [value, setValue] = useState(String(row.number ?? ''));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setBusy(true); setError(null);
    trafficApi.setSwitch(row.key, value.trim(), reason.trim())
      .then(o => { onDone(o); onClose(); })
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };
  return (
    <Modal title={row.label} onClose={onClose} width={480}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>{row.description}</div>
      <Field label="New value"><Input value={value} onChange={setValue} autoFocus type="number" /></Field>
      <Field label="Why" hint="Kept with the change in the audit log."><Input value={reason} onChange={setReason} placeholder="Say it in a sentence." /></Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || value.trim() === '' || reason.trim().length < 3} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
