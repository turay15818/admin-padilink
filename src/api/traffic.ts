/**
 * Traffic — the console side of the module, every call inside the encrypted envelope.
 *
 * <p>Reads as well as writes, for the same reason the emergency directory does it: the envelope wraps a body, and a
 * list of what staff decided about which road is not sent in clear. The routes sit under the console prefix, not the
 * traffic one, so the road network can be built and the parts chosen while the module itself is still switched off.</p>
 *
 * <p>Levels: 0 closed · 1 clear · 2 moderate · 3 heavy · 4 stopped. Bases: 1 usual · 2 reported · 3 live (phones that chose to
 * share, when enough agree) · 4 closure.</p>
 */
import { securePost } from './secure';

const BASE = '/api/v1/secure/admin/console/traffic';

export type SwitchRow = {
  key: string; label: string; description: string; kind: 'switch' | 'number'; on: boolean; number: number | null;
  scope: string | null; locked: boolean; lockedReason: string | null;
};
export type Sources = { livePercent: number; reportedPercent: number; usualPercent: number };
export type NeedsLook = { level: number; text: string };

export type Overview = {
  moduleOn: boolean; moduleDescription: string; switches: SwitchRow[];
  places: number; segments: number; roadsWithData: number; phonesSharing: number; reportsWaiting: number; closuresActive: number;
  sources: Sources; attention: NeedsLook[]; hasNetwork: boolean;
};

export type SegmentRow = {
  id: string; key: string; name: string; area: string; roadClass: number; fromKey: string; toKey: string; lengthMeters: number;
  speedLimitKph: number; freeFlowKph: number; slowBelowKph: number; stoppedBelowKph: number;
  usualNowKph: number; nowKph: number; level: number; basis: number; look: string | null; isSample: boolean;
};
export type SegmentList = { rows: SegmentRow[]; total: number; areas: string[] };
export type SegmentDetail = { segment: SegmentRow; note: string | null; usual: number[][]; learnedFromWeeks: number };
export type SaveSegment = {
  id: string | null; key: string; name: string; area: string; roadClass: number; fromKey: string; toKey: string; lengthMeters: number;
  speedLimitKph: number; freeFlowKph: number; slowBelowKph: number; stoppedBelowKph: number; note: string | null; reason: string | null;
};

/** 1 a junction (a crossing the router passes through) · 2 a destination people choose from. */
export type PlaceRow = {
  key: string; name: string; area: string; latitude: number; longitude: number; kind: number; roads: number; isSample: boolean;
  /** What it is: Community, School, Market, Hospital … Shown beside the name in the pickers. */
  category: string | null;
};
export type PlaceList = { rows: PlaceRow[]; total: number; destinations: number; junctions: number; page: number; pageSize: number };
export type SavePlace = { key: string; name: string; area: string; latitude: number; longitude: number; kind: number; category?: string | null };

/** 1 free flow (a quiet hour, or a mapping service's no-traffic time) · 2 a busy hour · 3 something else. */
export type BenchmarkVerdict = 'close' | 'near' | 'off' | 'noroute';
export type BenchmarkRow = {
  id: string; fromKey: string; fromName: string; toKey: string; toName: string; referenceSeconds: number; source: string; context: number;
  takenAt: string; note: string | null; ourSeconds: number | null; gapPercent: number | null; verdict: BenchmarkVerdict; via: string | null;
  calibratedAt: string | null;
};
export type BenchmarkList = { rows: BenchmarkRow[]; compared: number; medianGapPercent: number | null; summary: string };
export type SaveBenchmark = {
  id: string | null; fromKey: string; toKey: string; referenceSeconds: number; source: string; context: number; takenAt: string | null; note: string | null;
};
export type CalibrateOutcome = { message: string; factor: number; roadsChanged: number; roadsKept: number; list: BenchmarkList };
export const BENCHMARK_CONTEXT: Record<number, string> = { 1: 'Quiet hour', 2: 'Busy hour', 3: 'Other' };

export type ReadinessItem = { key: string; group: string; title: string; status: 'ok' | 'warn' | 'todo'; detail: string; link: string | null };
export type Readiness = {
  verdict: 'ready' | 'almost' | 'notyet'; headline: string; canOpen: boolean; ok: number; warn: number; todo: number; items: ReadinessItem[]; at: string;
};
export type SampleStatus = { loaded: boolean; places: number; segments: number; closures: number };

export type ReportRow = {
  id: string; kind: number; severity: number; segmentName: string | null; where: string; phones: number; waitingMinutes: number;
  status: number; note: string | null; nowKph: number | null; agreesWithData: boolean;
};
export type ReportQueue = { rows: ReportRow[]; waiting: number; live: number; rejectedToday: number };

export type ClosureRow = {
  id: string; segmentId: string; segmentName: string; kind: number; slowdownPercent: number; title: string; publicMessage: string | null;
  startsAt: string; endsAt: string; affectsRouting: boolean; status: number; phase: 'draft' | 'scheduled' | 'live' | 'ended' | 'cancelled';
};
export type Closures = { rows: ClosureRow[] };
export type SaveClosure = {
  id: string | null; segmentId: string; kind: number; slowdownPercent: number; title: string; publicMessage: string | null;
  startsAt: string; endsAt: string; affectsRouting: boolean; publish: boolean;
};

export type QualityRoad = { name: string; livePercent: number; reportedPercent: number; usualPercent: number };
export type Quality = {
  roads: QualityRoad[]; roadsUsualOnlyPercent: number; approvedReports7d: number; rejectedReports7d: number;
  typicalErrorPercent: number | null; medianAgeMinutes: number | null; sharingOn: boolean; note: string;
};

export type Protection = { label: string; ok: boolean; detail: string };
export type Privacy = {
  minPhones: number; keepRawHours: number; keepSpeedsMonths: number; sharingOn: boolean; sharingAvailable: boolean;
  protections: Protection[]; settings: SwitchRow[];
  pingsHeld: number; oldestPingHours: number | null; phonesNow: number; roadsLive: number; approvalsWaiting: number;
};

/** 1 waiting · 2 approved and applied · 3 declined · 4 withdrawn · 5 expired. */
export type ApprovalRow = {
  id: string; key: string; label: string; fromText: string; toText: string; reason: string; reviewNote: string | null;
  requestedBy: string; requestedAt: string; expiresAt: string; status: number; decidedBy: string | null; decidedAt: string | null;
  decisionNote: string | null; mine: boolean; canDecide: boolean;
};
export type Approvals = { waiting: ApprovalRow[]; recent: ApprovalRow[] };
export type PrivacyChangeOutcome = { applied: boolean; message: string; privacy: Privacy; approvals: Approvals };
export const APPROVAL_STATUS: Record<number, string> = { 1: 'Waiting', 2: 'Approved', 3: 'Declined', 4: 'Withdrawn', 5: 'Lapsed' };

export type OsmArea = { key: string; name: string; south: number; west: number; north: number; east: number };
export type OsmStatus = { areas: OsmArea[]; credit: string; maxSegments: number };
export type OsmAreaPick = {
  areaKey: string | null; south: number | null; west: number | null; north: number | null; east: number | null; label: string | null;
  includeLocal: boolean; includeStreets: boolean;
};
export type OsmSampleRoad = { name: string; kind: string; meters: number; isNew: boolean };
export type OsmPreview = {
  token: string; label: string; waysFound: number; segmentsNew: number; segmentsExisting: number; placesNew: number; kmNew: number;
  namedPercent: number; sample: OsmSampleRoad[]; tooMany: boolean; credit: string; fetchedAt: string; warning: string | null;
  destinationsFound: number; destinationSample: string[] | null;
  /** How many pieces the area was asked for in, and how many OpenStreetMap did not answer. Zero missing means the whole area was read. */
  parts?: number; partsMissing?: number;
};
export type OsmFound = { key: string; name: string; category: string; latitude: number; longitude: number; alreadyThere: boolean };
/** `note` is set when part of the area could not be searched, so an empty list does not mean the place is not there. */
export type OsmFindResult = { found: OsmFound[]; credit: string; note?: string | null };
export type OsmImportResult = { segmentsAdded: number; placesAdded: number; alreadyThere: number; kmAdded: number; message: string; destinationsNamed: number };

/** The ways of travelling, and the numbers behind how long each takes and what it costs. Starting guesses until `reviewed`. */
export type ModeRow = {
  key: string; name: string; short: string; speedFactor: number; congestionShare: number; maxKph: number; waitMinutes: number;
  stopSecondsPerKm: number; maxKm: number | null; fareBase: number | null; farePerKm: number | null; fareMin: number | null;
  fareNote: string | null; enabled: boolean; sortOrder: number; reviewed: boolean; accessOnFoot: boolean;
};
export type ModeList = { rows: ModeRow[]; currency: string };
export type SaveMode = {
  key: string; short: string; speedFactor: number; congestionShare: number; maxKph: number; waitMinutes: number; stopSecondsPerKm: number;
  maxKm: number | null; fareBase: number | null; farePerKm: number | null; fareMin: number | null; fareNote: string | null;
  enabled: boolean; reason: string; accessOnFoot: boolean; currency: string | null;
};

export type SealingKeyRow = {
  version: number; keyId: string; source: string; status: number; activatedAt: string; retireAt: string | null; retiredAt: string | null;
  changedBy: string | null; reason: string | null; ageDays: number;
};
export type SealingStatus = {
  currentKeyId: string; currentVersion: number; ageDays: number; nextChange: string | null; auto: boolean; rotateDays: number; overlapDays: number;
  canGenerate: boolean; blocker: string | null; degraded: boolean; problem: string | null;
  keys: SealingKeyRow[]; notes: Protection[];
};
export type SealingOutcome = { message: string; status: SealingStatus };
export const SEALING_STATUS: Record<number, string> = { 1: 'Current', 2: 'Still accepted', 3: 'Retired' };

export type AuditRow = { at: string; who: string; role: string; action: string; detail: string | null; fingerprint: string; severity: number };
export type Audit = { intact: boolean; rows: number; head: string; brokenWhy: string | null; checkedAt: string; entries: AuditRow[]; total: number };

export const REPORT_KINDS: Record<number, string> = { 1: 'Heavy traffic', 2: 'Accident', 3: 'Road closed', 4: 'Flooding', 5: 'Checkpoint', 6: 'Something else' };
export const REPORT_SEVERITY: Record<number, string> = { 1: 'Slow', 2: 'Crawling', 3: 'Stopped' };
export const ROAD_CLASSES: Record<number, string> = { 1: 'Main road', 2: 'Secondary road', 3: 'Local road' };
export const CLOSURE_KINDS: Record<number, string> = { 1: 'Closed', 2: 'Slower', 3: 'Event' };
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const trafficApi = {
  overview: () => securePost<Overview>(`${BASE}/overview`, {}),
  setSwitch: (key: string, value: string, reason: string) => securePost<Overview>(`${BASE}/switch`, { key, value, reason }),

  segments: (query: string | null, area: string | null, needsLook: boolean, page: number) =>
    securePost<SegmentList>(`${BASE}/segments`, { query, area, needsLook, page }),
  segment: (id: string) => securePost<SegmentDetail>(`${BASE}/segments/get`, { id }),
  saveSegment: (body: SaveSegment) => securePost<SegmentDetail>(`${BASE}/segments/save`, body),
  saveUsual: (segmentId: string, days: number[], hours: number[], reason: string | null) =>
    securePost<SegmentDetail>(`${BASE}/segments/usual`, { segmentId, days, hours, reason }),
  removeSegment: (id: string) => securePost<{ removed: boolean }>(`${BASE}/segments/remove`, { id }),

  places: (query: string | null = null, kind: number | null = null, page = 0, pageSize: number | null = null) =>
    securePost<PlaceList>(`${BASE}/places`, { query, kind, page, pageSize }),
  savePlace: (body: SavePlace) => securePost<PlaceList>(`${BASE}/places/save`, body),

  benchmarks: () => securePost<BenchmarkList>(`${BASE}/benchmarks`, {}),
  saveBenchmark: (body: SaveBenchmark) => securePost<BenchmarkList>(`${BASE}/benchmarks/save`, body),
  removeBenchmark: (id: string) => securePost<BenchmarkList>(`${BASE}/benchmarks/remove`, { id }),
  calibrate: (id: string, reason: string) => securePost<CalibrateOutcome>(`${BASE}/benchmarks/calibrate`, { id, reason }),
  readiness: () => securePost<Readiness>(`${BASE}/readiness`, {}),
  sampleStatus: () => securePost<SampleStatus>(`${BASE}/sample/status`, {}),
  sampleSeed: () => securePost<SampleStatus>(`${BASE}/sample/seed`, {}),
  samplePurge: () => securePost<SampleStatus>(`${BASE}/sample/purge`, {}),

  reports: (status: number) => securePost<ReportQueue>(`${BASE}/reports`, { status }),
  decide: (id: string, approve: boolean, note: string | null) => securePost<ReportQueue>(`${BASE}/reports/decide`, { id, approve, note }),

  closures: () => securePost<Closures>(`${BASE}/closures`, {}),
  saveClosure: (body: SaveClosure) => securePost<Closures>(`${BASE}/closures/save`, body),
  closureAction: (id: string, action: 'publish' | 'end' | 'cancel') => securePost<Closures>(`${BASE}/closures/action`, { id, action }),

  quality: () => securePost<Quality>(`${BASE}/quality`, {}),
  privacy: () => securePost<Privacy>(`${BASE}/privacy`, {}),
  changePrivacy: (key: string, value: string, reason: string, reviewNote: string | null) =>
    securePost<PrivacyChangeOutcome>(`${BASE}/privacy/change`, { key, value, reason, reviewNote }),
  approvals: () => securePost<Approvals>(`${BASE}/approvals`, {}),
  decideApproval: (id: string, approve: boolean, note: string | null, confirmReview: boolean) =>
    securePost<Approvals>(`${BASE}/approvals/decide`, { id, approve, note, confirmReview }),
  withdrawApproval: (id: string) => securePost<Approvals>(`${BASE}/approvals/withdraw`, { id }),

  osmStatus: () => securePost<OsmStatus>(`${BASE}/osm`, {}),
  osmPreview: (area: OsmAreaPick) => securePost<OsmPreview>(`${BASE}/osm/preview`, area),
  osmImport: (area: OsmAreaPick, token: string | null, reason: string) =>
    securePost<OsmImportResult>(`${BASE}/osm/import`, { area, token, reason }),
  osmFind: (query: string, areaKey: string) => securePost<OsmFindResult>(`${BASE}/osm/find`, { query, areaKey }),
  modes: () => securePost<ModeList>(`${BASE}/modes`, {}),
  saveMode: (body: SaveMode) => securePost<ModeList>(`${BASE}/modes/save`, body),
  points: (query: string | null, onlyUnchecked: boolean, page: number) => securePost<PointList>(`${BASE}/points`, { query, onlyUnchecked, page }),
  savePoint: (body: SavePoint) => securePost<PointList>(`${BASE}/points/save`, body),
  removePoint: (id: string, reason: string) => securePost<PointList>(`${BASE}/points/remove`, { id, reason }),
  audit: (query: string | null, page: number) => securePost<Audit>(`${BASE}/audit`, { query, page }),
};

const SECURITY = '/api/v1/secure/admin/console/security/sealing';

/** The platform sealing key — what every module's requests are wrapped in. Needs its own permission. */
export const sealingApi = {
  status: () => securePost<SealingStatus>(SECURITY, {}),
  rotate: (reason: string, retirePreviousNow: boolean) => securePost<SealingOutcome>(`${SECURITY}/rotate`, { reason, retirePreviousNow }),
  retire: (version: number, reason: string) => securePost<SealingOutcome>(`${SECURITY}/retire`, { version, reason }),
  audit: (query: string | null, page: number) => securePost<Audit>(`${SECURITY}/audit`, { query, page }),
};


/** Stands, ranks and stops. `kinds` is flags: 1 bike, 2 keke, 4 taxi, 8 poda poda. */
export type PointRow = {
  id: string; name: string; area: string; latitude: number; longitude: number; kinds: number; hours: string | null; fareNote: string | null; note: string | null;
  checkedBy: string | null; checkedAt: string | null; published: boolean; isSample: boolean;
};
export type PointList = { rows: PointRow[]; total: number; unchecked: number; page: number; pageSize: number };
export type SavePoint = {
  id: string | null; name: string; area: string; latitude: number; longitude: number; kinds: number; hours: string | null; fareNote: string | null; note: string | null;
  published: boolean; markChecked: boolean; reason: string;
};


/* ---------------------------------------------------------------- riders */
/** Status: 1 waiting · 2 approved · 3 declined · 4 suspended. Source: 1 own · 2 stand leader · 3 field agent. Paper kinds: 1 face · 2 vehicle · 3 licence · 4 union card. */
export type RiderRow = {
  id: string; fullName: string; phone: string; plate: string; vehicleName: string; standName: string | null; agentName: string | null; source: number; status: number;
  statusName: string; submittedAt: string; waitingMinutes: number; claimed: boolean; online: boolean; isSample: boolean;
};
export type RiderCounts = { waiting: number; approved: number; declined: number; suspended: number; all: number; online: number };
export type RiderList = { rows: RiderRow[]; total: number; page: number; pageSize: number; counts: RiderCounts };
export type RiderPaper = { kind: number; name: string; sent: boolean; bytes: number; sentAt: string | null };
export type RiderCheck = { label: string; ok: boolean; detail: string | null };
export type RiderDetail = {
  row: RiderRow; vehicleNote: string; standText: string | null; reason: string | null; decidedBy: string | null; decidedAt: string | null; vouchedAt: string | null;
  ridesDone: number; openReports: number; papers: RiderPaper[]; checks: RiderCheck[];
};
export type RiderPaperFile = { contentType: string; dataBase64: string; bytes: number };
export type AgentRow = { id: string; userId: string; name: string; role: number; roleName: string; standName: string | null; area: string | null; signedUp: number; declined: number; appointed: string; appointedBy: string };
export type AgentList = { rows: AgentRow[] };
export type RideReportRow = { id: string; at: string; about: string; reporter: string; reason: string; text: string; status: number; resolvedBy: string | null; resolvedNote: string | null; riderId: string | null; riderName: string | null };
export type RideReportList = { rows: RideReportRow[]; open: number };
export const RIDER_SOURCES: Record<number, string> = { 1: 'On their own', 2: 'Stand leader', 3: 'Field agent' };

export const ridersAdminApi = {
  list: (status: number | null, query: string | null, source: number | null, page: number) => securePost<RiderList>(`${BASE}/riders`, { status, query, source, page }),
  get: (id: string) => securePost<RiderDetail>(`${BASE}/riders/get`, { id }),
  paper: (riderId: string, kind: number) => securePost<RiderPaperFile>(`${BASE}/riders/paper`, { riderId, kind }),
  approve: (id: string) => securePost<RiderDetail>(`${BASE}/riders/approve`, { id, reason: null }),
  decline: (id: string, reason: string) => securePost<RiderDetail>(`${BASE}/riders/decline`, { id, reason }),
  suspend: (id: string, reason: string) => securePost<RiderDetail>(`${BASE}/riders/suspend`, { id, reason }),
  reinstate: (id: string, reason: string) => securePost<RiderDetail>(`${BASE}/riders/reinstate`, { id, reason }),
  agents: () => securePost<AgentList>(`${BASE}/riders/agents`, {}),
  appoint: (phoneOrEmail: string, role: number, standId: string | null, area: string | null, reason: string) =>
    securePost<AgentList>(`${BASE}/riders/agents/appoint`, { phoneOrEmail, role, standId, area, reason }),
  removeAgent: (id: string, reason: string) => securePost<AgentList>(`${BASE}/riders/agents/remove`, { id, reason }),
  reports: () => securePost<RideReportList>(`${BASE}/riders/reports`, {}),
  resolve: (id: string, note: string) => securePost<RideReportList>(`${BASE}/riders/reports/resolve`, { id, note }),
};
