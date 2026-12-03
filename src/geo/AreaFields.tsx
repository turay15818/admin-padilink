/**
 * The cascading place picker: Region → District → Chiefdom → Office.
 *
 * <p>Drawn with whichever controls the screen already uses (the console's searchable dropdown, the command
 * centre's plain one) — the cascade itself is the same everywhere. It shows only the steps the level needs,
 * locks the ones the person's own area fixes (a district administrator cannot open another district), hides the
 * chiefdom step in the Western Area, which has none, and says in words where the choice lands.</p>
 */
import type { ComponentType, ReactNode } from 'react';
import {
  LEVEL, bodyFor, chiefdomsOf, choose, complete, districtHasChiefdoms, districtsOf, officesOf, placeWords, stepsFor,
  type AreaChoice, type GeoPicker,
} from './area';

export type PickOption = { value: string; label: string; detail?: string };
export type AreaKit = {
  Field: ComponentType<{ label: string; hint?: string; children: ReactNode }>;
  Pick: ComponentType<{ value: string; onChange: (value: string) => void; options: PickOption[]; placeholder: string; disabled?: boolean }>;
  /** A line of explanation under the fields, in the screen's own muted style. */
  Note: ComponentType<{ children: ReactNode }>;
};

type Props = {
  kit: AreaKit;
  picker: GeoPicker;
  /** The level being bound: 6 region · 2 district · 5 chiefdom · 1 station. 3 and 4 need no place. */
  level: number;
  choice: AreaChoice;
  onChange: (next: AreaChoice) => void;
  /** An existing binding is moved by removing and adding again, so its place is shown and not changed. */
  frozen?: boolean;
  /**
   * 'binding' (default) places a person: the steps depend on the level. 'office' places an office: region, district and an
   * optional chiefdom, whatever the level — an office not yet put in a chiefdom is still a station of its district.
   */
  purpose?: 'binding' | 'office';
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function AreaFields({ kit, picker, level, choice, onChange, frozen = false, purpose = 'binding' }: Props) {
  const office = purpose === 'office';
  const steps = office ? stepsFor(LEVEL.chiefdom) : stepsFor(level);
  if (!office && steps.length === 0) {
    return <kit.Note>{level === LEVEL.national ? 'Every institution, nationwide.' : 'Every region, district, chiefdom and office, nationwide.'}</kit.Note>;
  }

  const lockedRegion = frozen || Boolean(picker.fixedRegion) || picker.regions.length === 1;
  const lockedDistrict = frozen || Boolean(picker.fixedDistrict) || picker.districts.length === 1;
  const lockedChiefdom = frozen || Boolean(picker.fixedChiefdom);
  const set = (step: keyof AreaChoice) => (value: string) => onChange(choose(picker, choice, step, value));

  const hasChiefdoms = !choice.districtSlug || districtHasChiefdoms(picker, choice.districtSlug);
  const chiefdoms = chiefdomsOf(picker, choice);
  const offices = officesOf(picker, choice);

  const fields: ReactNode[] = [];
  if (steps.includes('regionSlug')) {
    fields.push(
      <kit.Field key="region" label="Region" hint={!office && level === LEVEL.region ? 'They see every district in this region.' : undefined}>
        <kit.Pick
          value={choice.regionSlug} onChange={set('regionSlug')} disabled={lockedRegion} placeholder="Pick a region"
          options={picker.regions.map(r => ({ value: r.slug, label: r.name }))}
        />
      </kit.Field>,
    );
  }
  if (steps.includes('districtSlug')) {
    fields.push(
      <kit.Field key="district" label="District" hint={!office && level === LEVEL.district ? 'They see every station in this district.' : undefined}>
        <kit.Pick
          value={choice.districtSlug} onChange={set('districtSlug')} disabled={lockedDistrict || (!choice.regionSlug && picker.regions.length > 1)}
          placeholder={choice.regionSlug || picker.regions.length === 1 ? 'Pick a district' : 'Pick a region first'}
          options={districtsOf(picker, choice).map(d => ({ value: d.slug, label: d.name, detail: plural(d.offices, 'station', 'stations') }))}
        />
      </kit.Field>,
    );
  }
  if (steps.includes('chiefdomId') && (hasChiefdoms || !choice.districtSlug)) {
    const needed = !office && level === LEVEL.chiefdom;
    fields.push(
      <kit.Field key="chiefdom" label={needed ? 'Chiefdom' : 'Chiefdom (optional)'} hint={office ? 'The chiefdom the office stands in. Leave empty if it has not been placed yet.' : needed ? 'They see every station in this chiefdom.' : 'Narrows the list of stations below.'}>
        <kit.Pick
          value={choice.chiefdomId} onChange={set('chiefdomId')} disabled={lockedChiefdom || !choice.districtSlug}
          placeholder={choice.districtSlug ? (needed ? 'Pick a chiefdom' : 'Any chiefdom') : 'Pick a district first'}
          options={[
            ...(needed ? [] : [{ value: '', label: 'Any chiefdom' }]),
            ...chiefdoms.map(c => ({ value: c.id, label: c.name, detail: `${plural(c.offices, 'station', 'stations')}${c.active ? '' : ' · retired'}` })),
          ]}
        />
      </kit.Field>,
    );
  }
  if (steps.includes('facilityId')) {
    fields.push(
      <kit.Field key="office" label="Office" hint="The station, or an office under it. They see nothing outside it.">
        <kit.Pick
          value={choice.facilityId} onChange={set('facilityId')} disabled={frozen || !choice.districtSlug}
          placeholder={choice.districtSlug ? 'Pick a station' : 'Pick a district first'}
          options={offices.map(o => ({ value: o.id, label: `${o.depth > 0 ? '└ ' : ''}${o.name}` }))}
        />
      </kit.Field>,
    );
  }

  const words = !office && complete(level, choice) ? placeWords(picker, level, choice) : '';
  return (
    <>
      {fields}
      {!hasChiefdoms && choice.districtSlug && steps.includes('chiefdomId') ? <kit.Note>The Western Area has districts but no chiefdoms, so there is nothing to pick between the district and its {office ? 'offices' : 'stations'}.</kit.Note> : null}
      {words ? <kit.Note>Stands at: <b>{words}</b>.</kit.Note> : null}
      {frozen ? <kit.Note>A person is moved by removing and adding them again.</kit.Note> : null}
    </>
  );
}

export { bodyFor };
