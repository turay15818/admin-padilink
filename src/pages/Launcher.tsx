/**
 * The floating button on the phone.
 *
 * What it offers is decided here, not in the app: each action is a tile or a ready-made question, and the
 * operator picks where it goes, who sees it, when, and in what order. The app can only open screens and run
 * functions it already has, so the lists below are the whole menu; a new screen or function appears here
 * with the app release that brings it. Taps are counted per action so the board can see what people use.
 * "Preview" shows what one kind of person would get on one screen, and says why each of the others is missing.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Actions, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Toasts, fmtDate, useToasts,
} from '../components/ui';
import {
  adminApi, type AdminIdentity, type LauncherAction, type LauncherAudience, type LauncherCatalogue, type LauncherKind,
  type LauncherPreview, type LauncherSettings, type LauncherWrite,
} from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

const KIND_WORDS: Record<LauncherKind, { label: string; hint: string }> = {
  route: { label: 'Opens a screen', hint: 'Takes the person to a screen the app already has.' },
  function: { label: 'Does something on the screen', hint: 'Runs a job in the screen they are on, like starting a listing or opening the map.' },
  ask: { label: 'Asks Padi', hint: 'A ready-made question. The person lands in Padi with it filled in.' },
  link: { label: 'Opens a web page or a call', hint: 'A https:// address, or a phone number written as tel:+23276000000.' },
};

const AUDIENCE_WORDS: Record<LauncherAudience, string> = {
  everyone: 'Everyone',
  signed_in: 'People signed in',
  guests: 'Guests only',
};

/** A date the API can read back, shown as the browser's own picker. */
function DateInput({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const { t } = useTheme();
  const local = value ? new Date(value).toISOString().slice(0, 10) : '';
  return (
    <input
      type="date"
      value={local}
      onChange={event => onChange(event.target.value ? new Date(`${event.target.value}T00:00:00Z`).toISOString() : null)}
      style={{
        width: '100%', boxSizing: 'border-box', padding: '10px 11px', borderRadius: 10,
        border: `1px solid ${t.borderStrong}`, background: t.surfaceMuted, color: t.text, fontSize: 13.5, fontFamily: 'inherit', outline: 'none',
      }}
    />
  );
}

export function Launcher({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [rows, setRows] = useState<LauncherAction[] | null>(null);
  const [catalogue, setCatalogue] = useState<LauncherCatalogue | null>(null);
  const [settings, setSettings] = useState<LauncherSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<LauncherAction | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<LauncherAction | null>(null);
  const canAct = identity.canManageContent;

  const load = useCallback(() => {
    Promise.all([adminApi.launcherActions(), adminApi.launcherCatalogue(), adminApi.launcherSettings()])
      .then(([actions, cat, set]) => { setRows(actions); setCatalogue(cat); setSettings(set); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the button.')));
  }, []);
  useEffect(load, [load]);

  if (error && !rows) return <ErrorNote message={error} />;
  if (!rows || !catalogue || !settings) return <Loading />;

  const live = rows.filter(row => row.live).length;
  const totalTaps = rows.reduce((sum, row) => sum + row.taps, 0);

  const move = (row: LauncherAction, by: number) => {
    const ids = rows.map(r => r.id);
    const from = ids.indexOf(row.id);
    const to = from + by;
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setBusy(true);
    adminApi.reorderLauncherActions(ids)
      .then(() => load())
      .catch((caught: unknown) => push(err(caught, 'Could not save the order.'), 'error'))
      .finally(() => setBusy(false));
  };

  const flip = (row: LauncherAction) => {
    setBusy(true);
    adminApi.setLauncherActionEnabled(row.id, !row.enabled)
      .then(() => { push(row.enabled ? `“${row.label}” is off.` : `“${row.label}” is on.`); load(); })
      .catch((caught: unknown) => push(err(caught, 'Could not change it.'), 'error'))
      .finally(() => setBusy(false));
  };

  const remove = (row: LauncherAction) => {
    setBusy(true);
    adminApi.deleteLauncherAction(row.id)
      .then(() => { push(`“${row.label}” is removed.`); setRemoving(null); load(); })
      .catch((caught: unknown) => push(err(caught, 'Could not remove it.'), 'error'))
      .finally(() => setBusy(false));
  };

  const top = Math.max(1, ...rows.map(row => row.taps));

  return (
    <>
      <PageHeader
        title="Floating button"
        subtitle={`The round button on the phone. ${live} of ${rows.length} actions are showing to somebody, with ${totalTaps.toLocaleString()} taps so far. Each person sees only what fits the screen they are on and who they are.`}
        action={canAct ? <Button tone="primary" onClick={() => setEditing('new')} disabled={rows.length >= catalogue.maxActions}>Add an action</Button> : undefined}
      />

      <SettingsCard settings={settings} canAct={canAct} onSaved={next => { setSettings(next); push('Saved.'); }} onError={m => push(m, 'error')} />
      <PreviewCard catalogue={catalogue} />

      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.8, textTransform: 'uppercase', color: t.textSubtle, margin: '18px 0 8px' }}>
        Actions, in the order they are drawn
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="content" title="No actions yet." message="The button shows a plain assistant box until you add some." />
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {rows.map((row, index) => (
            <Card key={row.id} pad={14} style={{ opacity: row.enabled ? 1 : 0.72 }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                    <strong style={{ fontSize: 14.5 }}>{row.label}</strong>
                    {row.primary ? <Pill tone="accent">Highlighted</Pill> : null}
                    {row.badge ? <Pill tone="info">{row.badge}</Pill> : null}
                    {!row.enabled ? <Pill tone="neutral">Off</Pill> : !row.live ? <Pill tone="warning">Waiting on its dates</Pill> : <Pill tone="success">Showing</Pill>}
                    {row.builtIn ? <Pill tone="neutral">Came with the app</Pill> : null}
                  </div>
                  {row.hint ? <div style={{ fontSize: 12.5, color: t.textMuted, marginBottom: 5 }}>{row.hint}</div> : null}
                  <div style={{ fontSize: 12.5, color: t.text }}>
                    <span style={{ color: t.textMuted }}>{KIND_WORDS[row.kind].label}: </span>{row.targetLabel}
                  </div>
                  <div style={{ fontSize: 12, color: t.textMuted, marginTop: 4, lineHeight: 1.55 }}>
                    Shows on {row.screens.includes('*') ? 'every screen' : row.screens.map(s => catalogue.routes.find(r => r.key === s)?.label ?? s).join(', ')}
                    {' · '}{AUDIENCE_WORDS[row.audience]}
                    {row.feature ? ` · needs ${catalogue.features.find(f => f.key === row.feature)?.label ?? row.feature} switched on` : ''}
                    {row.needsAi ? ' · hidden when Padi is off' : ''}
                    {row.startsAt ? ` · from ${fmtDate(row.startsAt)}` : ''}{row.endsAt ? ` · until ${fmtDate(row.endsAt)}` : ''}
                  </div>
                </div>

                <div style={{ width: 130 }} title={row.lastTapAt ? `Last tapped ${fmtDate(row.lastTapAt)}` : 'Never tapped'}>
                  <div style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{row.taps.toLocaleString()}</div>
                  <div style={{ fontSize: 11.5, color: t.textSubtle, marginBottom: 5 }}>taps</div>
                  <div style={{ height: 5, borderRadius: 3, background: t.surfaceMuted, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.round((row.taps / top) * 100)}%`, height: '100%', background: t.brand }} />
                  </div>
                </div>

                {canAct ? (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Button size="sm" tone="subtle" disabled={busy || index === 0} onClick={() => move(row, -1)} title={`Move ${row.label} up`}>Up</Button>
                    <Button size="sm" tone="subtle" disabled={busy || index === rows.length - 1} onClick={() => move(row, 1)} title={`Move ${row.label} down`}>Down</Button>
                    <Button size="sm" disabled={busy} onClick={() => flip(row)}>{row.enabled ? 'Switch off' : 'Switch on'}</Button>
                    <Button size="sm" disabled={busy} onClick={() => setEditing(row)}>Edit</Button>
                    {!row.builtIn ? <Button size="sm" tone="subtle" disabled={busy} onClick={() => setRemoving(row)}>Remove</Button> : null}
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      {editing ? (
        <ActionDialog
          existing={editing === 'new' ? null : editing}
          catalogue={catalogue}
          onClose={() => setEditing(null)}
          onDone={message => { setEditing(null); push(message); load(); }}
        />
      ) : null}

      {removing ? (
        <Modal title={`Remove “${removing.label}”`} onClose={() => setRemoving(null)} width={440}>
          <p style={{ fontSize: 13, lineHeight: 1.55, margin: '0 0 14px' }}>
            It disappears from the button for everyone and its {removing.taps.toLocaleString()} taps are gone with it. If you may want it back, switch it off instead.
          </p>
          <Actions>
            <Button tone="subtle" onClick={() => setRemoving(null)}>Keep it</Button>
            <Button tone="primary" disabled={busy} onClick={() => remove(removing)}>Remove it</Button>
          </Actions>
        </Modal>
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function SettingsCard({ settings, canAct, onSaved, onError }: {
  settings: LauncherSettings; canAct: boolean; onSaved: (next: LauncherSettings) => void; onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [busy, setBusy] = useState(false);
  const changed = draft.enabled !== settings.enabled || draft.title !== settings.title || draft.placeholder !== settings.placeholder;

  const save = () => {
    setBusy(true);
    adminApi.saveLauncherSettings({ ...draft, title: draft.title.trim(), placeholder: draft.placeholder.trim() })
      .then(next => { setDraft(next); onSaved(next); })
      .catch((caught: unknown) => onError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, alignItems: 'end' }}>
        <Field label="Heading" hint="The line at the top when the button opens.">
          <Input value={draft.title} onChange={value => setDraft({ ...draft, title: value })} disabled={!canAct} placeholder="What do you need?" />
        </Field>
        <Field label="Typing box wording" hint="What the grey words in the box say.">
          <Input value={draft.placeholder} onChange={value => setDraft({ ...draft, placeholder: value })} disabled={!canAct} placeholder="Ask anything, or say what you need" />
        </Field>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 700, cursor: canAct ? 'pointer' : 'default' }}>
            <input type="checkbox" checked={draft.enabled} disabled={!canAct} onChange={event => setDraft({ ...draft, enabled: event.target.checked })} />
            Show the button
          </label>
          {canAct ? <Button tone="primary" size="sm" disabled={!changed || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button> : null}
        </div>
      </div>
      {!draft.enabled ? <div style={{ fontSize: 12.5, marginTop: 2 }}><Pill tone="warning">The button is hidden from everyone while this is off.</Pill></div> : null}
    </Card>
  );
}

function PreviewCard({ catalogue }: { catalogue: LauncherCatalogue }) {
  const { t } = useTheme();
  const [screen, setScreen] = useState('listings');
  const [signedIn, setSignedIn] = useState(true);
  const [result, setResult] = useState<LauncherPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    adminApi.launcherPreview(screen, signedIn)
      .then(next => { if (live) { setResult(next); setError(null); } })
      .catch((caught: unknown) => { if (live) setError(err(caught, 'Could not build the preview.')); });
    return () => { live = false; };
  }, [screen, signedIn]);

  const selectStyle = {
    padding: '8px 10px', borderRadius: 10, border: `1px solid ${t.borderStrong}`, background: t.surfaceMuted, color: t.text, fontFamily: 'inherit', fontSize: 13,
  } as const;
  const prompts = result?.shown.filter(a => a.kind === 'ask') ?? [];
  const tiles = result?.shown.filter(a => a.kind !== 'ask') ?? [];

  return (
    <Card style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <strong style={{ fontSize: 14 }}>Preview</strong>
        <span style={{ fontSize: 12.5, color: t.textMuted }}>what the button offers</span>
        <select value={screen} onChange={event => setScreen(event.target.value)} style={selectStyle} aria-label="On which screen">
          {catalogue.routes.map(route => <option key={route.key} value={route.key}>{route.label}</option>)}
        </select>
        <select value={signedIn ? 'in' : 'out'} onChange={event => setSignedIn(event.target.value === 'in')} style={selectStyle} aria-label="For whom">
          <option value="in">to someone signed in</option>
          <option value="out">to a guest</option>
        </select>
      </div>
      {error ? <ErrorNote message={error} /> : !result ? <Loading /> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: t.textMuted, marginBottom: 6 }}>
              {result.enabled ? `Shown: ${tiles.length} tiles and ${prompts.length} questions` : 'The button is switched off, so nothing shows.'}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {tiles.map(a => (
                <span key={a.key} style={{
                  padding: '6px 11px', borderRadius: 999, fontSize: 12.5, fontWeight: 700,
                  background: a.primary ? t.brand : t.surfaceMuted, color: a.primary ? t.brandText : t.text, border: `1px solid ${a.primary ? t.brand : t.border}`,
                }}>{a.label}</span>
              ))}
              {prompts.map(a => (
                <span key={a.key} style={{ padding: '6px 11px', borderRadius: 999, fontSize: 12.5, background: t.accentSoft, color: t.text, border: `1px solid ${t.border}` }}>
                  “{a.label}”
                </span>
              ))}
              {result.shown.length === 0 ? <span style={{ fontSize: 12.5, color: t.textSubtle }}>Nothing.</span> : null}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: t.textMuted, marginBottom: 6 }}>Not shown, and why</div>
            {result.hidden.length === 0 ? <span style={{ fontSize: 12.5, color: t.textSubtle }}>Everything fits.</span> : (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6, color: t.textMuted }}>
                {result.hidden.map(h => <li key={h.key}><strong style={{ color: t.text }}>{h.label}</strong>: {h.reason}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function ActionDialog({ existing, catalogue, onClose, onDone }: {
  existing: LauncherAction | null; catalogue: LauncherCatalogue; onClose: () => void; onDone: (message: string) => void;
}) {
  const { t } = useTheme();
  const [form, setForm] = useState<LauncherWrite>(() => existing ? {
    key: existing.key, label: existing.label, hint: existing.hint, glyph: existing.glyph, kind: existing.kind, target: existing.target,
    screens: existing.screens, audience: existing.audience, feature: existing.feature, needsAi: existing.needsAi, primary: existing.primary,
    badge: existing.badge, enabled: existing.enabled, startsAt: existing.startsAt, endsAt: existing.endsAt,
  } : {
    key: null, label: '', hint: null, glyph: 'spark', kind: 'route', target: catalogue.routes[0]?.key ?? '', screens: ['*'], audience: 'everyone',
    feature: null, needsAi: false, primary: false, badge: null, enabled: true, startsAt: null, endsAt: null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const everywhere = form.screens.includes('*');

  const selectStyle = {
    width: '100%', padding: '9px 10px', borderRadius: 10, border: `1px solid ${t.borderStrong}`,
    background: t.surfaceMuted, color: t.text, fontFamily: 'inherit', fontSize: 13,
  } as const;

  const setKind = (kind: LauncherKind) => {
    const target = kind === 'route' ? catalogue.routes[0]?.key ?? '' : kind === 'function' ? catalogue.functions[0]?.key ?? '' : '';
    setForm({ ...form, kind, target, needsAi: kind === 'ask' ? true : form.needsAi });
  };

  const toggleScreen = (key: string) => {
    const base = everywhere ? [] : form.screens;
    const next = base.includes(key) ? base.filter(s => s !== key) : [...base, key];
    setForm({ ...form, screens: next.length === 0 ? ['*'] : next });
  };

  const target = useMemo(() => {
    if (form.kind === 'route') return catalogue.routes.find(r => r.key === form.target);
    if (form.kind === 'function') return catalogue.functions.find(r => r.key === form.target);
    return null;
  }, [form.kind, form.target, catalogue]);

  const save = () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const body: LauncherWrite = {
      ...form,
      label: form.label.trim(),
      hint: form.hint?.trim() ? form.hint.trim() : null,
      badge: form.badge?.trim() ? form.badge.trim() : null,
      target: form.target.trim(),
      feature: form.feature || null,
    };
    (existing ? adminApi.updateLauncherAction(existing.id, body) : adminApi.createLauncherAction(body))
      .then(result => onDone(existing ? 'Saved.' : `“${result.label}” is on the button.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={existing ? `Edit ${existing.label}` : 'Add an action'} onClose={onClose} width={600}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 10 }}>
        <Field label="Name" hint="Two to 24 characters. What the tile says.">
          <Input value={form.label} onChange={value => setForm({ ...form, label: value })} placeholder="Sell something" autoFocus />
        </Field>
        <Field label="Icon" hint="Drawn in the app.">
          <select value={form.glyph} onChange={event => setForm({ ...form, glyph: event.target.value })} style={selectStyle}>
            {catalogue.glyphs.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </Field>
      </div>
      <Field label="One line under it" hint="Optional, up to 80 characters.">
        <Input value={form.hint ?? ''} onChange={value => setForm({ ...form, hint: value })} placeholder="Post it in a minute." />
      </Field>

      <Field label="What it does" hint={KIND_WORDS[form.kind].hint}>
        <select value={form.kind} onChange={event => setKind(event.target.value as LauncherKind)} style={selectStyle}>
          {catalogue.kinds.map(k => <option key={k} value={k}>{KIND_WORDS[k as LauncherKind]?.label ?? k}</option>)}
        </select>
      </Field>

      {form.kind === 'route' || form.kind === 'function' ? (
        <Field label={form.kind === 'route' ? 'Which screen' : 'Which job'} hint={target?.description}>
          <select value={form.target} onChange={event => setForm({ ...form, target: event.target.value })} style={selectStyle}>
            {(form.kind === 'route' ? catalogue.routes : catalogue.functions).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
      ) : form.kind === 'ask' ? (
        <Field label="The question" hint="Written the way a person would say it. They land in Padi with it filled in, ready to send.">
          <Input value={form.target} onChange={value => setForm({ ...form, target: value })} placeholder="Where can I buy a used fridge near Lumley?" />
        </Field>
      ) : (
        <Field label="The address" hint="https://… or tel:+23276000000. Anything else is refused.">
          <Input value={form.target} onChange={value => setForm({ ...form, target: value })} placeholder="https://padilink.com/help" />
        </Field>
      )}

      <Field label="Shows on" hint="A screen-specific action is put first on that screen. Leave on “every screen” to show it everywhere.">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Chip on={everywhere} onClick={() => setForm({ ...form, screens: ['*'] })}>Every screen</Chip>
          {catalogue.routes.map(route => (
            <Chip key={route.key} on={!everywhere && form.screens.includes(route.key)} onClick={() => toggleScreen(route.key)}>{route.label}</Chip>
          ))}
        </div>
      </Field>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Who sees it">
          <select value={form.audience} onChange={event => setForm({ ...form, audience: event.target.value as LauncherAudience })} style={selectStyle}>
            {catalogue.audiences.map(a => <option key={a} value={a}>{AUDIENCE_WORDS[a as LauncherAudience] ?? a}</option>)}
          </select>
        </Field>
        <Field label="Only while this part of the app is on" hint="Hidden for everyone if it is switched off.">
          <select value={form.feature ?? ''} onChange={event => setForm({ ...form, feature: event.target.value || null })} style={selectStyle}>
            <option value="">Always</option>
            {catalogue.features.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </Field>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 110px', gap: 10 }}>
        <Field label="Starts"><DateInput value={form.startsAt} onChange={value => setForm({ ...form, startsAt: value })} /></Field>
        <Field label="Ends"><DateInput value={form.endsAt} onChange={value => setForm({ ...form, endsAt: value })} /></Field>
        <Field label="Badge" hint="Up to 10.">
          <Input value={form.badge ?? ''} onChange={value => setForm({ ...form, badge: value })} placeholder="New" />
        </Field>
      </div>

      <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        <Check on={form.primary} onChange={value => setForm({ ...form, primary: value })}
          label="Highlight it" note="Drawn first and in the brand colour. Use it for the one thing you most want people to do." />
        <Check on={form.needsAi} onChange={value => setForm({ ...form, needsAi: value })}
          label="Hide it when Padi is switched off" note="Questions to Padi always do." disabled={form.kind === 'ask'} />
        <Check on={form.enabled} onChange={value => setForm({ ...form, enabled: value })} label="Switched on" />
      </div>

      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || form.label.trim().length < 2 || form.target.trim().length === 0} onClick={save}>
          {busy ? 'Saving…' : existing ? 'Save' : 'Add it'}
        </Button>
      </Actions>
    </Modal>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  const { t } = useTheme();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      style={{
        padding: '5px 11px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
        border: `1px solid ${on ? t.brand : t.border}`, background: on ? t.brand : t.surface, color: on ? t.brandText : t.text,
      }}
    >
      {children}
    </button>
  );
}

function Check({ on, onChange, label, note, disabled }: { on: boolean; onChange: (value: boolean) => void; label: string; note?: string; disabled?: boolean }) {
  const { t } = useTheme();
  return (
    <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 }}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={event => onChange(event.target.checked)} style={{ marginTop: 2, accentColor: t.brand, width: 15, height: 15 }} />
      <span>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
        {note ? <span style={{ display: 'block', fontSize: 12, color: t.textMuted, lineHeight: 1.5 }}>{note}</span> : null}
      </span>
    </label>
  );
}
