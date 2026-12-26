/**
 * The services — the five programs the platform is made of, and the switch of each.
 *
 * <p>Each one runs by itself on a database of its own, so one can be down, restarted or switched off while the others go
 * on. This page is answered by whichever service is well, so it also works while core is the one that is down. Whatever is
 * done here takes a reason and is kept in the audit log. A service that falls over by itself is started again without
 * anybody; the buttons are for one that is up and still not right.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Card, Cell, ErrorNote, Loading, PageHeader, Pill, Row, Table, Toasts, useToasts, fmtDateTime, timeAgo } from '../components/ui';
import { Sparkline } from '../components/ops/Sparkline';
import { duration, ms, useChart } from '../components/ops/chartTokens';
import { servicesApi, type ServiceAction, type ServicesReport, type ServiceState } from '../api/services';
import { Figure, ReasonDialog, err } from './trafficParts';

const CONDITION: Record<number, { word: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  1: { word: 'Up', tone: 'success' }, 2: { word: 'Slow', tone: 'warning' }, 3: { word: 'Starting', tone: 'info' },
  4: { word: 'Down', tone: 'danger' }, 5: { word: 'Switched off', tone: 'neutral' }, 6: { word: 'No database', tone: 'danger' },
};
const VERB: Record<ServiceAction, { button: string; done: string }> = {
  restart: { button: 'Restart', done: 'is restarting' }, stop: { button: 'Switch off', done: 'is switched off' }, start: { button: 'Switch on', done: 'is starting' },
};
const EVERY = 5_000;
const gb = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

export function Services() {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [data, setData] = useState<ServicesReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ action: ServiceAction; service: ServiceState | null } | null>(null);

  const load = useCallback(() => {
    servicesApi.report()
      .then(r => { setData(r); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not ask how the services are.')));
  }, []);
  useEffect(() => {
    load();
    const tick = window.setInterval(() => { if (!document.hidden) load(); }, EVERY);
    return () => window.clearInterval(tick);
  }, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading label="Asking the services…" />;

  const { services, server } = data;
  const well = services.filter(s => s.condition <= 2).length;
  const sum = (pick: (s: ServiceState) => number) => services.reduce((total, s) => total + pick(s), 0);
  const nearlyFull = server.connectionsUsed !== null && server.connectionsMost !== null && server.connectionsUsed > server.connectionsMost * 0.8;

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="The programs behind the platform. Each runs by itself, so one can be down or restarted while the others go on. One that falls over is started again without you."
        action={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {data.grafanaUrl ? <Out href={data.grafanaUrl}>Charts in Grafana</Out> : null}
            {data.split ? <Button onClick={() => setAsking({ action: 'restart', service: null })}>Restart all, one by one</Button> : null}
          </div>
        }
      />

      {error ? <div style={{ marginBottom: 16 }}><ErrorNote message={`${error} What is below is from ${timeAgo(data.at)}.`} /></div> : null}

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 16 }}>
        {data.split ? (
          <>
            <Figure label="Working" value={`${well} of ${services.length}`} note={`Platform up for ${duration((Date.parse(data.at) - Date.parse(data.since)) / 1000)}`} tone={well < services.length ? 'bad' : undefined} />
            <Figure label="Requests" value={sum(s => s.requestsPerMinute).toLocaleString()} note="a minute" />
            <Figure label="Failed" value={sum(s => s.errorsPerMinute).toLocaleString()} note="a minute" tone={sum(s => s.errorsPerMinute) > 0 ? 'warn' : undefined} />
          </>
        ) : null}
        <Figure label="Memory free" value={server.memoryFreeMb === null ? '—' : gb(server.memoryFreeMb)}
          note={[server.memoryTotalMb === null ? null : `of ${gb(server.memoryTotalMb)}`, data.split ? `services use ${gb(sum(s => s.memoryMb))}` : null].filter(Boolean).join(', ')}
          tone={server.memoryFreeMb !== null && server.memoryTotalMb !== null && server.memoryFreeMb < server.memoryTotalMb * 0.1 ? 'bad' : undefined} />
        <Figure label="Disk free" value={server.diskFreeMb === null ? '—' : gb(server.diskFreeMb)} tone={server.diskFreeMb !== null && server.diskFreeMb < 2048 ? 'bad' : undefined} />
        {server.connectionsUsed !== null && server.connectionsMost !== null ? (
          <Figure label="Connections" value={`${server.connectionsUsed} of ${server.connectionsMost}`} note={nearlyFull ? 'Database connections, nearly all in use' : 'to the databases'} tone={nearlyFull ? 'bad' : undefined} />
        ) : null}
      </div>

      {data.split ? (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 430px), 1fr))', marginBottom: 16 }}>
          {services.map(s => <ServiceCard key={s.code} s={s} docs={data.docsOpen} onAsk={action => setAsking({ action, service: s })} />)}
        </div>
      ) : (
        <Card style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Everything runs as one program here</div>
          <div style={{ fontSize: 13, color: t.textMuted, marginTop: 6, lineHeight: 1.6 }}>
            Services__Split is false on this server, so there is nothing to restart one by one. Take that setting away to run the five apart.
          </div>
        </Card>
      )}

      {data.events.length > 0 ? (
        <Card pad={0}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>What happened</div>
            <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>Since the platform was last started, {fmtDateTime(data.since)}. The audit log keeps what people did for good.</div>
          </div>
          <Table head={['When', 'Service', 'What']}>
            {data.events.map((e, i) => (
              <Row key={`${e.at}-${i}`}>
                <Cell style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(e.at)}</Cell>
                <Cell><strong>{e.service}</strong></Cell>
                <Cell style={{ color: e.bad ? t.danger : t.textMuted }}>{e.what}</Cell>
              </Row>
            ))}
          </Table>
        </Card>
      ) : null}

      {asking ? (
        <ReasonDialog
          title={asking.service ? `${VERB[asking.action].button} ${asking.service.name}` : 'Restart all, one by one'}
          intro={introOf(asking.action, asking.service)}
          verb={VERB[asking.action].button}
          tone={asking.action === 'stop' ? 'danger' : 'primary'}
          onClose={() => setAsking(null)}
          onSubmit={reason => servicesApi.act(asking.service?.code ?? 'all', asking.action, reason).then(() => {
            push(asking.service ? `${asking.service.name} ${VERB[asking.action].done}` : 'The services are restarting, one after the other');
            load();
          })}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function introOf(action: ServiceAction, service: ServiceState | null): string {
  if (!service) return 'Each one restarts when the one before it is back, so only one is away at a time. If one does not come back, the rest are left as they are.';
  if (action === 'start') return `${service.name} starts again and its pages open for everybody. This takes some seconds.`;
  if (action === 'restart') return 'What it is in the middle of gets finished first. Whoever asks for something meanwhile waits a few seconds and does not see it. The other services go on.';
  return `${service.about}: all of it stops for everybody, and says it is switched off, until somebody switches it on here. The other services go on.${service.code === 'emergency' ? ' While this is off, a person in danger cannot reach a desk through the app.' : ''}`;
}

function ServiceCard({ s, docs, onAsk }: { s: ServiceState; docs: boolean; onAsk: (action: ServiceAction) => void }) {
  const { t } = useTheme();
  const chart = useChart();
  const { word, tone } = CONDITION[s.condition] ?? CONDITION[4];
  const { copy } = s.details ?? { copy: null };
  const waiting = (copy?.waiting ?? 0) + (s.details?.kept ?? 0);
  const off = s.condition === 5;

  return (
    <Card>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>{s.name}</span>
            <Pill tone={tone}>{word}</Pill>
          </div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 4, lineHeight: 1.5 }}>{s.about}</div>
        </div>
        {s.elsewhere ? <span style={{ fontSize: 12.5, color: t.textMuted }}>Runs on another machine</span> : (
          <div style={{ display: 'flex', gap: 8 }}>
            {off ? <Button size="sm" tone="primary" onClick={() => onAsk('start')}>Switch on</Button> : (
              <>
                <Button size="sm" onClick={() => onAsk('restart')}>Restart</Button>
                <Button size="sm" tone="danger" disabled={!s.mayStop} title={s.mayStop ? undefined : 'The last one that runs. With it off, this page could not switch the others on.'} onClick={() => onAsk('stop')}>Switch off</Button>
              </>
            )}
          </div>
        )}
      </div>

      {s.words === 'Working.' ? null : <div style={{ fontSize: 13, color: t.text, marginTop: 10, lineHeight: 1.5 }}>{s.words}</div>}

      {off ? null : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 14, marginTop: 14 }}>
            <Sparkline label="Requests" color={chart.slot1} points={s.lastHour.map(m => m.requests)} format={v => v.toLocaleString()} />
            <Sparkline label="Speed" color={chart.slot2} points={s.lastHour.map(m => m.slowMs)} format={ms} />
            <Sparkline label="MB used" color={chart.slot3} points={s.lastHour.map(m => m.memoryMb)} format={v => v.toLocaleString()} />
          </div>
          <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px 14px', margin: '14px 0 0', paddingTop: 12, borderTop: `1px solid ${t.border}` }}>
            <Fact name="Failed a minute" bad={s.errorsPerMinute > 0}>{s.errorsPerMinute}</Fact>
            <Fact name="Processor">{s.cpuPercent}%</Fact>
            <Fact name="Up since">{s.since ? `${fmtDateTime(s.since)}${s.restarts > 0 ? `, started ${s.restarts + 1} times` : ''}` : '—'}</Fact>
            <Fact name="Database" bad={s.condition === 6}>{s.details ? `${s.details.database}, ${gb(s.details.databaseMb)}, answers in ${ms(s.details.databaseMs)}` : 'No answer'}</Fact>
            {copy ? <Fact name="Core database" bad={copy.awaySince !== null}>{copy.awaySince ? `Away since ${fmtDateTime(copy.awaySince)}; works from its copy` : `There; copy is from ${copy.followedAt ? timeAgo(copy.followedAt) : 'not yet'}`}</Fact> : null}
            {waiting > 0 ? <Fact name="Waiting to be handed over">{waiting}</Fact> : null}
            {copy && copy.refused > 0 ? <Fact name="Refused by core" bad>{copy.refused}; a developer has to look in core_copy.refused</Fact> : null}
            <Fact name="Build">{s.details ? `${s.details.version} UTC` : '—'}</Fact>
            {docs ? <Fact name="For developers"><Out href={servicesApi.docsUrl(s.code)}>API pages</Out></Fact> : null}
          </dl>
        </>
      )}
    </Card>
  );
}

function Fact({ name, bad, children }: { name: string; bad?: boolean; children: React.ReactNode }) {
  const { t } = useTheme();
  return (
    <div>
      <dt style={{ fontSize: 11.5, color: t.textSubtle, fontWeight: 700 }}>{name}</dt>
      <dd style={{ margin: '2px 0 0', fontSize: 12.5, color: bad ? t.danger : t.text, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{children}</dd>
    </div>
  );
}

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  const { t } = useTheme();
  return <a href={href} target="_blank" rel="noreferrer" style={{ color: t.brand, fontWeight: 700, fontSize: 13 }}>{children}</a>;
}
