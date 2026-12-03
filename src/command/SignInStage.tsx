/**
 * The wall behind the command centre's front door.
 *
 * Before anyone signs in, this says what the place is: a report lands, the right institutions
 * are found, and their responders are sent — police, ambulance, fire, disaster management and the
 * utilities, each on its own desk and each seeing only its own. It is an illustration that plays by
 * itself over a drawn Sierra Leone; nothing on it is live data, and it says so.
 *
 * Motion is CSS and one timer. With "reduce motion" set, the scene holds on its last frame
 * and the feed still reads. No emoji; the glyphs are drawn.
 */
import { useEffect, useMemo, useState } from 'react';
import { T } from './theme';
import { DISTRICT_PATHS, MAP_H, MAP_W, project } from './slMap';

type Kind = 'police' | 'medical' | 'fire' | 'disaster' | 'power' | 'water';

const KINDS: Record<Kind, { label: string; colour: string; glyph: string; fill?: boolean }> = {
  police: { label: 'Police and security', colour: '#8FA2FF', glyph: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z' },
  medical: { label: 'Ambulance and hospitals', colour: '#FF7A8A', glyph: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', fill: true },
  fire: { label: 'Fire force', colour: '#FFA14A', glyph: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z' },
  disaster: { label: 'Disaster management', colour: '#2DD4A0', glyph: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0' },
  power: { label: 'Electricity', colour: '#FACC15', glyph: 'M13 3L5 14h6l-1 7 8-11h-6z' },
  water: { label: 'Water', colour: '#38BDF8', glyph: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z' },
};

const px = (lon: number, lat: number): [number, number] => project(lon, lat);

type Place = { id: string; name: string; at: [number, number] };
const PLACES: Place[] = [
  { id: 'fr', name: 'Freetown', at: [-13.2, 8.47] }, { id: 'wl', name: 'Wellington', at: [-13.1, 8.43] },
  { id: 'pl', name: 'Port Loko', at: [-12.79, 8.77] }, { id: 'mk', name: 'Makeni', at: [-12.04, 8.89] },
  { id: 'bo', name: 'Bo', at: [-11.74, 7.96] }, { id: 'ke', name: 'Kenema', at: [-11.19, 7.88] },
  { id: 'kd', name: 'Koidu', at: [-10.97, 8.64] }, { id: 'kb', name: 'Kabala', at: [-11.55, 9.59] },
  { id: 'mo', name: 'Moyamba', at: [-12.43, 8.16] },
];
const place = (id: string) => PLACES.find(p => p.id === id)!;

/** Desks. Each stands in a place; the little offsets keep a town's desks from sitting on each other. */
type Desk = { id: string; kind: Kind; name: string; town: string; dx: number; dy: number };
const DESKS: Desk[] = [
  { id: 'fr-pol', kind: 'police', name: 'Police operations', town: 'fr', dx: -16, dy: -10 },
  { id: 'fr-med', kind: 'medical', name: 'Ambulance 12', town: 'fr', dx: -22, dy: 12 },
  { id: 'fr-fire', kind: 'fire', name: 'Fire force', town: 'fr', dx: 0, dy: 20 },
  { id: 'fr-dis', kind: 'disaster', name: 'Disaster management', town: 'fr', dx: 14, dy: -14 },
  { id: 'fr-pow', kind: 'power', name: 'Electricity control', town: 'fr', dx: 18, dy: 8 },
  { id: 'pl-pol', kind: 'police', name: 'Port Loko police', town: 'pl', dx: 0, dy: 0 },
  { id: 'mk-fire', kind: 'fire', name: 'Makeni fire station', town: 'mk', dx: -14, dy: 10 },
  { id: 'mk-med', kind: 'medical', name: 'Makeni ambulance', town: 'mk', dx: 14, dy: 10 },
  { id: 'mk-pol', kind: 'police', name: 'Makeni police', town: 'mk', dx: 0, dy: -14 },
  { id: 'bo-pow', kind: 'power', name: 'Bo electricity depot', town: 'bo', dx: -14, dy: 8 },
  { id: 'bo-pol', kind: 'police', name: 'Bo police', town: 'bo', dx: 12, dy: -6 },
  { id: 'ke-dis', kind: 'disaster', name: 'Kenema disaster desk', town: 'ke', dx: -12, dy: -4 },
  { id: 'ke-pol', kind: 'police', name: 'Kenema police', town: 'ke', dx: 12, dy: 8 },
  { id: 'kd-wat', kind: 'water', name: 'Koidu water works', town: 'kd', dx: 0, dy: 0 },
  { id: 'kb-med', kind: 'medical', name: 'Kabala hospital', town: 'kb', dx: 0, dy: 0 },
  { id: 'mo-pol', kind: 'police', name: 'Moyamba police', town: 'mo', dx: 0, dy: 0 },
];
const deskAt = (d: Desk): [number, number] => { const [x, y] = px(...place(d.town).at); return [x + d.dx, y + d.dy]; };

type Scenario = { title: string; where: string; at: [number, number]; severity: 1 | 2 | 3; kind: Kind; desks: string[]; lines: string[] };
const SCENARIOS: Scenario[] = [
  { title: 'Road crash, two vehicles', where: 'Wellington', at: [-13.08, 8.41], severity: 1, kind: 'medical', desks: ['fr-med', 'fr-pol'], lines: ['Ambulance 12 dispatched', 'Traffic police on the way'] },
  { title: 'Building fire', where: 'Makeni', at: [-12.06, 8.86], severity: 1, kind: 'fire', desks: ['mk-fire', 'mk-med', 'mk-pol'], lines: ['Fire station turned out', 'Ambulance on standby'] },
  { title: 'Flooding on the river road', where: 'Kenema', at: [-11.22, 7.85], severity: 2, kind: 'disaster', desks: ['ke-dis', 'ke-pol'], lines: ['Disaster desk opened a response', 'Police closing the road'] },
  { title: 'Power line down', where: 'Bo', at: [-11.77, 7.93], severity: 2, kind: 'power', desks: ['bo-pow', 'bo-pol'], lines: ['Electricity crew assigned', 'Police holding the scene'] },
  { title: 'Water main burst', where: 'Koidu', at: [-10.99, 8.62], severity: 3, kind: 'water', desks: ['kd-wat'], lines: ['Water works crew assigned'] },
  { title: 'Medical emergency, rural clinic', where: 'Kabala', at: [-11.52, 9.55], severity: 2, kind: 'medical', desks: ['kb-med'], lines: ['Hospital transport dispatched'] },
];
const SEV = ['', 'P1', 'P2', 'P3'];
const SEV_COLOUR = ['', T.severity[0], T.severity[1], T.severity[2]];

type FeedItem = { key: number; time: string; text: string; kind: Kind; sev?: number; strong?: boolean };

const CSS = `
@keyframes cc-aurora-a { 0% { transform: translate3d(-6%, -4%, 0) scale(1); } 50% { transform: translate3d(8%, 6%, 0) scale(1.15); } 100% { transform: translate3d(-6%, -4%, 0) scale(1); } }
@keyframes cc-aurora-b { 0% { transform: translate3d(6%, 8%, 0) scale(1.1); } 50% { transform: translate3d(-8%, -6%, 0) scale(1); } 100% { transform: translate3d(6%, 8%, 0) scale(1.1); } }
@keyframes cc-ping { 0% { r: 3; opacity: .95; } 100% { r: 46; opacity: 0; } }
@keyframes cc-core { 0% { opacity: 0; transform: scale(.2); } 20% { opacity: 1; transform: scale(1); } 85% { opacity: 1; } 100% { opacity: 0; } }
@keyframes cc-draw { from { stroke-dashoffset: 1; opacity: 0; } 8% { opacity: 1; } to { stroke-dashoffset: 0; opacity: 1; } }
@keyframes cc-fade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } }
@keyframes cc-travel { 0% { offset-distance: 0%; opacity: 0; } 10% { opacity: 1; } 90% { opacity: 1; } 100% { offset-distance: 100%; opacity: 0; } }
@keyframes cc-arrive { 0% { transform: scale(1); opacity: .9; } 100% { transform: scale(2.6); opacity: 0; } }
@keyframes cc-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes cc-blink { 50% { opacity: .25; } }
.cc-ping { animation: cc-ping 2.2s ease-out both; }
.cc-ping.b { animation-delay: .5s; }
.cc-core { transform-box: fill-box; transform-origin: center; animation: cc-core 5.2s ease-out both; }
.cc-line { stroke-dasharray: 1; animation: cc-draw 1s cubic-bezier(.3,.7,.2,1) both, cc-fade 5.2s linear both; }
.cc-dot { offset-rotate: 0deg; animation: cc-travel 1s linear both; }
.cc-arrive { transform-box: fill-box; transform-origin: center; animation: cc-arrive 1.1s ease-out both; }
.cc-scene { animation: cc-fade 5.2s linear both; }
.cc-feed { animation: cc-rise .45s cubic-bezier(.2,.8,.2,1) both; }
.cc-live { animation: cc-blink 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .cc-ping, .cc-core, .cc-line, .cc-dot, .cc-arrive, .cc-scene, .cc-feed, .cc-live, .cc-aurora { animation: none !important; }
  .cc-dot, .cc-arrive { display: none; }
  .cc-line { stroke-dashoffset: 0; opacity: 1; }
}
`;

export function Glyph({ kind, size = 14, colour }: { kind: Kind; size?: number; colour?: string }) {
  const k = KINDS[kind];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <path d={k.glyph} fill={k.fill ? colour ?? k.colour : 'none'} stroke={colour ?? k.colour} strokeWidth={k.fill ? 0 : 2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SignInStage() {
  const [index, setIndex] = useState(0);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const scene = SCENARIOS[index];

  // One timer per scenario: the report, the routing, the dispatches; then the next one.
  useEffect(() => {
    const stamp = () => new Date().toISOString().slice(11, 19);
    let n = 0;
    const push = (text: string, kind: Kind, extra?: Partial<FeedItem>) => setFeed(f => [{ key: Date.now() * 10 + (n++ % 10), time: stamp(), text, kind, ...extra }, ...f].slice(0, 9));
    const s = SCENARIOS[index];
    const timers: number[] = [];
    push(`${s.title} · ${s.where}`, s.kind, { sev: s.severity, strong: true });
    timers.push(window.setTimeout(() => push(`Routed to ${s.desks.length} ${s.desks.length === 1 ? 'desk' : 'desks'}`, s.kind), 1100));
    s.lines.forEach((line, i) => {
      const d = DESKS.find(x => x.id === s.desks[i]) ?? DESKS.find(x => x.id === s.desks[0])!;
      timers.push(window.setTimeout(() => push(line, d.kind), 2100 + i * 700));
    });
    timers.push(window.setTimeout(() => setIndex(i => (i + 1) % SCENARIOS.length), 5200));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [index]);

  const active = useMemo(() => new Set(scene.desks), [scene]);
  const activeKinds = useMemo(() => new Set(scene.desks.map(id => DESKS.find(d => d.id === id)!.kind)), [scene]);
  const [ix, iy] = px(...scene.at);
  const towns = useMemo(() => PLACES.map(p => ({ ...p, xy: px(...p.at) })), []);

  return (
    <div style={{ position: 'relative', display: 'grid', gap: 14, minHeight: 0 }}>
      <style>{CSS}</style>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(240px, 1fr)', gap: 14, alignItems: 'stretch' }}>
        {/* the wall */}
        <div style={{ position: 'relative', borderRadius: 16, border: `1px solid ${T.line2}`, background: 'linear-gradient(160deg, rgba(18,27,42,.82), rgba(9,14,23,.92))', backdropFilter: 'blur(6px)', overflow: 'hidden', boxShadow: '0 30px 80px -30px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,255,255,.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: `1px solid ${T.line}`, fontSize: 10.5, letterSpacing: 1.1, textTransform: 'uppercase', color: T.muted }}>
            <span className="cc-live" style={{ width: 7, height: 7, borderRadius: 7, background: T.good, boxShadow: `0 0 10px ${T.good}` }} />
            <span>The wall</span><span style={{ flex: 1 }} /><span style={{ color: T.subtle }}>Illustration · not live data</span>
          </div>
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label="An illustrated map of Sierra Leone with reports arriving and responders being sent" preserveAspectRatio="xMidYMid meet" style={{ display: 'block', height: 'min(52vh, 440px)', width: 'auto', aspectRatio: `${MAP_W} / ${MAP_H}` }}>
            <defs>
              <radialGradient id="cc-land" gradientUnits="userSpaceOnUse" cx={MAP_W * 0.45} cy={MAP_H * 0.5} r={MAP_H * 0.75}><stop offset="0" stopColor="#16233A" /><stop offset="1" stopColor="#0C1523" /></radialGradient>
              <pattern id="cc-dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#22324B" /></pattern>
            </defs>
            <rect x="0" y="0" width={MAP_W} height={MAP_H} fill="url(#cc-dots)" opacity=".7" />
            {Object.entries(DISTRICT_PATHS).map(([slug, d]) => <path key={slug} d={d} fill="url(#cc-land)" stroke="#2A3F61" strokeWidth="0.9" strokeLinejoin="round" />)}
            {/* towns */}
            {towns.map(t => (
              <g key={t.id}>
                <circle cx={t.xy[0]} cy={t.xy[1]} r="2.2" fill="#3A5070" />
                <text x={t.xy[0]} y={t.xy[1] + (t.id === 'fr' ? 40 : t.id === 'wl' ? 0 : 33)} textAnchor={t.id === 'fr' ? 'start' : 'middle'} dx={t.id === 'fr' ? -22 : 0} fontSize="9.5" fill="#5F7391" letterSpacing=".6" style={{ textTransform: 'uppercase', display: t.id === 'wl' ? 'none' : undefined }}>{t.name}</text>
              </g>
            ))}
            {/* the scenario, replayed each time the index changes */}
            <g key={index} className="cc-scene">
              {scene.desks.map((id, i) => {
                const d = DESKS.find(x => x.id === id)!;
                const [dx, dy] = deskAt(d);
                const mx = (ix + dx) / 2 + (dy - iy) * 0.18, my = (iy + dy) / 2 - (dx - ix) * 0.18;
                const path = `M${ix} ${iy} Q${mx.toFixed(1)} ${my.toFixed(1)} ${dx} ${dy}`;
                const delay = 1.1 + i * 0.35;
                return (
                  <g key={id}>
                    <path className="cc-line" pathLength={1} d={path} fill="none" stroke={KINDS[d.kind].colour} strokeWidth="1.6" strokeLinecap="round" style={{ animationDelay: `${delay}s, 0s` }} />
                    <circle className="cc-dot" r="3.2" cx="0" cy="0" fill="#fff" style={{ offsetPath: `path('${path}')`, animationDelay: `${delay + 0.7}s`, opacity: 0 }} />
                    <circle className="cc-arrive" cx={dx} cy={dy} r="11" fill="none" stroke={KINDS[d.kind].colour} strokeWidth="1.5" style={{ animationDelay: `${delay + 1.55}s`, opacity: 0 }} />
                  </g>
                );
              })}
              <circle className="cc-ping" cx={ix} cy={iy} r="3" fill="none" stroke={SEV_COLOUR[scene.severity]} strokeWidth="1.5" />
              <circle className="cc-ping b" cx={ix} cy={iy} r="3" fill="none" stroke={SEV_COLOUR[scene.severity]} strokeWidth="1.5" />
              <circle className="cc-core" cx={ix} cy={iy} r="5.5" fill={SEV_COLOUR[scene.severity]} stroke="#0B1220" strokeWidth="2" />
            </g>
            {/* desks */}
            {DESKS.map(d => {
              const [x, y] = deskAt(d);
              const k = KINDS[d.kind];
              const on = active.has(d.id);
              return (
                <g key={d.id} style={{ transition: 'opacity .4s' }} opacity={on ? 1 : 0.62}>
                  <circle cx={x} cy={y} r="10.5" fill="#0B1220" stroke={k.colour} strokeWidth={on ? 1.8 : 1} style={{ transition: 'stroke-width .3s' }} />
                  <g transform={`translate(${x - 6.4} ${y - 6.4}) scale(.535)`}><path d={k.glyph} fill={k.fill ? k.colour : 'none'} stroke={k.colour} strokeWidth={k.fill ? 0 : 2.2} strokeLinecap="round" strokeLinejoin="round" /></g>
                </g>
              );
            })}
          </svg>
        </div>

        {/* the feed */}
        <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 16, border: `1px solid ${T.line}`, background: 'rgba(13,20,32,.62)', backdropFilter: 'blur(6px)', overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', borderBottom: `1px solid ${T.line}`, fontSize: 10.5, letterSpacing: 1.1, textTransform: 'uppercase', color: T.muted }}>What the desks see</div>
          <div style={{ display: 'grid', alignContent: 'start', gap: 0, flex: 1, minHeight: 0 }} aria-live="off">
            {feed.map(item => (
              <div key={item.key} className="cc-feed" style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr)', gap: 9, padding: '9px 14px', borderBottom: `1px solid ${T.line}`, background: item.strong ? 'rgba(255,255,255,.025)' : 'transparent' }}>
                <div style={{ paddingTop: 1 }}><Glyph kind={item.kind} size={15} /></div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 10, color: T.subtle }}>
                    <span className="cc-num" style={{ fontFamily: T.mono }}>{item.time}</span>
                    {item.sev ? <span style={{ fontWeight: 700, color: SEV_COLOUR[item.sev], border: `1px solid ${SEV_COLOUR[item.sev]}55`, borderRadius: 4, padding: '0 4px', letterSpacing: 0.5 }}>{SEV[item.sev]}</span> : null}
                  </div>
                  <div style={{ fontSize: 12.5, color: item.strong ? T.text : T.muted, fontWeight: item.strong ? 600 : 400, lineHeight: 1.35, marginTop: 1 }}>{item.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* who is on the wall */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(KINDS) as Kind[]).map(k => {
          const on = activeKinds.has(k);
          return (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 11px 6px 9px', borderRadius: 999, border: `1px solid ${on ? KINDS[k].colour + '88' : T.line}`, background: on ? KINDS[k].colour + '1A' : 'rgba(13,20,32,.5)', color: on ? T.text : T.muted, fontSize: 12, transition: 'all .35s' }}>
              <Glyph kind={k} size={14} />{KINDS[k].label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The slow colour behind everything: two blurred washes drifting, so the page is never still and never loud. */
export function Aurora() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <div className="cc-aurora" style={{ position: 'absolute', width: '70%', height: '60%', left: '-10%', top: '-8%', borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(34,211,238,.20), transparent)', filter: 'blur(40px)', animation: 'cc-aurora-a 26s ease-in-out infinite' }} />
      <div className="cc-aurora" style={{ position: 'absolute', width: '60%', height: '55%', right: '-12%', bottom: '-10%', borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(255,107,44,.16), transparent)', filter: 'blur(48px)', animation: 'cc-aurora-b 32s ease-in-out infinite' }} />
    </div>
  );
}
