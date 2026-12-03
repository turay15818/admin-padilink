/**
 * What the rider screens share: how a rider's status is coloured, how long they have waited, the plate as it is painted on a vehicle.
 * A status is always its word as well as its colour.
 */
import type { CSSProperties } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Pill } from '../components/ui';
import { mono } from '../theme/theme';

export const RIDER_TABS: { status: number | null; label: string; empty: string }[] = [
  { status: 1, label: 'Waiting', empty: 'Nobody is waiting. New applications appear here, oldest first.' },
  { status: 2, label: 'Approved', empty: 'No rider is approved yet.' },
  { status: 3, label: 'Declined', empty: 'Nobody has been declined.' },
  { status: 4, label: 'Suspended', empty: 'No rider is paused.' },
  { status: null, label: 'All', empty: 'No rider has applied yet.' },
];

export function StatusPill({ status, name }: { status: number; name: string }) {
  return <Pill tone={status === 2 ? 'success' : status === 1 ? 'warning' : status === 3 ? 'danger' : 'neutral'}>{name}</Pill>;
}

export const waitingWords = (m: number) => (m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`);

export function Plate({ children, size = 13 }: { children: string; size?: number }) {
  const { t } = useTheme();
  const style: CSSProperties = {
    display: 'inline-block', padding: '2px 9px', borderRadius: 6, border: `2px solid ${t.text}`, color: t.text,
    fontFamily: mono, fontWeight: 800, fontSize: size, letterSpacing: 1.2, whiteSpace: 'nowrap',
  };
  return <span style={style}>{children}</span>;
}

export function Initials({ name, size = 36 }: { name: string; size?: number }) {
  const { t } = useTheme();
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('');
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: size / 2, background: t.brandSoft, color: t.brand, display: 'inline-grid', placeItems: 'center',
      fontSize: Math.round(size * 0.36), fontWeight: 800, flexShrink: 0,
    }}>{letters}</span>
  );
}

export const tabButton = (t: ReturnType<typeof useTheme>['t'], active: boolean): CSSProperties => ({
  padding: '8px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  border: `1px solid ${active ? t.brand : t.borderStrong}`, background: active ? t.brandSoft : t.surface, color: active ? t.brand : t.text,
});
