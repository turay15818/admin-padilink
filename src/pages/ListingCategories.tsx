/**
 * What can be posted on the board.
 *
 * A category is a row here, not a line of code. Adding one puts it in front of everybody who
 * posts, searches or gets alerts; switching one off takes it away from all of them at once while
 * keeping every listing already in it. The listings are never deleted by this screen: the person
 * who posted into a category that was switched off can still open theirs, close it, or move it.
 *
 * The form decides what a poster is asked: a plain category asks for a title and a price, a home
 * to rent also asks for bedrooms and the rent period, land asks for its size and its papers.
 * A category cannot change form once there are listings in it, because those listings were
 * checked against the old one.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Actions, Button, Card, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, fmtDateTime, useToasts,
} from '../components/ui';
import {
  LISTING_TEMPLATES, adminApi, type AdminIdentity, type ListingCategoryRow, type ListingCategoryWrite, type RecommendedRule, type ListingTemplate,
} from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

const EMPTY: ListingCategoryWrite = { name: '', icon: '', hint: '', template: 'general', allowsViewings: false, requiresIdentity: false, alwaysReview: false, minPhotos: 0 };

export function ListingCategories({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [rows, setRows] = useState<ListingCategoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ListingCategoryRow | 'new' | null>(null);
  const [switchingOff, setSwitchingOff] = useState<ListingCategoryRow | null>(null);
  const [removing, setRemoving] = useState<ListingCategoryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const canEdit = identity.canManageContent;

  const load = useCallback(() => {
    adminApi.listingCategories()
      .then(result => { setRows(result); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the categories.')));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorNote message={error} />;
  if (!rows) return <Loading />;

  const on = rows.filter(row => row.enabled).length;

  const move = (row: ListingCategoryRow, by: number) => {
    const codes = rows.map(r => r.code);
    const from = codes.indexOf(row.code);
    const to = from + by;
    if (to < 0 || to >= codes.length) return;
    codes.splice(to, 0, ...codes.splice(from, 1));
    setBusy(true);
    adminApi.reorderListingCategories(codes)
      .then(result => setRows(result))
      .catch((caught: unknown) => push(err(caught, 'Could not save the order.'), 'error'))
      .finally(() => setBusy(false));
  };

  const switchOn = (row: ListingCategoryRow) => {
    setBusy(true);
    adminApi.setListingCategoryEnabled(row.code, true)
      .then(() => { push(`“${row.name}” is back on the board.`); load(); })
      .catch((caught: unknown) => push(err(caught, 'Could not switch it on.'), 'error'))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <PageHeader
        title="Listing categories"
        subtitle={`What people can post, search and get alerts for. ${on} of ${rows.length} are on. Switching one off hides its listings from everyone except the person who posted them.`}
        action={canEdit ? <Button tone="primary" onClick={() => setEditing('new')}>Add a category</Button> : undefined}
      />

      {canEdit ? <RecommendedPanel onApplied={message => { push(message); load(); }} /> : null}

      <div style={{ display: 'grid', gap: 10 }}>
        {rows.map((row, index) => (
          <Card key={row.code}>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 16, alignItems: 'start', opacity: row.enabled ? 1 : 0.72 }}>
              <div
                aria-hidden="true"
                style={{
                  width: 46, height: 46, borderRadius: 14, background: t.surfaceMuted, display: 'grid',
                  placeItems: 'center', fontSize: 24, border: `1px solid ${t.border}`,
                }}
              >
                {row.icon}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15, color: t.text }}>{row.name}</strong>
                  <Pill tone={row.enabled ? 'success' : 'neutral'}>{row.enabled ? 'On' : 'Off'}</Pill>
                  <Pill tone="neutral">{LISTING_TEMPLATES.find(x => x.value === row.template)?.label ?? row.template}</Pill>
                  {row.allowsViewings ? <Pill tone="neutral">Viewings</Pill> : null}
                  {row.requiresIdentity ? <Pill tone="warning">ID first</Pill> : null}
                  {row.minPhotos > 0 ? <Pill tone="neutral">{row.minPhotos} photo{row.minPhotos === 1 ? '' : 's'} needed</Pill> : null}
                  {row.alwaysReview ? <Pill tone="warning">Always checked</Pill> : null}
                  {row.builtIn ? <Pill tone="neutral">Built in</Pill> : null}
                </div>
                <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 4, lineHeight: 1.5 }}>{row.hint || 'No hint written.'}</div>
                <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 6 }}>
                  {row.liveCount} live · {row.totalCount} ever posted
                  {!row.enabled && row.disabledAt ? ` · switched off ${fmtDateTime(row.disabledAt)}` : ''}
                </div>
                {!row.enabled && row.disabledReason ? (
                  <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 4, lineHeight: 1.5 }}>
                    <strong style={{ color: t.text }}>Why:</strong> {row.disabledReason}
                  </div>
                ) : null}
              </div>
              {canEdit ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <Button size="sm" tone="subtle" disabled={busy} onClick={() => setEditing(row)}>Edit</Button>
                  <Button size="sm" tone="subtle" disabled={busy || index === 0} onClick={() => move(row, -1)}>Up</Button>
                  <Button size="sm" tone="subtle" disabled={busy || index === rows.length - 1} onClick={() => move(row, 1)}>Down</Button>
                  {row.enabled
                    ? <Button size="sm" tone="danger" disabled={busy} onClick={() => setSwitchingOff(row)}>Switch off</Button>
                    : <Button size="sm" tone="primary" disabled={busy} onClick={() => switchOn(row)}>Switch on</Button>}
                  {!row.builtIn && row.totalCount === 0
                    ? <Button size="sm" tone="subtle" disabled={busy} onClick={() => setRemoving(row)}>Delete</Button> : null}
                </div>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      {editing ? (
        <CategoryDialog
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={message => { setEditing(null); push(message); load(); }}
        />
      ) : null}

      {switchingOff ? (
        <SwitchOffDialog
          row={switchingOff}
          onClose={() => setSwitchingOff(null)}
          onDone={() => { const name = switchingOff.name; setSwitchingOff(null); push(`“${name}” is off the board.`); load(); }}
        />
      ) : null}

      {removing ? (
        <Modal title={`Delete ${removing.name}`} onClose={() => setRemoving(null)}>
          <div style={{ fontSize: 13.5, color: t.text, lineHeight: 1.6, marginBottom: 12 }}>
            Nobody has ever posted in this category, so it can go for good. If anyone had, it would be kept for their record and you would switch it off instead.
          </div>
          <Actions>
            <Button tone="subtle" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button
              tone="danger"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                adminApi.deleteListingCategory(removing.code)
                  .then(() => { setRemoving(null); push('Deleted.'); load(); })
                  .catch((caught: unknown) => push(err(caught, 'Could not delete it.'), 'error'))
                  .finally(() => setBusy(false));
              }}
            >
              Delete it
            </Button>
          </Actions>
        </Modal>
      ) : null}

      <Toasts toasts={toasts} />
    </>
  );
}

function CategoryDialog({ existing, onClose, onDone }: {
  existing: ListingCategoryRow | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useTheme();
  const [form, setForm] = useState<ListingCategoryWrite>(
    existing
      ? {
        name: existing.name, icon: existing.icon, hint: existing.hint, template: existing.template, allowsViewings: existing.allowsViewings,
        requiresIdentity: existing.requiresIdentity, alwaysReview: existing.alwaysReview, minPhotos: existing.minPhotos,
      }
      : EMPTY,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A built-in keeps the form it shipped with, and a category with listings in it keeps the form
  // they were checked against. The server refuses either; the control says so before it has to.
  const formLocked = !!existing && (existing.builtIn || existing.totalCount > 0);
  const ready = form.name.trim().length >= 2;

  const save = () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const call = existing ? adminApi.updateListingCategory(existing.code, form) : adminApi.createListingCategory(form);
    call
      .then(result => onDone(existing ? 'Saved.' : `“${result.name}” is on the board.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const selectStyle = {
    width: '100%', padding: '9px 10px', borderRadius: 10, border: `1px solid ${t.borderStrong}`,
    background: t.surfaceMuted, color: t.text, fontFamily: 'inherit', fontSize: 13,
  } as const;

  return (
    <Modal title={existing ? `Edit ${existing.name}` : 'Add a category'} onClose={onClose} width={540}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 10 }}>
        <Field label="Name" hint="What people see when they pick it. Up to 40 characters.">
          <Input value={form.name} onChange={value => setForm({ ...form, name: value })} placeholder="Furniture" autoFocus />
        </Field>
        <Field label="Icon" hint="One emoji.">
          <Input value={form.icon} onChange={value => setForm({ ...form, icon: value })} placeholder="🛋️" />
        </Field>
      </div>
      <Field label="Hint" hint="One line under the name when somebody is choosing where to post.">
        <Textarea value={form.hint} onChange={value => setForm({ ...form, hint: value })} rows={2} placeholder="Beds, sofas and tables." />
      </Field>
      <Field
        label="Form"
        hint={formLocked
          ? (existing?.builtIn ? 'A built-in category keeps the form it came with.' : 'Listings are already posted here, so the form cannot change.')
          : LISTING_TEMPLATES.find(x => x.value === form.template)?.hint}
      >
        <select
          value={form.template}
          disabled={formLocked}
          onChange={event => setForm({ ...form, template: event.target.value as ListingTemplate })}
          style={selectStyle}
        >
          {LISTING_TEMPLATES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </Field>
      <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer', marginBottom: 14 }}>
        <input
          type="checkbox"
          checked={form.allowsViewings}
          onChange={event => setForm({ ...form, allowsViewings: event.target.checked })}
          style={{ marginTop: 2, accentColor: t.brand, width: 15, height: 15 }}
        />
        <span>
          <span style={{ fontSize: 13, fontWeight: 700, color: t.text, display: 'block' }}>Visitors can book a time to see it</span>
          <span style={{ fontSize: 11.5, color: t.textSubtle, lineHeight: 1.5 }}>
            For things people go and look at: a house, land, a shop, a car. Leave it off for jobs, events and notices.
          </span>
        </span>
      </label>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.8, textTransform: 'uppercase', color: t.textSubtle, margin: '4px 0 8px' }}>
        What posting here asks
      </div>
      <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer', marginBottom: 12 }}>
        <input
          type="checkbox"
          checked={form.requiresIdentity}
          onChange={event => setForm({ ...form, requiresIdentity: event.target.checked })}
          style={{ marginTop: 2, accentColor: t.brand, width: 15, height: 15 }}
        />
        <span>
          <span style={{ fontSize: 13, fontWeight: 700, color: t.text, display: 'block' }}>The poster’s ID must have passed first</span>
          <span style={{ fontSize: 11.5, color: t.textSubtle, lineHeight: 1.5 }}>
            Anyone who has not been through the ID check is asked to do it before they can start a listing here. Listings already up are not touched.
          </span>
        </span>
      </label>
      <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer', marginBottom: 12 }}>
        <input
          type="checkbox"
          checked={form.alwaysReview}
          onChange={event => setForm({ ...form, alwaysReview: event.target.checked })}
          style={{ marginTop: 2, accentColor: t.brand, width: 15, height: 15 }}
        />
        <span>
          <span style={{ fontSize: 13, fontWeight: 700, color: t.text, display: 'block' }}>Every new listing is checked by a person</span>
          <span style={{ fontSize: 11.5, color: t.textSubtle, lineHeight: 1.5 }}>
            The listing goes live straight away and appears in the review queue. Once someone clears it, small edits do not queue it again.
          </span>
        </span>
      </label>
      <Field label="Photos required" hint="0 to 8. A listing with fewer is not accepted. Changing it does not affect listings already up.">
        <Input
          value={String(form.minPhotos)}
          onChange={value => setForm({ ...form, minPhotos: Math.max(0, Math.min(8, Number.parseInt(value.replace(/\D/g, ''), 10) || 0)) })}
          placeholder="0"
        />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}

function SwitchOffDialog({ row, onClose, onDone }: {
  row: ListingCategoryRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = reason.trim().length >= 6;

  const submit = () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    adminApi.setListingCategoryEnabled(row.code, false, reason.trim())
      .then(onDone)
      .catch((caught: unknown) => setError(err(caught, 'That did not work.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Switch off ${row.name}`} onClose={onClose} width={520}>
      <p style={{ color: t.textMuted, fontSize: 13, lineHeight: 1.65, marginTop: 0 }}>
        Nobody can post in it, search it or get alerts for it any more, and its {row.liveCount} live{' '}
        {row.liveCount === 1 ? 'listing leaves' : 'listings leave'} the board. Nothing is deleted: the people who
        posted them can still open and close them, and switching the category back on puts everything back.
      </p>
      <Field label="Why" hint="Required. This goes on the audit trail. It is not shown to the public.">
        <Textarea value={reason} onChange={setReason} rows={3} placeholder="e.g. Too many fake listings; we are reviewing how it works." />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="danger" disabled={!ready || busy} onClick={submit}>{busy ? 'Working…' : 'Switch it off'}</Button>
      </Actions>
    </Modal>
  );
}


/**
 * The board's suggested rules for each kind of category: house rent and land ask for photos, land and property for a
 * passed ID, and so on. Looking changes nothing. A suggestion only ever tightens, so a category that is already
 * stricter keeps its own setting. Nothing is applied until an administrator picks the categories and says so.
 */
function RecommendedPanel({ onApplied }: { onApplied: (message: string) => void }) {
  const { t } = useTheme();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RecommendedRule[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi.recommendedListingRules()
      .then(result => { setRows(result); setPicked(new Set(result.filter(r => r.changes.length > 0).map(r => r.code))); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the suggestions.')));
  }, []);
  useEffect(() => { if (open && !rows) load(); }, [open, rows, load]);

  const needing = rows?.filter(r => r.changes.length > 0) ?? [];

  const apply = () => {
    if (busy || picked.size === 0) return;
    setBusy(true);
    adminApi.applyRecommendedListingRules([...picked])
      .then(result => {
        setRows(result);
        setPicked(new Set());
        onApplied(`The suggested rules are on for ${picked.size} categor${picked.size === 1 ? 'y' : 'ies'}.`);
      })
      .catch((caught: unknown) => setError(err(caught, 'Could not apply them.')))
      .finally(() => setBusy(false));
  };

  const toggle = (code: number) => setPicked(prev => {
    const next = new Set(prev);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });

  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: t.text }}>Suggested rules</div>
          <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.55 }}>
            Photos and ID checks are off until you turn them on. See what the board suggests for each category, then choose where to apply it. Nothing changes until you do.
          </div>
        </div>
        <Button onClick={() => setOpen(!open)}>{open ? 'Close' : 'See the suggestions'}</Button>
      </div>
      {open ? (
        <div style={{ marginTop: 14 }}>
          {error ? <ErrorNote message={error} /> : !rows ? <Loading /> : (
            <>
              <div style={{ display: 'grid', gap: 8 }}>
                {rows.map(row => {
                  const needs = row.changes.length > 0;
                  return (
                    <label
                      key={row.code}
                      style={{
                        display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10,
                        border: `1px solid ${t.border}`, cursor: needs ? 'pointer' : 'default', opacity: needs ? 1 : 0.7,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={picked.has(row.code)}
                        disabled={!needs || busy}
                        onChange={() => toggle(row.code)}
                        style={{ marginTop: 3, accentColor: t.brand }}
                        aria-label={`Apply to ${row.name}`}
                      />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700, color: t.text, display: 'block' }}>{row.name}</span>
                        {needs ? (
                          <span style={{ fontSize: 12.5, color: t.text, display: 'block', lineHeight: 1.5 }}>{row.changes.join('. ')}.</span>
                        ) : (
                          <span style={{ fontSize: 12.5, color: t.textMuted, display: 'block' }}>Already meets the suggestion.</span>
                        )}
                        <span style={{ fontSize: 11.5, color: t.textSubtle, display: 'block', lineHeight: 1.5 }}>{row.why}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <Button tone="primary" disabled={busy || picked.size === 0} onClick={apply}>
                  {busy ? 'Applying…' : `Apply to ${picked.size} categor${picked.size === 1 ? 'y' : 'ies'}`}
                </Button>
                <span style={{ fontSize: 12, color: t.textMuted }}>
                  {needing.length === 0 ? 'Every category already meets the suggestion.' : 'Listings already up are left alone.'}
                </span>
              </div>
            </>
          )}
        </div>
      ) : null}
    </Card>
  );
}
