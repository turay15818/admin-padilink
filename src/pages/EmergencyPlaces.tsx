/**
 * Where things are: the chiefdoms of Sierra Leone.
 *
 * <p>Regions and districts are fixed — five and sixteen. Chiefdoms are not: government creates and renames them
 * (forty-one at once in 2017), and several names repeat across districts. So they are rows, loaded from the
 * government's list and kept here. Retire one and it stops being offered for new offices and people; the ones
 * already placed there keep working. A chiefdom with offices or people in it cannot be removed. The Western Area has
 * districts and no chiefdoms, and refuses one.</p>
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, Cell, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Toasts, useToasts } from '../components/ui';
import { Select } from '../components/Select';
import { emergencyApi, type ChiefdomRow, type ChiefdomsView } from '../api/emergency';
import { NoteDialog } from './EmergencyDirectory';
import type { AdminIdentity } from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

export function EmergencyPlaces({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [view, setView] = useState<ChiefdomsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [region, setRegion] = useState('');
  const [district, setDistrict] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<ChiefdomRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<ChiefdomRow | null>(null);
  void identity;

  const load = useCallback(() => {
    emergencyApi.chiefdoms(null, true).then(v => { setView(v); setError(null); }).catch((caught: unknown) => setError(err(caught, 'Could not load the places.')));
  }, []);
  useEffect(load, [load]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (view?.chiefdoms ?? []).filter(c => (!region || c.regionSlug === region) && (!district || c.districtSlug === district) && (!needle || `${c.name} ${c.districtName}`.toLowerCase().includes(needle)));
  }, [view, region, district, query]);

  if (error && !view) return <ErrorNote message={error} />;
  if (!view) return <Loading />;

  const districts = view.districts.filter(d => !region || d.regionSlug === region);
  const withChiefdoms = view.districts.filter(d => d.hasChiefdoms);

  return (
    <>
      <PageHeader
        title="Places"
        subtitle="Five regions, sixteen districts and the chiefdoms under them. Desks, offices and people are placed by region, district, chiefdom and office, and each person sees only their own area. The Western Area has districts and no chiefdoms."
        action={<Button tone="primary" onClick={() => setEditing('new')}>Add a chiefdom</Button>}
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
        <div style={{ width: 220 }}>
          <Select value={region || null} onChange={v => { setRegion(v); setDistrict(''); }} placeholder="Every region" clearable clearLabel="Every region"
            options={view.regions.map(r => ({ value: r.slug, label: r.name, detail: r.hasChiefdoms ? undefined : 'no chiefdoms' }))} />
        </div>
        <div style={{ width: 220 }}>
          <Select value={district || null} onChange={setDistrict} placeholder="Every district" clearable clearLabel="Every district"
            options={districts.map(d => ({ value: d.slug, label: d.name, detail: d.hasChiefdoms ? `${d.chiefdoms} chiefdoms` : 'no chiefdoms' }))} />
        </div>
        <div style={{ width: 240 }}><Input value={query} onChange={setQuery} placeholder="Search a chiefdom" /></div>
        <span style={{ fontSize: 12.5, color: t.textMuted }}>{rows.length} of {view.chiefdoms.length} chiefdoms · {withChiefdoms.length} districts have them</span>
      </div>

      <Card pad={0}>
        {rows.length === 0 ? <div style={{ padding: 18, fontSize: 12.5, color: t.textMuted }}>Nothing matches.</div> : (
          <Table head={['Chiefdom', 'District', 'Region', 'Offices', 'People', 'Standing', '']}>
            {rows.map(c => (
              <Row key={c.id}>
                <Cell><strong style={{ opacity: c.active ? 1 : 0.6 }}>{c.name}</strong></Cell>
                <Cell>{c.districtName}</Cell>
                <Cell>{view.regions.find(r => r.slug === c.regionSlug)?.name ?? '—'}</Cell>
                <Cell>{c.offices}</Cell>
                <Cell>{c.people}</Cell>
                <Cell>{c.active ? <Pill tone="success">In use</Pill> : <Pill tone="neutral">Retired</Pill>}</Cell>
                <Cell>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <Button size="sm" tone="subtle" onClick={() => setEditing(c)}>Edit</Button>
                    {c.offices + c.people === 0 ? <Button size="sm" tone="danger" onClick={() => setRemoving(c)}>Remove</Button> : null}
                  </div>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {editing ? (
        <ChiefdomDialog existing={editing === 'new' ? null : editing} view={view} presetDistrict={district} onClose={() => setEditing(null)} onDone={m => { setEditing(null); push(m); load(); }} />
      ) : null}
      {removing ? (
        <NoteDialog title={`Remove ${removing.name} chiefdom`} hint="Nobody is placed in it, so it can go. If it was only renamed, edit it instead." verb="Remove" danger
          onClose={() => setRemoving(null)} onSave={reason => emergencyApi.removeChiefdom(removing.id, reason).then(() => { setRemoving(null); push('Removed.'); load(); })} />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function ChiefdomDialog({ existing, view, presetDistrict, onClose, onDone }: { existing: ChiefdomRow | null; view: ChiefdomsView; presetDistrict: string; onClose: () => void; onDone: (message: string) => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [districtSlug, setDistrictSlug] = useState(existing?.districtSlug ?? presetDistrict);
  const [active, setActive] = useState(existing?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTheme();

  const save = () => {
    setBusy(true); setError(null);
    emergencyApi.saveChiefdom({ id: existing?.id ?? null, districtSlug, name: name.trim(), active })
      .then(row => onDone(existing ? `${row.name} saved.` : `${row.name} added to ${row.districtName}.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={existing ? `Edit ${existing.name}` : 'Add a chiefdom'} onClose={onClose} width={480}>
      <Field label="District" hint={existing && existing.offices + existing.people > 0 ? 'Offices or people are placed here, so it cannot move to another district.' : 'The Western Area has no chiefdoms, so it is not offered.'}>
        <Select value={districtSlug || null} onChange={setDistrictSlug} placeholder="Pick a district" disabled={Boolean(existing && existing.offices + existing.people > 0)}
          options={view.districts.filter(d => d.hasChiefdoms).map(d => ({ value: d.slug, label: d.name }))} />
      </Field>
      <Field label="Name" hint="As the government writes it. The same name may exist in another district."><Input value={name} onChange={setName} autoFocus placeholder="Nongowa" /></Field>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: t.text, marginBottom: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> In use — offered for new offices and people
      </label>
      {!active ? <div style={{ fontSize: 12, color: t.textMuted, marginBottom: 12, lineHeight: 1.5 }}>A retired chiefdom is not offered any more. Offices and people already placed there keep working.</div> : null}
      {error ? <ErrorNote message={error} /> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={busy || !districtSlug || name.trim().length < 2} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
