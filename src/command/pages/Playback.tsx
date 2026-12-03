/**
 * Playback: the incident again, from the first report to the last event.
 *
 * Nothing here is invented. The pin is where the report said it was; the reporter's line is their
 * own phone's pings; each responder's line is the positions their phone sent while they held an
 * assignment on this incident, no closer together than twenty seconds. The scrubber moves a clock;
 * every marker sits where its track says it was at that second, and the list beside the map shows
 * what had happened by then. A private report plays its times but not its words, and a desk that may
 * not see the place sees the order of events without a map.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { commandApi, errorWords } from '../api';
import type { Playback, PlaybackTrack, TrackPoint } from '../packs';
import { T } from '../theme';
import { Btn, Empty, ErrorLine, Loading, Panel, Pill, Segmented } from '../ui';

const W = 640;
const H = 400;
const PAD = 34;

function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** Where a track says its owner was at a second: before the first fix, at the first; after the last, at the last; between, on the line. */
function at(points: TrackPoint[], seconds: number): { latitude: number; longitude: number; live: boolean } | null {
  if (points.length === 0) return null;
  if (seconds <= points[0].seconds) return { latitude: points[0].latitude, longitude: points[0].longitude, live: seconds >= points[0].seconds };
  const last = points[points.length - 1];
  if (seconds >= last.seconds) return { latitude: last.latitude, longitude: last.longitude, live: true };
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid].seconds <= seconds) lo = mid; else hi = mid; }
  const a = points[lo], b = points[hi];
  const span = b.seconds - a.seconds || 1;
  const k = (seconds - a.seconds) / span;
  return { latitude: a.latitude + (b.latitude - a.latitude) * k, longitude: a.longitude + (b.longitude - a.longitude) * k, live: true };
}

export function PlaybackTab({ incidentId }: { incidentId: string }) {
  const [data, setData] = useState<Playback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(0);
  const nowRef = useRef(0);

  useEffect(() => {
    let alive = true;
    commandApi.playback(incidentId).then(d => { if (alive) { setData(d); setNow(0); nowRef.current = 0; } }).catch(caught => { if (alive) setError(errorWords(caught, 'Could not load the playback.')); });
    return () => { alive = false; };
  }, [incidentId]);

  const duration = Math.max(1, data?.durationSeconds ?? 1);
  // Speed 0 means "fit": the whole incident in about thirty seconds, however long it was.
  const rate = speed === 0 ? Math.max(1, duration / 30) : speed;

  useEffect(() => {
    if (!playing || !data) return undefined;
    const timer = window.setInterval(() => {
      const next = Math.min(duration, nowRef.current + rate / 10);
      nowRef.current = next;
      setNow(next);
      if (next >= duration) setPlaying(false);
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, rate, duration, data]);

  const frame = useMemo(() => {
    if (!data || !data.located) return null;
    const lats: number[] = [], lons: number[] = [];
    data.frames.forEach(f => { if (f.latitude !== null && f.longitude !== null) { lats.push(f.latitude); lons.push(f.longitude); } });
    data.tracks.forEach(t => t.points.forEach(p => { lats.push(p.latitude); lons.push(p.longitude); }));
    if (lats.length === 0) return null;
    let minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
    // Give a lone pin some ground to stand on (about 400 m), and keep the plot true to shape.
    if (maxLat - minLat < 0.004) { const c = (maxLat + minLat) / 2; minLat = c - 0.002; maxLat = c + 0.002; }
    if (maxLon - minLon < 0.004) { const c = (maxLon + minLon) / 2; minLon = c - 0.002; maxLon = c + 0.002; }
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const spanX = (maxLon - minLon) * k, spanY = maxLat - minLat;
    const scale = Math.min((W - PAD * 2) / spanX, (H - PAD * 2) / spanY);
    const offX = (W - spanX * scale) / 2, offY = (H - spanY * scale) / 2;
    return {
      x: (lon: number) => offX + (lon - minLon) * k * scale,
      y: (lat: number) => H - offY - (lat - minLat) * scale,
      metresPerPx: (111_320 / scale),
    };
  }, [data]);

  if (error && !data) return <ErrorLine>{error}</ErrorLine>;
  if (!data) return <Loading />;

  const pin = data.frames.find(f => f.kind === 'pin');
  const seen = data.frames.filter(f => f.seconds <= now);
  const lastSeen = seen[seen.length - 1];
  const colourOf = (t: PlaybackTrack, i: number) => (t.kind === 'reporter' ? T.warn : T.series[(i + 1) % T.series.length]);

  // A scale bar of a round length that fits in a fifth of the plot.
  let bar: { px: number; label: string } | null = null;
  if (frame) {
    const target = (W / 5) * frame.metresPerPx;
    const round = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter(m => m <= target).pop() ?? 20;
    bar = { px: round / frame.metresPerPx, label: round >= 1000 ? `${round / 1000} km` : `${round} m` };
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(280px, 1fr)', gap: 12, alignItems: 'start' }}>
        <Panel title="Where they were" note={data.located ? `${data.tracks.length} ${data.tracks.length === 1 ? 'track' : 'tracks'}` : 'No map for this desk'} pad={0} flush>
          {!data.located || !frame ? <Empty>This report has no place this desk may see. The order of events is on the right.</Empty> : (
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Positions of the reporter and responders over time" style={{ display: 'block', width: '100%', height: 'auto', background: T.bg, borderRadius: T.radius }}>
              {[0.25, 0.5, 0.75].map(f => (
                <g key={f}>
                  <line x1={W * f} y1={0} x2={W * f} y2={H} stroke={T.line} strokeWidth={1} />
                  <line x1={0} y1={H * f} x2={W} y2={H * f} stroke={T.line} strokeWidth={1} />
                </g>
              ))}
              {data.tracks.map((t, i) => {
                const upTo = t.points.filter(p => p.seconds <= now);
                const here = at(t.points, now);
                const colour = colourOf(t, i);
                const faint = t.points.map(p => `${frame.x(p.longitude).toFixed(1)},${frame.y(p.latitude).toFixed(1)}`).join(' ');
                const done = [...upTo, ...(here && here.live ? [{ seconds: now, latitude: here.latitude, longitude: here.longitude }] : [])].map(p => `${frame.x(p.longitude).toFixed(1)},${frame.y(p.latitude).toFixed(1)}`).join(' ');
                return (
                  <g key={`${t.kind}-${t.name}-${i}`}>
                    {t.points.length > 1 ? <polyline points={faint} fill="none" stroke={colour} strokeOpacity={0.22} strokeWidth={2} strokeDasharray="3 4" strokeLinecap="round" strokeLinejoin="round" /> : null}
                    {upTo.length > 0 && t.points.length > 1 ? <polyline points={done} fill="none" stroke={colour} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /> : null}
                    {here && here.live ? (
                      <g>
                        <circle cx={frame.x(here.longitude)} cy={frame.y(here.latitude)} r={9} fill={colour} fillOpacity={0.18} />
                        <circle cx={frame.x(here.longitude)} cy={frame.y(here.latitude)} r={5} fill={colour} stroke={T.bg} strokeWidth={2} />
                      </g>
                    ) : null}
                  </g>
                );
              })}
              {pin && pin.latitude !== null && pin.longitude !== null ? (
                <g>
                  <circle cx={frame.x(pin.longitude)} cy={frame.y(pin.latitude)} r={13} fill={T.bad} fillOpacity={0.14} />
                  <rect x={frame.x(pin.longitude) - 5} y={frame.y(pin.latitude) - 5} width={10} height={10} transform={`rotate(45 ${frame.x(pin.longitude)} ${frame.y(pin.latitude)})`} fill={T.bad} stroke={T.bg} strokeWidth={2} />
                </g>
              ) : null}
              {bar ? (
                <g transform={`translate(${PAD - 10}, ${H - 16})`}>
                  <line x1={0} y1={0} x2={bar.px} y2={0} stroke={T.muted} strokeWidth={2} />
                  <line x1={0} y1={-4} x2={0} y2={4} stroke={T.muted} strokeWidth={2} />
                  <line x1={bar.px} y1={-4} x2={bar.px} y2={4} stroke={T.muted} strokeWidth={2} />
                  <text x={bar.px + 8} y={4} fill={T.muted} fontSize={11} fontFamily={T.mono}>{bar.label}</text>
                </g>
              ) : null}
              <text x={W - 12} y={20} textAnchor="end" fill={T.text} fontSize={16} fontWeight={600} fontFamily={T.mono}>{clock(now)}</text>
            </svg>
          )}
          {data.located && frame ? (
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: '8px 12px', borderTop: `1px solid ${T.line}`, fontSize: 11.5, color: T.muted }}>
              <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 9, height: 9, background: T.bad, transform: 'rotate(45deg)' }} />Reported here</span>
              {data.tracks.map((t, i) => <span key={`${t.kind}-${t.name}-${i}`} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 14, height: 3, borderRadius: 2, background: colourOf(t, i) }} />{t.name}</span>)}
              {data.tracks.length === 0 ? <span style={{ color: T.subtle }}>No positions were recorded after the report.</span> : null}
            </div>
          ) : null}
        </Panel>

        <Panel title="What had happened by then" note={`${seen.length} of ${data.frames.length}`} flush style={{ maxHeight: 480 }}>
          <div style={{ overflowY: 'auto', maxHeight: 440 }}>
            {data.frames.length === 0 ? <Empty>No events were recorded.</Empty> : data.frames.map((f, i) => {
              const done = f.seconds <= now;
              const current = f === lastSeen;
              return (
                <button key={i} type="button" onClick={() => { nowRef.current = f.seconds; setNow(f.seconds); setPlaying(false); }}
                  style={{ display: 'grid', gridTemplateColumns: '52px 1fr', gap: 8, width: '100%', textAlign: 'left', padding: '7px 12px', border: 'none', borderBottom: `1px solid ${T.line}`, background: current ? T.accentSoft : 'transparent', cursor: 'pointer', color: done ? T.text : T.subtle, opacity: done ? 1 : 0.55, font: 'inherit' }}>
                  <span className="cc-num" style={{ fontSize: 11.5, color: current ? T.accent : T.subtle }}>{clock(f.seconds)}</span>
                  <span style={{ fontSize: 12.5 }}>{f.words}{f.actor ? <span style={{ color: T.subtle }}> · {f.actor}</span> : null}</span>
                </button>
              );
            })}
          </div>
        </Panel>
      </div>

      <Panel>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Btn tone="primary" onClick={() => { if (now >= duration) { nowRef.current = 0; setNow(0); } setPlaying(p => !p); }}>{playing ? 'Pause' : now >= duration ? 'Replay' : 'Play'}</Btn>
          <input type="range" min={0} max={duration} step={1} value={Math.round(now)} aria-label="Time into the incident"
            onChange={e => { const v = Number(e.target.value); nowRef.current = v; setNow(v); }}
            style={{ flex: 1, minWidth: 200, accentColor: T.accent }} />
          <span className="cc-num" style={{ fontSize: 13, minWidth: 110, textAlign: 'right' }}>{clock(now)} / {clock(duration)}</span>
          <Segmented size="xs" value={speed} options={[[0, 'Fit'], [10, '10x'], [60, '60x'], [300, '300x']] as [number, string][]} onChange={setSpeed} />
        </div>
        {lastSeen ? <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}><Pill tone="accent" dot>Now</Pill><span>{lastSeen.words}</span></div> : null}
      </Panel>
    </div>
  );
}
