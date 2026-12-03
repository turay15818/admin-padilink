// GENERATED from the C# DTOs in ApiPadiLink.Application/Emergency/DTOs/{Guard,CommandBoard,Intel,Resilience}Dtos.cs.
// Do not edit by hand: the shapes are the API's, camel-cased by its serializer.

export type GuardScopeRequest = {
  institutionId?: string | null;
};

export type LedgerRequest = {
  institutionId?: string | null;
  kind?: string | null;
  actorId?: string | null;
  subjectId?: string | null;
  days?: number;
  take?: number;
  skip?: number;
  minSeverity?: number;
};

export type LedgerRow = {
  id: string;
  sequence: number;
  at: string;
  actorId: string;
  actor: string;
  role: string;
  kind: string;
  words: string;
  subjectType: string;
  subjectId: string | null;
  subject: string | null;
  detail: string | null;
  severity: number;
  ip: string | null;
  device: string | null;
};

export type LedgerChain = {
  intact: boolean;
  rows: number;
  brokenAt: number | null;
  brokenWhy: string | null;
  head: string;
  checkedAt: string;
};

export type LedgerCount = {
  name: string;
  count: number;
};

export type LedgerView = {
  scope: string;
  institutionId: string | null;
  total: number;
  rows: LedgerRow[];
  byKind: LedgerCount[];
  byActor: LedgerCount[];
  sensitive: number;
  days: number;
};

export type IncidentAccessRequest = {
  incidentId?: string;
};

export type IncidentAccessView = {
  incidentId: string;
  number: string;
  views: number;
  people: number;
  rows: LedgerRow[];
};

export type AccessMember = {
  userId: string;
  name: string;
  email: string | null;
  role: number;
  roleWords: string;
  place: string;
  lastSeenAt: string | null;
  sessions: number;
  views30: number;
  flags: string[];
};

export type AccessReview = {
  scope: string;
  institutionId: string | null;
  canRevoke: boolean;
  members: AccessMember[];
  findings: string[];
};

export type RevokeSessionsRequest = {
  userId?: string;
  reason?: string;
};

export type RevokeSessionsResult = {
  revoked: number;
  message: string;
};

export type GuardPolicyData = {
  twoPersonRemoval: boolean;
  twoPersonExport: boolean;
  requireAppLock: boolean;
  autoLockMinutes: number;
  smsFallback: boolean;
  approvalMinutes: number;
};

export type GuardPolicyView = {
  institutionId: string | null;
  scope: string;
  policy: GuardPolicyData;
  canEdit: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  smsAvailable: boolean;
};

export type SaveGuardPolicyRequest = {
  institutionId?: string | null;
  policy?: GuardPolicyData;
};

export type ApprovalRow = {
  id: string;
  kind: string;
  words: string;
  subject: string | null;
  reason: string;
  requestedById: string;
  requestedBy: string;
  requestedAt: string;
  expiresAt: string;
  status: number;
  statusWords: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  mine: boolean;
  canDecide: boolean;
};

export type ApprovalsView = {
  institutionId: string | null;
  waiting: ApprovalRow[];
  mine: ApprovalRow[];
  recent: ApprovalRow[];
};

export type RequestApprovalRequest = {
  institutionId?: string | null;
  kind?: string;
  subjectId?: string | null;
  subjectLabel?: string | null;
  reason?: string;
};

export type DecideApprovalRequest = {
  id?: string;
  approve?: boolean;
  note?: string | null;
};

export type DuressRequest = {
  note?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type DuressResult = {
  told: number;
  message: string;
};

export type BoardRequest = {
  incidentId?: string;
};

export type BoardSector = {
  name: string;
  lead: string | null;
};

export type SectorInput = {
  name: string;
  lead: string | null;
};

export type BoardCommander = {
  userId: string;
  name: string;
  post: string | null;
  openedAt: string;
  me: boolean;
};

export type BoardTask = {
  id: string;
  title: string;
  detail: string | null;
  priority: number;
  sector: string | null;
  assignee: string;
  responderId: string | null;
  institutionId: string | null;
  dueAt: string | null;
  overdue: boolean;
  status: number;
  statusWords: string;
  issuedAt: string;
  acknowledgedAt: string | null;
  doneAt: string | null;
  statusNote: string | null;
  issuedBy: string | null;
  code: string;
  minutesToAcknowledge: number | null;
};

export type BoardLogRow = {
  at: string;
  actor: string;
  kind: string;
  message: string;
  internal: boolean;
};

export type BoardAgency = {
  institutionId: string;
  name: string;
  role: string;
  units: number;
  openTasks: number;
};

export type BoardUnit = {
  assignmentId: string;
  who: string;
  agency: string;
  status: number;
  statusWords: string;
  assignedAt: string;
  onSceneAt: string | null;
};

export type BoardCheck = {
  key: string;
  words: string;
  tone: string;
};

export type TaskAssignee = {
  kind: string;
  id: string;
  name: string;
  detail: string | null;
};

export type CommandBoard = {
  incidentId: string;
  number: string;
  words: string | null;
  isSensitive: boolean;
  severity: number;
  status: number;
  place: string | null;
  reportedAt: string;
  commander: BoardCommander | null;
  post: string | null;
  objectives: string[];
  sectors: BoardSector[];
  tasks: BoardTask[];
  agencies: BoardAgency[];
  units: BoardUnit[];
  log: BoardLogRow[];
  checks: BoardCheck[];
  assignees: TaskAssignee[];
  canCommand: boolean;
  canTask: boolean;
  isLead: boolean;
};

export type AssumeCommandRequest = {
  incidentId?: string;
  post?: string | null;
  note?: string | null;
};

export type SaveBoardRequest = {
  incidentId?: string;
  post?: string | null;
  objectives?: string[];
  sectors?: SectorInput[];
};

export type SaveTaskRequest = {
  incidentId?: string;
  taskId?: string | null;
  title?: string;
  detail?: string | null;
  priority?: number;
  sector?: string | null;
  responderId?: string | null;
  institutionId?: string | null;
  dueAt?: string | null;
};

export type TaskStatusRequest = {
  incidentId?: string;
  taskId?: string;
  status?: number;
  note?: string | null;
};

export type CommandsRequest = {
  institutionId?: string | null;
  includeClosed?: boolean;
  days?: number;
};

export type CommandRow = {
  incidentId: string;
  number: string;
  words: string | null;
  isSensitive: boolean;
  severity: number;
  status: number;
  district: string | null;
  commander: string;
  openedAt: string;
  openTasks: number;
  overdue: number;
  unacknowledged: number;
  units: number;
};

export type CommandsOverview = {
  rows: CommandRow[];
  openTasks: number;
  overdue: number;
  unacknowledged: number;
};

export type ResponderTaskRow = {
  id: string;
  incidentId: string;
  number: string;
  title: string;
  detail: string | null;
  priority: number;
  sector: string | null;
  dueAt: string | null;
  status: number;
  statusWords: string;
  issuedBy: string | null;
  issuedAt: string;
};

export type ResponderTaskStatusRequest = {
  taskId?: string;
  status?: number;
  note?: string | null;
};

export type Milestone = {
  at: string;
  words: string;
  kind: string;
};

export type AfterActionFacts = {
  reportedAt: string;
  closedAt: string | null;
  minutesToAcknowledge: number | null;
  minutesToRoute: number | null;
  minutesToFirstUnit: number | null;
  minutesToOnScene: number | null;
  minutesToResolve: number | null;
  units: number;
  agencies: number;
  tasksIssued: number;
  tasksDone: number;
  tasksBlocked: number;
  medianMinutesToAcknowledgeTask: number | null;
  escalations: number;
  reroutes: number;
  alarms: number;
  peopleAffected: number | null;
  milestones: Milestone[];
};

export type AfterActionRecommendation = {
  text: string;
  owner: string | null;
  due: string | null;
};

export type RecommendationInput = {
  text: string;
  owner: string | null;
  due: string | null;
};

export type AfterActionView = {
  incidentId: string;
  number: string;
  words: string | null;
  isSensitive: boolean;
  severity: number;
  status: number;
  summary: string;
  wentWell: string;
  toImprove: string;
  recommendations: AfterActionRecommendation[];
  signedBy: string | null;
  signedAt: string | null;
  altered: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  facts: AfterActionFacts;
  canEdit: boolean;
  canSign: boolean;
  text: string;
};

export type SaveAfterActionRequest = {
  incidentId?: string;
  summary?: string | null;
  wentWell?: string | null;
  toImprove?: string | null;
  recommendations?: RecommendationInput[];
};

export type AfterActionListRequest = {
  institutionId?: string | null;
  days?: number;
};

export type AfterActionRow = {
  incidentId: string;
  number: string;
  words: string | null;
  isSensitive: boolean;
  severity: number;
  closedAt: string | null;
  status: number;
  signedBy: string | null;
  recommendations: number;
};

export type AfterActionList = {
  rows: AfterActionRow[];
  closed: number;
  written: number;
  signed: number;
};

export type IntelSearchRequest = {
  institutionId?: string | null;
  query?: string | null;
  kind?: number | null;
  watchOnly?: boolean;
  take?: number;
};

export type IntelEntityRow = {
  id: string;
  kind: number;
  kindWords: string;
  label: string;
  notes: string | null;
  restricted: boolean;
  watch: boolean;
  incidents: number;
  links: number;
  lastSeen: string | null;
  createdBy: string | null;
  createdAt: string;
};

export type IntelList = {
  scope: string;
  institutionId: string | null;
  rows: IntelEntityRow[];
  total: number;
  canWrite: boolean;
  canRestrict: boolean;
};

export type IntelIdRequest = {
  id?: string;
};

export type IntelLinkRow = {
  id: string;
  role: string;
  note: string | null;
  incidentId: string | null;
  incidentNumber: string | null;
  incidentWords: string | null;
  incidentAt: string | null;
  severity: number | null;
  district: string | null;
  otherEntityId: string | null;
  otherLabel: string | null;
  otherKind: number | null;
  createdBy: string | null;
  at: string;
};

export type IntelEntityView = {
  entity: IntelEntityRow;
  links: IntelLinkRow[];
  hiddenIncidents: number;
  related: IntelEntityRow[];
  canWrite: boolean;
};

export type SaveIntelEntityRequest = {
  id?: string | null;
  institutionId?: string | null;
  kind?: number;
  label?: string;
  notes?: string | null;
  restricted?: boolean;
  watch?: boolean;
};

export type SaveIntelLinkRequest = {
  entityId?: string;
  incidentId?: string | null;
  otherEntityId?: string | null;
  role?: string;
  note?: string | null;
};

export type IntelGraphRequest = {
  entityId?: string | null;
  incidentId?: string | null;
  depth?: number;
};

export type GraphNode = {
  id: string;
  type: string;
  kind: number | null;
  label: string;
  sub: string | null;
  weight: number;
  watch: boolean;
  severity: number | null;
};

export type GraphEdge = {
  from: string;
  to: string;
  role: string;
};

export type IntelGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  centre: string;
  hidden: number;
};

export type IntelPatternsRequest = {
  institutionId?: string | null;
  days?: number;
};

export type PatternIncident = {
  id: string;
  number: string;
  at: string;
  severity: number;
  district: string | null;
};

export type IntelPattern = {
  key: string;
  kind: string;
  severity: number;
  title: string;
  words: string;
  entityId: string | null;
  incidents: PatternIncident[];
};

export type IntelPatterns = {
  scope: string;
  days: number;
  patterns: IntelPattern[];
};

export type IncidentIntelRequest = {
  incidentId?: string;
};

export type IncidentIntel = {
  links: IntelLinkRow[];
  entities: IntelEntityRow[];
  canWrite: boolean;
};

export type PlaybackRequest = {
  incidentId?: string;
};

export type TrackPoint = {
  seconds: number;
  latitude: number;
  longitude: number;
};

export type PlaybackTrack = {
  name: string;
  kind: string;
  points: TrackPoint[];
};

export type PlaybackFrame = {
  at: string;
  seconds: number;
  kind: string;
  words: string;
  actor: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type Playback = {
  incidentId: string;
  number: string;
  from: string;
  to: string;
  durationSeconds: number;
  located: boolean;
  frames: PlaybackFrame[];
  tracks: PlaybackTrack[];
};

export type SmsRow = {
  kind: string;
  to: string;
  sentAt: string;
  sent: boolean;
  repliedAt: string | null;
  reply: string | null;
};

export type ResilienceView = {
  smsAvailable: boolean;
  smsFallbackOn: boolean;
  sent7d: number;
  replied7d: number;
  recent: SmsRow[];
  replies: string[];
};
