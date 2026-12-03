/**
 * The small parts every traffic screen shares: how a level is coloured, how a basis is named, a switch, a reason box.
 *
 * <p>Level colours come from the theme's status tokens, not their own palette, so light and dark both hold. A level is
 * always shown with its word as well as its colour, and a basis always with its word: a colour alone is not an answer
 * to "how do we know".</p>
 */
import { useState, type ReactNode } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, ErrorNote, Field, Modal, Textarea } from '../components/ui';
import type { Theme } from '../theme/theme';

export const LEVEL_WORDS: Record<number, string> = { 0: 'Closed', 1: 'Clear', 2: 'Moderate', 3: 'Heavy', 4: 'Stopped' };
export const BASIS_WORDS: Record<number, string> = { 1: 'Usual', 2: 'Reported', 3: 'Live', 4: 'Closure' };
export const BASIS_MEANING: Record<number, string> = {
  1: 'What this road usually does at this hour. A good guess, not a measurement.',
  2: 'People on the road said so, and staff agreed.',
  3: 'Phones that chose to share their speed, when enough of them agree.',
  4: 'Staff published a closure or event.',
};

export const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

/** Foreground, background and border for a traffic level. */
export function levelStyle(t: Theme, level: number): { fg: string; bg: string; line: string } {
  switch (level) {
    case 1: return { fg: t.success, bg: t.successSoft, line: t.success };
    case 2: return { fg: t.warning, bg: t.warningSoft, line: t.warning };
    case 3: return { fg: t.accent, bg: t.accentSoft, line: t.accent };
    case 4: return { fg: t.danger, bg: t.dangerSoft, line: t.danger };
    default: return { fg: t.text, bg: t.surfaceMuted, line: t.borderStrong };
  }
}

export function LevelPill({ level, children }: { level: number; children?: ReactNode }) {
  const { t } = useTheme();
  const s = levelStyle(t, level);
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999,
      background: s.bg, color: s.fg, border: `1px solid ${s.line}`, fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap',
    }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: s.fg }} />
      {children ?? LEVEL_WORDS[level] ?? 'Unknown'}
    </span>
  );
}

/** How we know a speed. Small and always present, so a guess is never mistaken for a measurement. */
export function BasisTag({ basis }: { basis: number }) {
  const { t } = useTheme();
  return (
    <span title={BASIS_MEANING[basis]} style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: 6, background: t.surfaceMuted, color: t.textMuted,
      border: `1px solid ${t.border}`, fontSize: 11, fontWeight: 800, letterSpacing: 0.3, textTransform: 'uppercase',
    }}>
      {BASIS_WORDS[basis] ?? '—'}
    </span>
  );
}

/** A real switch: a button with a role, not a checkbox dressed up. */
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  const { t } = useTheme();
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      style={{
        width: 44, height: 26, borderRadius: 13, padding: 3, border: `1px solid ${on ? t.success : t.borderStrong}`,
        background: on ? t.success : t.surfaceMuted, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
        display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', flexShrink: 0,
        transition: 'background .15s ease, border-color .15s ease',
      }}
    >
      <span style={{ width: 18, height: 18, borderRadius: 9, background: on ? '#fff' : t.textSubtle, boxShadow: '0 1px 2px rgba(0,0,0,.25)' }} />
    </button>
  );
}

/** Every change to traffic is kept with a reason, so the reason is asked for before the change, not after. */
export function ReasonDialog({ title, intro, verb, tone = 'primary', hint, onClose, onSubmit }: {
  title: string; intro?: ReactNode; verb: string; tone?: 'primary' | 'danger'; hint?: string;
  onClose: () => void; onSubmit: (reason: string) => Promise<unknown>;
}) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true); setError(null);
    onSubmit(reason.trim()).then(onClose).catch((caught: unknown) => setError(err(caught, 'That did not save.'))).finally(() => setBusy(false));
  };
  return (
    <Modal title={title} onClose={onClose} width={500}>
      {intro ? <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>{intro}</div> : null}
      <Field label="Why" hint={hint ?? 'Kept with the change in the audit log, and read back weeks later when somebody asks.'}>
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="Say it in a sentence." />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone={tone} disabled={busy || reason.trim().length < 3} onClick={go}>{busy ? 'Saving…' : verb}</Button>
      </Actions>
    </Modal>
  );
}

/** A figure with its label above and an optional line beneath. Plain, because most of these screens are read, not admired. */
export function Figure({ label, value, note, tone }: { label: string; value: ReactNode; note?: string; tone?: 'warn' | 'bad' }) {
  const { t } = useTheme();
  const colour = tone === 'bad' ? t.danger : tone === 'warn' ? t.warning : t.text;
  return (
    <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: '14px 16px', boxShadow: t.shadow }}>
      <div style={{ fontSize: 11.5, fontWeight: 800, color: t.textSubtle, letterSpacing: 0.5, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: colour, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {note ? <div style={{ fontSize: 12, color: t.textMuted, marginTop: 3, lineHeight: 1.45 }}>{note}</div> : null}
    </div>
  );
}

/** A thin stacked bar of live, reported and usual. Usual is drawn quietest, because it is the weakest claim. */
export function SourceBar({ live, reported, usual, height = 10 }: { live: number; reported: number; usual: number; height?: number }) {
  const { t } = useTheme();
  const parts = [
    { v: live, c: t.success, k: 'Live' },
    { v: reported, c: t.warning, k: 'Reported' },
    { v: usual, c: t.borderStrong, k: 'Usual' },
  ];
  return (
    <div role="img" aria-label={`Live ${live}%, reported ${reported}%, usual ${usual}%`}
      style={{ display: 'flex', height, borderRadius: height / 2, overflow: 'hidden', gap: 2, background: t.surfaceMuted, width: '100%' }}>
      {parts.map(p => (p.v > 0 ? <div key={p.k} style={{ width: `${p.v}%`, background: p.c }} /> : null))}
    </div>
  );
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function whenWords(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${clock(iso)}`;
}

/** Local date-time text for an <input type="datetime-local">, from an ISO instant. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
