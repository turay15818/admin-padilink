/**
 * The console frame: navy rail on the left in both themes, content on the right.
 * The rail carries the brand mark drawn as SVG so it needs no asset pipeline and stays
 * crisp at any zoom.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';
import { setSession } from '../api/client';
import { Forbidden } from '../pages/ErrorPage';
import { adminApi, SETTINGS_CHANGED, type AdminIdentity, type PlatformStatus } from '../api/admin';
import { NAV, activeItem, find, type NavCategory, type NavItem } from './nav';

export function VacancyMark({ size = 30, onNavy = true }: { size?: number; onNavy?: boolean }) {
  const short = onNavy ? '#FFFFFF' : '#2A4E82';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="Vacancy">
      <path d="M17.00 47.00 L39.00 71.00" stroke={short} strokeWidth="15" strokeLinecap="round" fill="none" />
      <path d="M39.00 71.00 L85.00 17.00" stroke="#FF6B2C" strokeWidth="15" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Shell({ identity }: { identity: AdminIdentity }) {
  const { t, name, toggle } = useTheme();

  // A refusal from the API replaces the page, and navigating anywhere clears it. Held here
  // rather than in each screen because every screen would otherwise need the same twelve lines,
  // and the ones that forgot would be the ones somebody hit.
  const location = useLocation();
  const [forbidden, setForbidden] = useState<string | null>(null);

  useEffect(() => {
    const onForbidden = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setForbidden(typeof detail === 'string' ? detail : '');
    };
    window.addEventListener('vacancy:forbidden', onForbidden);
    return () => window.removeEventListener('vacancy:forbidden', onForbidden);
  }, []);

  useEffect(() => { setForbidden(null); }, [location.pathname]);
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: t.bg }}>
      {/* rail */}
      {/* 100dvh rather than 100vh: on a laptop they are the same, but a console opened on a
          tablet or a phone browser measures 100vh against the viewport WITHOUT the address
          bar, which puts Sign out underneath it. overflow: hidden keeps the header and the
          footer pinned while the middle scrolls. */}
      <aside style={{
        width: 232, flexShrink: 0, background: t.railBg, color: t.railText,
        display: 'flex', flexDirection: 'column', position: 'sticky', top: 0,
        height: '100dvh', overflow: 'hidden',
      }}>
        <div style={{ padding: '20px 18px', display: 'flex', alignItems: 'center', gap: 11 }}>
          <VacancyMark />
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>Vacancy</div>
            <div style={{ fontSize: 10.5, letterSpacing: 1.6, color: t.railMuted, fontWeight: 700 }}>ADMIN</div>
          </div>
        </div>

        <Rail />

        <div style={{ padding: 14, borderTop: '1px solid rgba(255,255,255,.10)' }}>
          {/* Your own name is the way into your own settings — where people look for it. */}
          <NavLink
            to="/account"
            style={({ isActive }) => ({
              display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10,
              textDecoration: 'none', marginBottom: 10,
              background: isActive ? t.railActive : 'transparent',
            })}
          >
            <Icon name="account" size={17} color={t.railMuted} />
            <span style={{ minWidth: 0 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: t.railText, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {identity.name}
              </span>
              <span style={{ fontSize: 11, color: t.railMuted }}>
                {identity.isSuperAdmin ? 'Super administrator' : 'Administrator'}
              </span>
            </span>
          </NavLink>
          <button
            onClick={() => { setSession(null); navigate('/'); }}
            style={{
              width: '100%', padding: '8px 10px', borderRadius: 9, cursor: 'pointer',
              background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.16)',
              color: t.railText, fontSize: 12.5, fontWeight: 700, fontFamily: 'inherit',
            }}
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* content */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header style={{
          height: 58, borderBottom: `1px solid ${t.border}`, background: t.surface,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          padding: '0 22px', position: 'sticky', top: 0, zIndex: 30,
        }}>
          <Crumb />
          <Button
            size="sm"
            tone="subtle"
            onClick={toggle}
            title={name === 'dark' ? 'Switch to light' : 'Switch to dark'}
          >
            {name === 'dark' ? '☀ Light' : '☾ Dark'}
          </Button>
        </header>
        <ClosedBanner />
        <main style={{ padding: 22, flex: 1 }}>
          {forbidden !== null ? <Forbidden path={forbidden || undefined} /> : <Outlet />}
        </main>
      </div>
    </div>
  );
}


const OPEN_KEY = 'vacancy.admin.rail.open';

function readOpen(): string[] | null {
  try {
    const raw = window.localStorage.getItem(OPEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : null;
  } catch { return null; }
}
function saveOpen(ids: string[]) {
  try { window.localStorage.setItem(OPEN_KEY, JSON.stringify(ids)); } catch { /* the rail still works without a memory */ }
}

/**
 * The rail: ten categories, each a heading that opens and closes, with a finder above them.
 *
 * Twenty-eight flat links hid the shape of the console; grouping showed the shape but left
 * everything open, so the rail was still two screens tall. Now only what you are working in is
 * open. The category holding the screen you are on opens by itself and stays marked when you
 * close it, which is the answer to "where am I", and the finder is the answer to "where is it":
 * type a word you remember (police, chiefdom, refund) and it lists every screen that mentions it.
 */
function Rail() {
  const { t } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const here = useMemo(() => activeItem(location.pathname), [location.pathname]);
  const [open, setOpen] = useState<string[]>(() => readOpen() ?? []);
  const [query, setQuery] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => find(query), [query]);
  const searching = query.trim().length > 0;

  // Opening a screen from anywhere (a link in a page, the finder, the address bar) opens its category.
  useEffect(() => {
    const id = here?.category.id;
    if (id) setOpen(current => (current.includes(id) ? current : [...current, id]));
  }, [here?.category.id]);

  useEffect(() => { saveOpen(open); }, [open]);

  // "/" goes to the finder from anywhere that is not a text field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        box.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggle = (id: string) => setOpen(current => (current.includes(id) ? current.filter(x => x !== id) : [...current, id]));
  const allOpen = open.length >= NAV.length;
  const go = (to: string) => { setQuery(''); navigate(to); };

  const link = (item: NavItem, nested: boolean) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.to === '/'}
      title={item.hint}
      onClick={() => setQuery('')}
      aria-current={here?.item.to === item.to ? 'page' : undefined}
      style={() => {
        const on = here?.item.to === item.to;
        return {
          display: 'flex', alignItems: 'center', gap: 10, padding: nested ? '7px 10px' : '9px 10px', borderRadius: 8,
          textDecoration: 'none', fontSize: 13, fontWeight: on ? 800 : 600,
          color: on ? t.railText : t.railMuted, background: on ? t.railActive : 'transparent',
        };
      }}
    >
      <Icon name={item.icon} size={16} />
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
    </NavLink>
  );

  const body = (category: NavCategory) => {
    let last: string | undefined;
    return category.items.map(item => {
      const heading = item.section && item.section !== last ? item.section : null;
      last = item.section;
      return (
        <div key={item.to}>
          {heading ? (
            <div style={{ fontSize: 10, letterSpacing: 1.1, fontWeight: 800, textTransform: 'uppercase', color: t.railMuted, opacity: 0.62, padding: '8px 10px 3px' }}>{heading}</div>
          ) : null}
          {link(item, true)}
        </div>
      );
    });
  };

  return (
    <>
      <div style={{ padding: '2px 12px 8px' }}>
        <label style={{ position: 'relative', display: 'block' }}>
          <span style={{ position: 'absolute', left: 10, top: 9, color: t.railMuted, pointerEvents: 'none' }}><Icon name="search" size={15} /></span>
          <input
            ref={box}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') { setQuery(''); box.current?.blur(); }
              if (event.key === 'Enter' && hits[0]) go(hits[0].item.to);
            }}
            placeholder="Find a screen"
            aria-label="Find a screen"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '8px 30px 8px 31px', borderRadius: 9, fontSize: 13, fontFamily: 'inherit',
              background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.14)', color: t.railText, outline: 'none',
            }}
          />
          {searching ? (
            <button type="button" onClick={() => { setQuery(''); box.current?.focus(); }} aria-label="Clear" style={{ position: 'absolute', right: 6, top: 6, width: 24, height: 24, display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', color: t.railMuted, cursor: 'pointer' }}>
              <Icon name="close" size={13} />
            </button>
          ) : (
            <span aria-hidden="true" style={{ position: 'absolute', right: 9, top: 8, fontSize: 11, fontWeight: 800, color: t.railMuted, border: '1px solid rgba(255,255,255,.2)', borderRadius: 5, padding: '0 6px', lineHeight: '17px' }}>/</span>
          )}
        </label>
      </div>

      {/* minHeight: 0 and overflowY are a pair, and neither works alone. A flex child defaults to
          min-height: auto, so it refuses to shrink below its own content and grows straight past the
          bottom of the rail; minHeight: 0 lets it shrink, overflowY gives the rest somewhere to go. */}
      <nav aria-label="Console" style={{ padding: '2px 12px 10px', display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {searching ? (
          hits.length === 0 ? (
            <div style={{ padding: '14px 10px', fontSize: 12.5, lineHeight: 1.55, color: t.railMuted }}>
              No screen matches &ldquo;{query.trim()}&rdquo;. Try a shorter word, such as police, refund or chiefdom.
            </div>
          ) : (
            hits.map(({ category, item }) => (
              <div key={item.to}>
                {link(item, false)}
                <div style={{ padding: '0 10px 6px 36px', fontSize: 11, color: t.railMuted, opacity: 0.7 }}>{category.title}{item.section ? ` · ${item.section}` : ''}</div>
              </div>
            ))
          )
        ) : (
          <>
            {NAV.map(category => {
              const isOpen = open.includes(category.id);
              const holds = here?.category.id === category.id;
              const panel = `rail-${category.id}`;
              return (
                <div key={category.id} style={{ display: 'flex', flexDirection: 'column' }}>
                  <button
                    type="button"
                    onClick={() => toggle(category.id)}
                    aria-expanded={isOpen}
                    aria-controls={panel}
                    title={category.blurb}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 10px', borderRadius: 8, cursor: 'pointer',
                      background: 'transparent', border: 'none', fontFamily: 'inherit', textAlign: 'left',
                      color: holds || isOpen ? t.railText : t.railMuted,
                    }}
                  >
                    <Icon name={category.icon} size={17} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13.5, fontWeight: 800, letterSpacing: -0.1 }}>{category.title}</span>
                      {isOpen ? <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: t.railMuted, opacity: 0.8 }}>{category.blurb}</span> : null}
                    </span>
                    {holds && !isOpen ? <span aria-label="You are in here" style={{ width: 7, height: 7, borderRadius: 7, background: '#FF6B2C', flexShrink: 0 }} /> : null}
                    {!isOpen ? <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.55, fontVariantNumeric: 'tabular-nums' }}>{category.items.length}</span> : null}
                    <span style={{ display: 'grid', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', opacity: 0.7 }}><Icon name="chevron" size={14} /></span>
                  </button>
                  {isOpen ? (
                    <div id={panel} style={{ margin: '1px 0 6px 17px', paddingLeft: 8, borderLeft: '1px solid rgba(255,255,255,.14)', display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {body(category)}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setOpen(allOpen ? (here ? [here.category.id] : []) : NAV.map(c => c.id))}
              style={{ margin: '8px 10px 0', padding: '6px 0', background: 'transparent', border: 'none', color: t.railMuted, fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left', opacity: 0.8 }}
            >
              {allOpen ? 'Close all categories' : 'Open all categories'}
            </button>
          </>
        )}
      </nav>
    </>
  );
}

/** Where you are, in the header: category, then screen. Both are links, so one click goes back up. */
function Crumb() {
  const { t } = useTheme();
  const location = useLocation();
  const here = useMemo(() => activeItem(location.pathname), [location.pathname]);
  if (!here) return <span />;
  const first = here.category.items[0];
  const deeper = location.pathname.replace(/\/+$/, '') !== here.item.to;
  return (
    <nav aria-label="You are here" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>
      <Link to={first.to} style={{ color: t.textMuted, textDecoration: 'none', fontWeight: 600 }}>{here.category.title}</Link>
      <span style={{ color: t.textSubtle }} aria-hidden="true">/</span>
      {deeper ? <Link to={here.item.to} style={{ color: t.textMuted, textDecoration: 'none', fontWeight: 600 }}>{here.item.label}</Link> : <strong style={{ color: t.text, fontWeight: 800 }}>{here.item.label}</strong>}
      {deeper ? <><span style={{ color: t.textSubtle }} aria-hidden="true">/</span><strong style={{ color: t.text, fontWeight: 800 }}>Detail</strong></> : null}
    </nav>
  );
}

/**
 * A band across every screen while the platform is shut.
 *
 * Maintenance mode is the one setting whose danger is forgetting it. Somebody switches it on
 * at eleven at night, the migration finishes, everybody goes to bed, and the platform is
 * closed until a customer complains — which is not a monitoring system, it is luck. So it is
 * impossible to be anywhere in this console and not see it, and the way out is in the banner.
 */
function ClosedBanner() {
  const { t } = useTheme();
  const [status, setStatus] = useState<PlatformStatus | null>(null);

  useEffect(() => {
    const read = () => { void adminApi.platformStatus().then(setStatus).catch(() => {}); };
    read();
    // Polled, so somebody else closing the platform still shows up here within the minute —
    // and nudged, so the person who just closed it does not sit looking at a screen that has
    // not caught up at the exact moment they need to see that it worked.
    const timer = setInterval(read, 60_000);
    window.addEventListener(SETTINGS_CHANGED, read);
    return () => { clearInterval(timer); window.removeEventListener(SETTINGS_CHANGED, read); };
  }, []);

  if (!status?.maintenance) return null;

  return (
    <div
      data-maintenance
      style={{
        background: t.danger, color: '#fff', padding: '10px 22px',
        display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
        fontSize: 13, fontWeight: 600, position: 'sticky', top: 58, zIndex: 29,
      }}
    >
      <span>The platform is closed. Nothing can be booked, posted or applied for.</span>
      {status.message ? (
        <span style={{ fontWeight: 400, opacity: .9 }}>People are being told: “{status.message}”</span>
      ) : null}
      <Link
        to="/settings"
        style={{
          marginLeft: 'auto', color: '#fff', fontWeight: 800, fontSize: 12.5,
          textDecoration: 'underline', whiteSpace: 'nowrap',
        }}
      >
        Open it again
      </Link>
    </div>
  );
}
