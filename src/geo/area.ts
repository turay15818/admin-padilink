/**
 * Where things are in Sierra Leone: region, district, chiefdom, office.
 *
 * <p>The server owns the truth — it hands every screen a picker already limited to what the person may
 * reach, and refuses anything outside it. This file is the client's half: the shapes, and the small amount of
 * logic that turns a series of choices (Eastern Province, Kenema, Nongowa, Kenema Police Station) into the
 * request the server wants, and back.</p>
 *
 * <p>Levels keep the numbers the server gives them: 1 station · 2 district · 3 whole institution ·
 * 4 national desk · 5 chiefdom · 6 region. Their <em>breadth</em> is a different order, below.</p>
 */

export type GeoRegion = { slug: string; name: string; hasChiefdoms: boolean };
export type GeoDistrict = { slug: string; name: string; regionSlug: string; hasChiefdoms: boolean; chiefdoms: number; offices: number };
export type GeoChiefdom = { id: string; districtSlug: string; name: string; active: boolean; offices: number };
export type GeoOffice = { id: string; name: string; districtSlug: string | null; chiefdomId: string | null; kind: number; depth: number; parentId: string | null };
export type GeoPicker = {
  regions: GeoRegion[]; districts: GeoDistrict[]; chiefdoms: GeoChiefdom[]; offices: GeoOffice[];
  /** The person's own area: the picker locks everything above it. */
  fixedRegion: string | null; fixedDistrict: string | null; fixedChiefdom: string | null;
};

export const LEVEL = { station: 1, district: 2, institution: 3, national: 4, chiefdom: 5, region: 6 } as const;

/** How wide a level reaches, narrowest first. Level numbers are stable on the wire; this is the order of breadth. */
export const RANK: Record<number, number> = { 1: 1, 5: 2, 2: 3, 6: 4, 3: 5, 4: 6 };
export const rankOf = (level: number | null | undefined) => RANK[level ?? 3] ?? 5;

export const LEVEL_NAMES: Record<number, string> = {
  1: 'Station', 2: 'District command', 3: 'Headquarters', 4: 'National desk', 5: 'Chiefdom command', 6: 'Regional command',
};

export const EMPTY_GEO: GeoPicker = { regions: [], districts: [], chiefdoms: [], offices: [], fixedRegion: null, fixedDistrict: null, fixedChiefdom: null };

/** Every step the person picked. The server keeps only the deepest one that matters for the level. */
export type AreaChoice = { regionSlug: string; districtSlug: string; chiefdomId: string; facilityId: string };
export const NO_CHOICE: AreaChoice = { regionSlug: '', districtSlug: '', chiefdomId: '', facilityId: '' };

/** What goes to the server for a binding. Everything is optional; the server checks the chain and keeps the deepest step. */
export type AreaBody = { regionSlug: string | null; districtSlug: string | null; chiefdomId: string | null; facilityId: string | null };

export type PlaceLike = {
  level?: number | null;
  regionSlug?: string | null; districtSlug?: string | null; chiefdomId?: string | null; facilityId?: string | null;
};

const text = (v: string | null | undefined) => v ?? '';

/** The choice that a stored place stands for, with the steps above it worked out from the picker. */
export function choiceOf(picker: GeoPicker, place: PlaceLike | null | undefined): AreaChoice {
  if (!place) return { ...NO_CHOICE };
  let { regionSlug, districtSlug, chiefdomId, facilityId } = { regionSlug: text(place.regionSlug), districtSlug: text(place.districtSlug), chiefdomId: text(place.chiefdomId), facilityId: text(place.facilityId) };
  if (facilityId) {
    const office = picker.offices.find(o => o.id === facilityId);
    if (office) {
      districtSlug = districtSlug || text(office.districtSlug);
      chiefdomId = chiefdomId || text(office.chiefdomId);
    }
  }
  if (chiefdomId && !districtSlug) districtSlug = text(picker.chiefdoms.find(c => c.id === chiefdomId)?.districtSlug);
  if (districtSlug && !regionSlug) regionSlug = text(picker.districts.find(d => d.slug === districtSlug)?.regionSlug);
  return { regionSlug, districtSlug, chiefdomId, facilityId };
}

/** Choose a step: everything below it is cleared, and the steps above it are filled in. */
export function choose(picker: GeoPicker, current: AreaChoice, step: keyof AreaChoice, value: string): AreaChoice {
  if (step === 'regionSlug') return { regionSlug: value, districtSlug: '', chiefdomId: '', facilityId: '' };
  if (step === 'districtSlug') {
    const region = value ? text(picker.districts.find(d => d.slug === value)?.regionSlug) || current.regionSlug : current.regionSlug;
    return { regionSlug: region, districtSlug: value, chiefdomId: '', facilityId: '' };
  }
  if (step === 'chiefdomId') {
    const chiefdom = picker.chiefdoms.find(c => c.id === value);
    return { ...current, chiefdomId: value, districtSlug: chiefdom?.districtSlug ?? current.districtSlug, facilityId: '' };
  }
  const office = picker.offices.find(o => o.id === value);
  return { ...current, facilityId: value, districtSlug: office?.districtSlug ?? current.districtSlug, chiefdomId: current.chiefdomId || text(office?.chiefdomId) };
}

/** The first choice for a person who is locked into an area: their own region, district and chiefdom. */
export function lockedChoice(picker: GeoPicker): AreaChoice {
  return {
    regionSlug: picker.fixedRegion ?? (picker.regions.length === 1 ? picker.regions[0].slug : ''),
    districtSlug: picker.fixedDistrict ?? (picker.districts.length === 1 ? picker.districts[0].slug : ''),
    chiefdomId: picker.fixedChiefdom ?? '',
    facilityId: '',
  };
}

export const districtsOf = (picker: GeoPicker, c: AreaChoice) => picker.districts.filter(d => !c.regionSlug || d.regionSlug === c.regionSlug);
/** A retired chiefdom is not offered for a new binding, unless it is the one already chosen. */
export const chiefdomsOf = (picker: GeoPicker, c: AreaChoice) => picker.chiefdoms.filter(x => x.districtSlug === c.districtSlug && (x.active || x.id === c.chiefdomId));
export const officesOf = (picker: GeoPicker, c: AreaChoice) => picker.offices.filter(o => (!c.districtSlug || o.districtSlug === c.districtSlug) && (!c.chiefdomId || o.chiefdomId === c.chiefdomId));

export const districtHasChiefdoms = (picker: GeoPicker, slug: string) => picker.districts.find(d => d.slug === slug)?.hasChiefdoms ?? false;

/** Which selects a level needs, widest first. */
export function stepsFor(level: number): (keyof AreaChoice)[] {
  if (level === LEVEL.region) return ['regionSlug'];
  if (level === LEVEL.district) return ['regionSlug', 'districtSlug'];
  if (level === LEVEL.chiefdom) return ['regionSlug', 'districtSlug', 'chiefdomId'];
  if (level === LEVEL.station) return ['regionSlug', 'districtSlug', 'chiefdomId', 'facilityId'];
  return [];
}

/** Whether the choice is complete for the level. A station may be picked without naming its chiefdom — not every office has one yet. */
export function complete(level: number, c: AreaChoice): boolean {
  if (level === LEVEL.region) return Boolean(c.regionSlug);
  if (level === LEVEL.district) return Boolean(c.districtSlug);
  if (level === LEVEL.chiefdom) return Boolean(c.chiefdomId);
  if (level === LEVEL.station) return Boolean(c.facilityId);
  return true;
}

/**
 * The body for the level. Each level sends the chain down to itself, so the server can check it is real
 * (Bo with Nongowa is refused); a station sends its district but not its chiefdom, because the chiefdom
 * there is only a way to narrow the list — an office nobody has placed in a chiefdom yet is still pickable.
 */
export function bodyFor(level: number, c: AreaChoice): AreaBody {
  const none: AreaBody = { regionSlug: null, districtSlug: null, chiefdomId: null, facilityId: null };
  if (level === LEVEL.region) return { ...none, regionSlug: c.regionSlug || null };
  if (level === LEVEL.district) return { ...none, regionSlug: c.regionSlug || null, districtSlug: c.districtSlug || null };
  if (level === LEVEL.chiefdom) return { ...none, regionSlug: c.regionSlug || null, districtSlug: c.districtSlug || null, chiefdomId: c.chiefdomId || null };
  if (level === LEVEL.station) return { ...none, regionSlug: c.regionSlug || null, districtSlug: c.districtSlug || null, facilityId: c.facilityId || null };
  return none;
}

/** "Nongowa chiefdom, Kenema district" — the place in the words a person says it in. */
export function placeWords(picker: GeoPicker, level: number, c: AreaChoice): string {
  const region = picker.regions.find(r => r.slug === c.regionSlug)?.name;
  const district = picker.districts.find(d => d.slug === c.districtSlug)?.name;
  const chiefdom = picker.chiefdoms.find(x => x.id === c.chiefdomId)?.name;
  const office = picker.offices.find(o => o.id === c.facilityId)?.name;
  if (level === LEVEL.station) return [office, chiefdom ? `${chiefdom} chiefdom` : null, district ? `${district} district` : null].filter(Boolean).join(', ');
  if (level === LEVEL.chiefdom) return [chiefdom ? `${chiefdom} chiefdom` : null, district ? `${district} district` : null].filter(Boolean).join(', ');
  if (level === LEVEL.district) return district ? `${district} district` : '';
  if (level === LEVEL.region) return region ?? '';
  return 'the whole country';
}
