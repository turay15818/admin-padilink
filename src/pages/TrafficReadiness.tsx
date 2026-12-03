/**
 * Go-live check — is the module fit to open to the public?
 *
 * <p>Worked out from the live system each time the page opens, never ticked by hand. Items in "Must have" stop the module
 * being called ready (no real roads, nothing to choose, a broken sealing key, a changed audit record). The rest are
 * warnings said plainly. What cannot be known from here, such as whether the server can reach the internet or whether
 * two people hold the traffic permission, is not listed as passed.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Card, ErrorNote, Loading, PageHeader, timeAgo } from '../components/ui';
import { trafficApi, type Readiness, type ReadinessItem } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { err } from './trafficParts';
import type { Theme } from '../theme/theme';

const GROUPS = ['Must have', 'Accuracy', 'People and safety'];

function tone(t: Theme, status: ReadinessItem['status']) {
  return status === 'ok' ? { fg: t.success, bg: t.successSoft, word: 'Done' }
    : status === 'warn' ? { fg: t.warning, bg: t.warningSoft, word: 'Check' }
      : { fg: t.danger, bg: t.dangerSoft, word: 'To do' };
}

function Mark({ status }: { status: ReadinessItem['status'] }) {
  const { t } = useTheme();
  const c = tone(t, status);
  return (
    <span aria-hidden style={{ width: 26, height: 26, borderRadius: 13, background: c.bg, border: `1.5px solid ${c.fg}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke={c.fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {status === 'ok' ? <path d="M3 7.5l2.6 2.6L11 4.5" /> : status === 'warn' ? <path d="M7 3v5M7 10.6v.4" /> : <path d="M4 4l6 6M10 4l-6 6" />}
      </svg>
    </span>
  );
}

/** The verdict as a banner. Used here, and as a short card on the Traffic overview. */
export function ReadinessBanner({ data, compact }: { data: Readiness; compact?: boolean }) {
  const { t } = useTheme();
  const c = data.verdict === 'ready' ? { fg: t.success, bg: t.successSoft } : data.verdict === 'almost' ? { fg: t.warning, bg: t.warningSoft } : { fg: t.danger, bg: t.dangerSoft };
  return (
    <div style={{ background: c.bg, border: `1px solid ${c.fg}`, borderRadius: 14, padding: compact ? '14px 18px' : '20px 24px', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontSize: compact ? 15.5 : 20, fontWeight: 800, color: t.text }}>{data.headline}</div>
        <div style={{ fontSize: 13, color: t.textMuted, marginTop: 4 }}>
          {data.ok} done{data.warn > 0 ? ` · ${data.warn} to check` : ''}{data.todo > 0 ? ` · ${data.todo} to do` : ''}
        </div>
      </div>
      {compact ? <Link to="/traffic/readiness" style={{ textDecoration: 'none' }}><Button size="sm">See the list</Button></Link> : null}
    </div>
  );
}

export function TrafficReadiness({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const [data, setData] = useState<Readiness | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  void identity;

  const load = useCallback(() => {
    setBusy(true);
    trafficApi.readiness().then(v => { setData(v); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not check.')))
      .finally(() => setBusy(false));
  }, []);
  useEffect(load, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader
        title="Go-live check"
        subtitle="Worked out from the live system every time you open this page. Nothing here is ticked by hand."
        action={<Button disabled={busy} onClick={load}>{busy ? 'Checking…' : 'Check again'}</Button>}
      />

      <div style={{ marginBottom: 16 }}><ReadinessBanner data={data} /></div>
      <div style={{ fontSize: 12.5, color: t.textSubtle, margin: '-6px 0 16px' }}>Checked {timeAgo(data.at)}.</div>

      {GROUPS.map(group => {
        const items = data.items.filter(i => i.group === group);
        if (items.length === 0) return null;
        return (
          <Card key={group} pad={0} style={{ marginBottom: 16 }}>
            <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
              <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>{group}</div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>
                {group === 'Must have' ? 'The module is not ready while any of these says To do.'
                  : group === 'Accuracy' ? 'How far people can trust the times they see.' : 'Who looks after it, and who can see what.'}
              </div>
            </div>
            {items.map(item => {
              const c = tone(t, item.status);
              return (
                <div key={item.key} style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '14px 20px', borderBottom: `1px solid ${t.border}` }}>
                  <Mark status={item.status} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: t.text }}>{item.title}</span>
                      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: c.fg }}>{c.word}</span>
                    </div>
                    <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginTop: 3, maxWidth: 720 }}>{item.detail}</div>
                  </div>
                  {item.link && item.status !== 'ok' ? <Link to={item.link} style={{ textDecoration: 'none' }}><Button size="sm">Open</Button></Link> : null}
                </div>
              );
            })}
          </Card>
        );
      })}

      <Card>
        <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>What this page cannot tell you</div>
        <ul style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13.5, color: t.textMuted, lineHeight: 1.75, maxWidth: 760 }}>
          <li>Whether the server is allowed to reach the internet. The first OpenStreetMap import answers that.</li>
          <li>Whether two different people hold the traffic permission. Without a second one, phone sharing can never be switched on.</li>
          <li>Whether the API running in production has all the latest database changes applied. Check that after each release.</li>
          <li>Whether the speeds are right. Only the journey checks measure that, and only for the journeys somebody has timed.</li>
        </ul>
      </Card>
    </>
  );
}
