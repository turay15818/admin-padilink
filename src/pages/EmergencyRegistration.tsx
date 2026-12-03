/**
 * Registration: handing out codes, and deciding on what comes back.
 *
 * <p>The directory is kept by the services themselves. An administrator issues a code — for a
 * category, for one service, for one area — and gives it to the people who run the offices. They
 * describe the service, pin each office and give its numbers; the office waits as a draft until
 * somebody here has looked at it. So this page has two halves that belong together: the codes that
 * go out, with the letter that goes with each, and the queue of applications that come back, each
 * with a checklist of what a dispatcher would miss if it went live as it stands.</p>
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '../theme/ThemeProvider';
import { Actions, Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Textarea, Toasts, fmtDateTime, useToasts } from '../components/ui';
import { Select } from '../components/Select';
import { QrCode } from '../components/QrCode';
import {
  FACILITY_KIND, REVIEW_WORDS, emergencyApi,
  type DirectoryOverview, type InstitutionRow, type RegistrationCodeRow, type RegistrationQueue, type RegistrationReviewRow,
} from '../api/emergency';
import type { AdminIdentity } from '../api/admin';
import { AreaFields } from '../geo/AreaFields';
import { consoleKit } from '../geo/consoleKit';
import { EMPTY_GEO, NO_CHOICE, type AreaChoice, type GeoPicker } from '../geo/area';
import { openLetters, registerLink, shareText } from '../lib/registrationLetter';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);
type Tab = 'queue' | 'codes';

export function EmergencyRegistration({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'codes' ? 'codes' : 'queue';
  const [overview, setOverview] = useState<DirectoryOverview | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  void identity;

  useEffect(() => {
    emergencyApi.overview().then(setOverview).catch((caught: unknown) => setError(err(caught, 'Could not load the categories.')));
  }, []);

  const go = (next: Tab) => { const p = new URLSearchParams(params); p.set('tab', next); setParams(p, { replace: true }); };

  if (error && !overview) return <ErrorNote message={error} />;
  if (!overview) return <Loading />;

  const tabStyle = (on: boolean): CSSProperties => ({
    padding: '9px 16px', borderRadius: 10, border: `1px solid ${on ? t.brand : t.border}`, background: on ? t.brandSoft : 'transparent',
    color: on ? t.brand : t.textMuted, fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit',
  });

  return (
    <>
      <PageHeader
        title="Registration"
        subtitle="Give a code to the people who run the offices, and decide on what they send back. Nothing reaches a citizen until it has been approved here."
      />
      <div role="tablist" style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <button type="button" role="tab" aria-selected={tab === 'queue'} data-tab="queue" style={tabStyle(tab === 'queue')} onClick={() => go('queue')}>
          Review queue{waiting ? ` · ${waiting}` : ''}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'codes'} data-tab="codes" style={tabStyle(tab === 'codes')} onClick={() => go('codes')}>Registration codes</button>
      </div>
      {tab === 'queue'
        ? <QueueTab overview={overview} push={push} onCount={setWaiting} />
        : <CodesTab overview={overview} push={push} initialSector={params.get('sector')} />}
      <Toasts toasts={toasts} />
    </>
  );
}

/* ============================================================================================ */
/*  the review queue                                                                            */
/* ============================================================================================ */

const REVIEW_TONE: Record<number, 'warning' | 'info' | 'success' | 'danger'> = { 1: 'warning', 2: 'info', 3: 'success', 4: 'danger' };

function QueueTab({ overview, push, onCount }: { overview: DirectoryOverview; push: (m: string, tone?: 'ok' | 'error') => void; onCount: (n: number) => void }) {
  const { t } = useTheme();
  const [view, setView] = useState<'open' | 3 | 4>('open');
  const [sectorId, setSectorId] = useState('');
  const [district, setDistrict] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<RegistrationQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ row: RegistrationReviewRow; decision: 1 | 2 | 3 } | null>(null);

  useEffect(() => { const id = window.setTimeout(() => setQuery(search.trim()), 300); return () => window.clearTimeout(id); }, [search]);

  const load = useCallback(() => {
    emergencyApi.registrationQueue({ review: view === 'open' ? null : view, sectorId: sectorId || null, districtSlug: district || null, search: query || null })
      .then(r => { setData(r); setError(null); onCount(r.counts.pending + r.counts.changesRequested); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the applications.')));
  }, [view, sectorId, district, query, onCount]);
  useEffect(load, [load]);

  const chip = (on: boolean): CSSProperties => ({
    padding: '6px 12px', borderRadius: 999, border: `1px solid ${on ? t.brand : t.border}`, background: on ? t.brandSoft : t.surface,
    color: on ? t.brand : t.textMuted, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  });
  const counts = data?.counts;

  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <button type="button" style={chip(view === 'open')} onClick={() => setView('open')} data-view="open">Needs a decision{counts ? ` · ${counts.pending + counts.changesRequested}` : ''}</button>
        <button type="button" style={chip(view === 3)} onClick={() => setView(3)} data-view="approved">Approved{counts ? ` · ${counts.approved}` : ''}</button>
        <button type="button" style={chip(view === 4)} onClick={() => setView(4)} data-view="refused">Refused{counts ? ` · ${counts.rejected}` : ''}</button>
        <span style={{ flex: 1 }} />
        <div style={{ width: 200 }}>
          <Select value={sectorId || null} onChange={setSectorId} placeholder="Every category" clearable clearLabel="Every category" options={overview.sectors.map(s => ({ value: s.id, label: s.name }))} />
        </div>
        <div style={{ width: 200 }}>
          <Select value={district || null} onChange={setDistrict} placeholder="Every district" clearable clearLabel="Every district" options={overview.districts.map(d => ({ value: d.slug, label: d.name }))} />
        </div>
        <div style={{ width: 230 }}><Input value={search} onChange={setSearch} placeholder="Reference, office, service or person" /></div>
      </div>

      {error && !data ? <ErrorNote message={error} /> : !data ? <Loading /> : data.rows.length === 0 ? (
        <EmptyState icon="📭" title={view === 'open' ? 'Nothing is waiting' : 'Nothing here'} message={view === 'open' ? 'When somebody registers an office with a code, it appears here for you to check.' : undefined} />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {data.rows.map(row => <ApplicationCard key={row.id} row={row} onDecide={decision => setDeciding({ row, decision })} />)}
        </div>
      )}

      {deciding ? (
        <DecisionDialog
          row={deciding.row} decision={deciding.decision} onClose={() => setDeciding(null)}
          onDone={message => { push(message); setDeciding(null); load(); }} onFail={message => push(message, 'error')}
        />
      ) : null}
    </>
  );
}

function ApplicationCard({ row, onDecide }: { row: RegistrationReviewRow; onDecide: (d: 1 | 2 | 3) => void }) {
  const { t } = useTheme();
  const open = row.review === 1 || row.review === 2;
  const where = [row.chiefdomName ? `${row.chiefdomName} chiefdom` : null, row.districtName ? `${row.districtName} district` : null, row.regionName].filter(Boolean).join(' · ');
  const bar = row.completeness >= 80 ? t.success : row.completeness >= 50 ? t.warning : t.danger;
  return (
    <Card>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: t.text }}>{row.facilityName}</div>
        <Pill tone={REVIEW_TONE[row.review] ?? 'neutral'}>{REVIEW_WORDS[row.review] ?? 'Waiting'}</Pill>
        {row.headOffice ? <Pill tone="accent">Head office</Pill> : null}
        {row.parentName ? <Pill tone="neutral">Reports to {row.parentName}</Pill> : null}
        <span style={{ flex: 1 }} />
        <code style={{ fontSize: 12.5, color: t.textMuted, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{row.reference}</code>
      </div>
      <div style={{ fontSize: 13, color: t.textMuted, marginTop: 4, lineHeight: 1.6 }}>
        <Link to={`/emergency/institutions/${row.institutionId}`} style={{ color: t.brand, fontWeight: 700, textDecoration: 'none' }}>{row.institutionName}</Link>
        {row.institutionNew ? <> · <strong style={{ color: t.warning }}>a new service, not yet verified</strong></> : null}
        {' · '}{row.sectorName}{' · '}{FACILITY_KIND[row.facilityKind] ?? 'Office'}
        <br />{where || 'No place given'}{row.community ? ` · ${row.community}` : ''}{row.address ? ` · ${row.address}` : ''}
        <br />Registered by <strong style={{ color: t.text }}>{row.personName}</strong>{row.personPhone ? ` · ${row.personPhone}` : ''} · {fmtDateTime(row.registeredAt)}
        <br />Code <code style={{ fontFamily: 'ui-monospace, monospace' }}>{row.code}</code>{row.issuedTo ? ` · issued to ${row.issuedTo}` : row.codeLabel ? ` · ${row.codeLabel}` : ''}
        {row.publicPhone ? ` · public line ${row.publicPhone}` : ''}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
        <div style={{ flex: 1, height: 8, borderRadius: 999, background: t.surfaceMuted, overflow: 'hidden' }} aria-label={`${row.completeness}% complete`}>
          <div style={{ width: `${row.completeness}%`, height: '100%', background: bar }} />
        </div>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: t.text, minWidth: 44, textAlign: 'right' }}>{row.completeness}%</span>
      </div>
      <div style={{ display: 'grid', gap: '6px 18px', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', marginTop: 10 }}>
        {row.checks.map(c => (
          <div key={c.key} data-check={c.key} data-ok={c.ok} style={{ display: 'flex', gap: 8, fontSize: 12.5, lineHeight: 1.45 }}>
            <span aria-hidden style={{ width: 16, height: 16, borderRadius: 999, flex: 'none', marginTop: 1, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 900, background: c.ok ? t.successSoft : t.warningSoft, color: c.ok ? t.success : t.warning }}>{c.ok ? '✓' : '!'}</span>
            <span><strong style={{ color: t.text }}>{c.label}</strong>{c.detail ? <span style={{ color: t.textMuted }}> — {c.detail}</span> : null}</span>
          </div>
        ))}
      </div>

      {row.reviewNote ? (
        <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 10, background: t.surfaceMuted, fontSize: 12.5, color: t.textMuted }}>
          <strong style={{ color: t.text }}>{row.reviewedBy ?? 'An administrator'}:</strong> {row.reviewNote}{row.reviewedAt ? ` · ${fmtDateTime(row.reviewedAt)}` : ''}
        </div>
      ) : null}

      {open ? (
        <Actions>
          <Link to={`/emergency/institutions/${row.institutionId}`} style={{ textDecoration: 'none' }}><Button>Open the service</Button></Link>
          <Button tone="danger" onClick={() => onDecide(3)}>Refuse</Button>
          <Button onClick={() => onDecide(2)}>Send back with a note</Button>
          <Button tone="primary" onClick={() => onDecide(1)}>Approve and publish</Button>
        </Actions>
      ) : null}
    </Card>
  );
}

function DecisionDialog({ row, decision, onClose, onDone, onFail }: {
  row: RegistrationReviewRow; decision: 1 | 2 | 3; onClose: () => void; onDone: (message: string) => void; onFail: (message: string) => void;
}) {
  const { t } = useTheme();
  const [note, setNote] = useState('');
  const [verifyInstitution, setVerifyInstitution] = useState(true);
  const [busy, setBusy] = useState(false);
  const needsNote = decision !== 1;
  const missing = row.checks.filter(c => !c.ok);
  const title = decision === 1 ? `Approve ${row.facilityName}` : decision === 2 ? `Send ${row.facilityName} back` : `Refuse ${row.facilityName}`;

  const send = () => {
    setBusy(true);
    emergencyApi.decideRegistration({ id: row.id, decision, note: note.trim() || null, verifyInstitution })
      .then(() => onDone(decision === 1 ? `${row.facilityName} is verified and live.` : decision === 2 ? 'Sent back with your note.' : `${row.facilityName} was refused.`))
      .catch((caught: unknown) => onFail(err(caught, 'Could not record the decision.')))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={title} onClose={onClose} width={520}>
      {decision === 1 ? (
        <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
          The office is marked verified and made active: it is routed to and shown to citizens from now on.
          {missing.length > 0 ? <> Still missing: <strong style={{ color: t.text }}>{missing.map(m => m.label.toLowerCase()).join(', ')}</strong>. You can approve anyway and fill them in from the service page.</> : null}
        </div>
      ) : decision === 2 ? (
        <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>Say what needs changing. The registrant sees your note against their application, and it returns here as soon as they change something.</div>
      ) : (
        <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
          The office is removed, its name is free to register again, and the registrant comes off its desk.
          {row.institutionNew ? ' The service they created is archived with it, because nothing else is under it.' : ''} They see your reason.
        </div>
      )}
      <Field label={needsNote ? 'Note to the registrant' : 'Note (optional)'} hint={decision === 1 ? 'Kept with the verification: "phoned the commander", "visited on 12 March".' : undefined}>
        <Textarea value={note} onChange={setNote} rows={3} placeholder={decision === 2 ? 'Add the chiefdom and a landmark a driver would know.' : decision === 3 ? 'Not a recognised service.' : ''} />
      </Field>
      {decision === 1 && row.institutionNew ? (
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: t.text, cursor: 'pointer' }}>
          <input type="checkbox" checked={verifyInstitution} onChange={e => setVerifyInstitution(e.target.checked)} />
          Also mark <strong>{row.institutionName}</strong> as verified
        </label>
      ) : null}
      <Actions>
        <Button onClick={onClose}>Cancel</Button>
        <Button tone={decision === 3 ? 'danger' : 'primary'} disabled={busy || (needsNote && !note.trim())} onClick={send}>
          {busy ? 'Saving…' : decision === 1 ? 'Approve' : decision === 2 ? 'Send back' : 'Refuse'}
        </Button>
      </Actions>
    </Modal>
  );
}

/* ============================================================================================ */
/*  the codes                                                                                   */
/* ============================================================================================ */

type Where = 'anywhere' | 'area' | 'each';

const GRANT_WORDS: Record<number, string> = { 1: 'Dispatcher', 2: 'Supervisor' };

function CodesTab({ overview, push, initialSector }: { overview: DirectoryOverview; push: (m: string, tone?: 'ok' | 'error') => void; initialSector: string | null }) {
  const { t } = useTheme();
  const [sectorId, setSectorId] = useState(initialSector ?? '');
  const [showSpent, setShowSpent] = useState(false);
  const [codes, setCodes] = useState<RegistrationCodeRow[] | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<RegistrationCodeRow[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(() => {
    emergencyApi.codes(sectorId || null, showSpent).then(r => setCodes(r.codes)).catch((caught: unknown) => push(err(caught, 'Could not load the codes.'), 'error'));
  }, [sectorId, showSpent, push]);
  useEffect(load, [load]);

  const copy = (key: string, text: string) => {
    try { void navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(null), 1500); } catch { push('Copy it from the screen — the browser blocked the clipboard.', 'error'); }
  };
  const letters = (rows: RegistrationCodeRow[]) => { if (!openLetters(rows)) push('Allow pop-ups for this page to print the letters.', 'error'); };
  const revoke = (row: RegistrationCodeRow) => {
    setBusy(true);
    emergencyApi.revokeCode(row.id).then(() => { push(`${row.code} withdrawn.`); load(); }).catch((caught: unknown) => push(err(caught, 'Could not withdraw it.'), 'error')).finally(() => setBusy(false));
  };

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <Button tone="primary" onClick={() => setIssuing(v => !v)}>{issuing ? 'Close the form' : 'Issue codes'}</Button>
        <div style={{ width: 220 }}>
          <Select value={sectorId || null} onChange={setSectorId} placeholder="Every category" clearable clearLabel="Every category" options={overview.sectors.map(s => ({ value: s.id, label: s.name }))} />
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, color: t.textMuted, marginLeft: 'auto' }}>
          <input type="checkbox" checked={showSpent} onChange={e => setShowSpent(e.target.checked)} /> Show spent and withdrawn
        </label>
      </div>

      {issuing ? (
        <IssueForm
          overview={overview} initialSector={sectorId} busy={busy}
          onIssue={body => {
            setBusy(true);
            emergencyApi.issueCodes(body)
              .then(r => { setIssued(r.codes); setIssuing(false); load(); })
              .catch((caught: unknown) => push(err(caught, 'Could not issue the codes.'), 'error'))
              .finally(() => setBusy(false));
          }}
        />
      ) : null}

      {codes === null ? <Loading /> : codes.length === 0 ? (
        <EmptyState icon="🔑" title="No codes yet" message="Issue one for a category, a service or an area, and hand it to the people who run the offices." />
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {codes.map(row => (
            <Card key={row.id} pad={14}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <code style={{ fontSize: 17, fontWeight: 800, letterSpacing: 1, color: row.usable ? t.text : t.textSubtle, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{row.code}</code>
                {row.usable ? <Pill tone="success">Live</Pill> : row.active ? <Pill tone="neutral">Spent</Pill> : <Pill tone="danger">Withdrawn</Pill>}
                <Pill tone="info">{GRANT_WORDS[row.grant] ?? 'Dispatcher'}</Pill>
                <Pill tone="neutral">{row.sectorName}</Pill>
                <span style={{ flex: 1 }} />
                <Button size="sm" tone="subtle" onClick={() => copy(`c-${row.id}`, row.code)}>{copied === `c-${row.id}` ? 'Copied' : 'Copy code'}</Button>
                <Button size="sm" tone="subtle" onClick={() => copy(`m-${row.id}`, shareText(row))}>{copied === `m-${row.id}` ? 'Copied' : 'Copy message'}</Button>
                <Button size="sm" tone="subtle" onClick={() => letters([row])}>Letter</Button>
                {row.usable ? <Button size="sm" tone="danger" disabled={busy} onClick={() => revoke(row)}>Withdraw</Button> : null}
              </div>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 6, lineHeight: 1.6 }}>
                <strong style={{ color: t.text }}>{row.areaWords}</strong>
                {' · '}{row.institutionName ?? `any service in ${row.sectorName}`}
                {row.issuedTo ? ` · for ${row.issuedTo}` : ''}{row.label ? ` · ${row.label}` : ''}
                <br />Used {row.uses}{row.maxUses ? ` of ${row.maxUses}` : ''}{row.maxOfficesPerPerson ? ` · ${row.maxOfficesPerPerson} per person` : ''}
                {row.expiresAt ? ` · expires ${fmtDateTime(row.expiresAt)}` : ' · never expires'}{row.issuedByName ? ` · issued by ${row.issuedByName}` : ''}
              </div>
              {row.registrations.length > 0 ? (
                <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
                  {row.registrations.map(r => (
                    <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5, flexWrap: 'wrap' }}>
                      <strong style={{ color: t.text }}>{r.facilityName}</strong>
                      <span style={{ color: t.textMuted }}>{r.institutionName} · {r.personName}{r.personPhone ? ` · ${r.personPhone}` : ''} · {fmtDateTime(r.registeredAt)} · {r.reference}</span>
                      <Pill tone={REVIEW_TONE[r.review] ?? 'neutral'}>{REVIEW_WORDS[r.review] ?? 'Waiting'}</Pill>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {issued ? (
        <IssuedDialog rows={issued} onClose={() => setIssued(null)} copied={copied} copy={copy} letters={letters} />
      ) : null}
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 13.5, fontWeight: 800, color: t.text }}>{title}</div>
      {hint ? <div style={{ fontSize: 12.5, color: t.textMuted, margin: '2px 0 8px', lineHeight: 1.5 }}>{hint}</div> : <div style={{ height: 8 }} />}
      {children}
    </div>
  );
}

function IssueForm({ overview, initialSector, busy, onIssue }: {
  overview: DirectoryOverview; initialSector: string; busy: boolean; onIssue: (body: Parameters<typeof emergencyApi.issueCodes>[0]) => void;
}) {
  const { t } = useTheme();
  const [sectorId, setSectorId] = useState(initialSector);
  const [institutions, setInstitutions] = useState<InstitutionRow[]>([]);
  const [institutionId, setInstitutionId] = useState('');
  const [issuedTo, setIssuedTo] = useState('');
  const [label, setLabel] = useState('');
  const [where, setWhere] = useState<Where>('anywhere');
  const [picker, setPicker] = useState<GeoPicker>(EMPTY_GEO);
  const [area, setArea] = useState<AreaChoice>({ ...NO_CHOICE });
  const [each, setEach] = useState<string[]>([]);
  const [grant, setGrant] = useState(1);
  const [maxUses, setMaxUses] = useState(1);
  const [perPerson, setPerPerson] = useState(0);
  const [days, setDays] = useState(90);
  const [count, setCount] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => { emergencyApi.geography(null).then(setPicker).catch(() => setPicker(EMPTY_GEO)); }, []);
  useEffect(() => {
    setInstitutionId('');
    if (!sectorId) { setInstitutions([]); return; }
    emergencyApi.searchInstitutions({ sectorId, pageSize: 100 }).then(page => setInstitutions(page.items)).catch(() => setInstitutions([]));
  }, [sectorId]);

  const toggleEach = (slug: string) => setEach(cur => (cur.includes(slug) ? cur.filter(x => x !== slug) : [...cur, slug]));
  const toggleRegion = (regionSlug: string) => {
    const inRegion = picker.districts.filter(d => d.regionSlug === regionSlug).map(d => d.slug);
    setEach(cur => (inRegion.every(s => cur.includes(s)) ? cur.filter(s => !inRegion.includes(s)) : [...new Set([...cur, ...inRegion])]));
  };

  const total = where === 'each' ? each.length : where === 'anywhere' ? count : 1;
  const ready = Boolean(sectorId) && (where !== 'each' || each.length > 0) && !busy;

  const submit = () => onIssue({
    sectorId, institutionId: institutionId || null, issuedTo: issuedTo.trim() || null, label: label.trim() || null,
    grant, maxUses, maxOfficesPerPerson: perPerson, expiresInDays: days || null, note: note.trim() || null,
    regionSlug: where === 'area' ? area.regionSlug || null : null,
    districtSlug: where === 'area' ? area.districtSlug || null : null,
    chiefdomId: where === 'area' ? area.chiefdomId || null : null,
    districtSlugs: where === 'each' ? each : [],
    count: where === 'anywhere' ? count : 1,
  });

  const radio = (value: Where, title: string, hint: string) => (
    <label key={value} style={{ display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 12, border: `1px solid ${where === value ? t.brand : t.border}`, background: where === value ? t.brandSoft : 'transparent', cursor: 'pointer', flex: '1 1 220px' }}>
      <input type="radio" name="where" checked={where === value} onChange={() => setWhere(value)} />
      <span><strong style={{ color: t.text, fontSize: 13 }}>{title}</strong><br /><span style={{ fontSize: 12, color: t.textMuted }}>{hint}</span></span>
    </label>
  );

  return (
    <Card style={{ marginBottom: 14 }}>
      <Section title="1 · Who it is for" hint="A category, and optionally one service. Bound to a service, everyone who redeems it joins that service; unbound, each registrant describes their own.">
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
          <Field label="Category">
            <Select value={sectorId || null} onChange={setSectorId} placeholder="Pick a category" options={overview.sectors.map(s => ({ value: s.id, label: s.name }))} />
          </Field>
          <Field label="Service" hint="Leave empty to let each person name theirs.">
            <Select value={institutionId || null} onChange={setInstitutionId} placeholder={sectorId ? 'Any service in this category' : 'Pick a category first'} disabled={!sectorId} clearable clearLabel="Any service in this category"
              options={institutions.map(i => ({ value: i.id, label: i.name }))} />
          </Field>
          <Field label="Handed to" hint="Printed on the letter and kept in the audit trail."><Input value={issuedTo} onChange={setIssuedTo} placeholder="Bo District Police Command" /></Field>
          <Field label="Label" hint="For your own list."><Input value={label} onChange={setLabel} placeholder="Roll-out, October" /></Field>
        </div>
      </Section>

      <Section title="2 · Where it works" hint="Every office registered with the code must stand inside this area, and the registrant's form only offers it.">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          {radio('anywhere', 'Anywhere in the country', 'One or several identical codes.')}
          {radio('area', 'One region, district or chiefdom', 'One code limited to the area you pick.')}
          {radio('each', 'One code for each district', 'A roll-out: a separate code per district you tick.')}
        </div>
        {where === 'area' ? (
          <div style={{ display: 'grid', gap: '0 14px', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
            <AreaFields kit={consoleKit} picker={picker} level={5} purpose="office" choice={area} onChange={setArea} />
          </div>
        ) : null}
        {where === 'each' ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {picker.regions.map(r => {
              const ds = picker.districts.filter(d => d.regionSlug === r.slug);
              const all = ds.every(d => each.includes(d.slug));
              return (
                <div key={r.slug} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="button" onClick={() => toggleRegion(r.slug)} style={{ width: 150, textAlign: 'left', background: 'none', border: 'none', padding: 0, fontWeight: 800, fontSize: 12.5, color: all ? t.brand : t.textMuted, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {r.name}{all ? ' ✓' : ''}
                  </button>
                  {ds.map(d => (
                    <button key={d.slug} type="button" aria-pressed={each.includes(d.slug)} onClick={() => toggleEach(d.slug)} data-district={d.slug}
                      style={{ padding: '5px 11px', borderRadius: 999, border: `1px solid ${each.includes(d.slug) ? t.brand : t.border}`, background: each.includes(d.slug) ? t.brandSoft : 'transparent', color: each.includes(d.slug) ? t.brand : t.text, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                      {d.name}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : null}
      </Section>

      <Section title="3 · What they become, and how much they may register">
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          <Field label="Makes the person a">
            <Select value={String(grant)} onChange={v => setGrant(Number(v))} options={[{ value: '1', label: 'Dispatcher', detail: 'works their own office\'s desk' }, { value: '2', label: 'Supervisor', detail: 'runs the service and every office under it' }]} />
          </Field>
          <Field label="Offices the code may register" hint="Across everyone. 0 for no limit."><Input type="number" value={String(maxUses)} onChange={v => setMaxUses(Math.max(0, Number(v) || 0))} /></Field>
          <Field label="Offices per person" hint="One for a single-office code, a number for a head office with branches. 0 for no limit."><Input type="number" value={String(perPerson)} onChange={v => setPerPerson(Math.max(0, Number(v) || 0))} /></Field>
          <Field label="Expires in days" hint="0 for never."><Input type="number" value={String(days)} onChange={v => setDays(Math.max(0, Number(v) || 0))} /></Field>
          {where === 'anywhere' ? <Field label="How many codes" hint="Identical, each with its own text."><Input type="number" value={String(count)} onChange={v => setCount(Math.min(60, Math.max(1, Number(v) || 1)))} /></Field> : null}
        </div>
        <Field label="Note" hint="For your own eye."><Input value={note} onChange={setNote} placeholder="" /></Field>
      </Section>

      <Actions>
        <span style={{ marginRight: 'auto', fontSize: 12.5, color: t.textMuted }}>{ready ? `Will issue ${total} ${total === 1 ? 'code' : 'codes'}.` : where === 'each' && sectorId ? 'Tick at least one district.' : 'Pick a category.'}</span>
        <Button tone="primary" disabled={!ready} onClick={submit}>{busy ? 'Issuing…' : total > 1 ? `Issue ${total} codes` : 'Issue the code'}</Button>
      </Actions>
    </Card>
  );
}

function IssuedDialog({ rows, onClose, copied, copy, letters }: {
  rows: RegistrationCodeRow[]; onClose: () => void; copied: string | null; copy: (key: string, text: string) => void; letters: (rows: RegistrationCodeRow[]) => void;
}) {
  const { t } = useTheme();
  const allText = useMemo(() => rows.map(shareText).join('\n\n———\n\n'), [rows]);
  return (
    <Modal title={rows.length === 1 ? 'Code issued' : `${rows.length} codes issued`} onClose={onClose} width={640}>
      <div style={{ fontSize: 13, color: t.textMuted, lineHeight: 1.6, marginBottom: 12 }}>
        Hand each one over as a printed letter, a message or just the code. The letter carries a QR that opens the registration page with the code already filled in.
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <Button tone="primary" onClick={() => letters(rows)}>Print {rows.length === 1 ? 'the letter' : 'all letters'}</Button>
        <Button onClick={() => copy('all', allText)}>{copied === 'all' ? 'Copied' : rows.length === 1 ? 'Copy message' : 'Copy all messages'}</Button>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {rows.map(row => (
          <div key={row.id} style={{ display: 'flex', gap: 14, alignItems: 'center', border: `1px solid ${t.border}`, borderRadius: 12, padding: 12 }}>
            <QrCode value={registerLink(row.code)} size={84} title={`Register with ${row.code}`} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <code style={{ fontSize: 18, fontWeight: 800, letterSpacing: 1, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: t.text }}>{row.code}</code>
              <div style={{ fontSize: 12.5, color: t.textMuted, marginTop: 3 }}>{row.areaWords}{row.issuedTo ? ` · ${row.issuedTo}` : ''}</div>
            </div>
            <Button size="sm" tone="subtle" onClick={() => copy(`c-${row.id}`, row.code)}>{copied === `c-${row.id}` ? 'Copied' : 'Copy'}</Button>
            <Button size="sm" tone="subtle" onClick={() => letters([row])}>Letter</Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
