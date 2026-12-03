/**
 * Data quality — an honest account of how well the module knows the roads.
 *
 * <p>With no cameras and no tracking devices, most roads run on "usual" speeds. This page says how many, road by road, so
 * nobody mistakes the module for a live feed and so the busiest roads can be corrected first. It does not report an
 * "accuracy" figure, because nothing here is measured against the real road. Once phones are sharing it can say one
 * thing that is measured: how far the usual speed for an hour sits from what phones actually did, which is a gap in the
 * guess, not an error in the phones.</p>
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Card, ErrorNote, Loading, PageHeader } from '../components/ui';
import { trafficApi, type Quality } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { Figure, SourceBar, err } from './trafficParts';

export function TrafficQuality({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const [data, setData] = useState<Quality | null>(null);
  const [error, setError] = useState<string | null>(null);
  void identity;

  useEffect(() => {
    trafficApi.quality().then(setData).catch((caught: unknown) => setError(err(caught, 'Could not load data quality.')));
  }, []);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="Data quality" subtitle="How much of what people see is a measurement, how much is a report, and how much is the usual guess for the hour." />

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 16 }}>
        <Figure label="Roads on usual only" value={`${data.roadsUsualOnlyPercent}%`} tone={data.roadsUsualOnlyPercent > 80 ? 'warn' : undefined} note="No report or closure lifted them in the last day" />
        <Figure label="Reports approved, 7 days" value={data.approvedReports7d} />
        <Figure label="Reports rejected, 7 days" value={data.rejectedReports7d} />
        {data.typicalErrorPercent !== null ? (
          <Figure label="Usual vs phones" value={`${data.typicalErrorPercent}%`} tone={data.typicalErrorPercent > 25 ? 'warn' : undefined} note="Typical gap between the usual speed and what phones did" />
        ) : null}
        <Figure label="Median wait to approve" value={data.medianAgeMinutes === null ? '—' : `${data.medianAgeMinutes} min`} note="How long a report waits for staff" />
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>What this does not tell you</div>
        <p style={{ margin: '8px 0 0', fontSize: 13.5, color: t.textMuted, lineHeight: 1.65, maxWidth: 760 }}>
          {data.note}
          {data.sharingOn ? '' : ' Live speeds from phones are not switched on, so the live share on every road is 0%.'}
          {' '}The way to improve it is to set real usual speeds on the busiest roads on the{' '}
          <Link to="/traffic/roads" style={{ color: t.brand }}>Roads and speeds</Link> page and to approve reports promptly.
        </p>
      </Card>

      <Card pad={0}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: t.text }}>Roads, by where their speed comes from</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>Over the last 24 hours. The weakest-founded roads are first.</div>
        </div>
        {data.roads.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted }}>No roads yet.</div>
        ) : data.roads.map(r => (
          <div key={r.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 1fr) minmax(160px, 2fr) 130px', gap: 16, alignItems: 'center', padding: '12px 20px', borderBottom: `1px solid ${t.border}` }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{r.name}</div>
            <SourceBar live={r.livePercent} reported={r.reportedPercent} usual={r.usualPercent} />
            <div style={{ fontSize: 12, color: t.textMuted, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
              {r.usualPercent}% usual · {r.reportedPercent}% reported
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 18, padding: '12px 20px', fontSize: 12.5, color: t.textMuted, flexWrap: 'wrap' }}>
          <Key colour={t.success} label="Live phones" />
          <Key colour={t.warning} label="Reports and closures" />
          <Key colour={t.borderStrong} label="Usual for the hour" />
        </div>
      </Card>
    </>
  );
}

function Key({ colour, label }: { colour: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: colour }} />{label}
    </span>
  );
}
