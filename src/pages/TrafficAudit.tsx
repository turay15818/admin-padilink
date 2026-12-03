/**
 * Audit log — every change made to traffic, in a chain that shows if anything was altered afterwards.
 *
 * <p>Each entry carries a fingerprint that depends on the entry before it. Edit or remove an old row and every fingerprint
 * after it stops matching, which this page reports at the top as a broken chain with the place it broke. The log is read
 * here and nowhere written by hand.</p>
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Card, Cell, ErrorNote, Input, Loading, PageHeader, Pill, Row, Table } from '../components/ui';
import { Pagination } from '../components/Pagination';
import { trafficApi, type Audit } from '../api/traffic';
import type { AdminIdentity } from '../api/admin';
import { err, whenWords } from './trafficParts';

const PAGE = 30;

export function TrafficAudit({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const [data, setData] = useState<Audit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  void identity;

  const load = useCallback(() => {
    trafficApi.audit(query.trim() || null, page - 1)
      .then(a => { setData(a); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the audit log.')));
  }, [query, page]);
  useEffect(() => { const handle = window.setTimeout(load, 180); return () => window.clearTimeout(handle); }, [load]);

  if (error && !data) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="Audit log" subtitle="Who changed what on the traffic module, and when. Entries cannot be edited, and the chain below shows if one ever was." />

      <Card style={{ marginBottom: 16, borderColor: data.intact ? t.success : t.danger }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <Pill tone={data.intact ? 'success' : 'danger'}>{data.intact ? 'Chain intact' : 'Chain broken'}</Pill>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 14, color: t.text, lineHeight: 1.55 }}>
              {data.intact
                ? `All ${data.rows} entries link to the one before. Nothing has been altered or removed.`
                : (data.brokenWhy ?? 'An entry no longer links to the one before it.')}
            </div>
            <div style={{ fontSize: 12, color: t.textSubtle, marginTop: 5, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', wordBreak: 'break-all' }}>
              Latest fingerprint {data.head || '—'} · checked {whenWords(data.checkedAt)}
            </div>
          </div>
        </div>
      </Card>

      <div style={{ width: 300, marginBottom: 14 }}>
        <Input value={query} onChange={v => { setQuery(v); setPage(1); }} placeholder="Search who, what or which road" />
      </div>

      <Card pad={0}>
        {data.entries.length === 0 ? (
          <div style={{ padding: 22, fontSize: 13.5, color: t.textMuted }}>{query ? 'Nothing matches.' : 'Nothing has been changed yet.'}</div>
        ) : (
          <Table head={['When', 'Who', 'What', 'Detail', 'Fingerprint']}>
            {data.entries.map((e, i) => (
              <Row key={`${e.fingerprint}-${i}`}>
                <Cell style={{ whiteSpace: 'nowrap' }}>{whenWords(e.at)}</Cell>
                <Cell>{e.who}<div style={{ fontSize: 12, color: t.textMuted }}>{e.role}</div></Cell>
                <Cell><strong>{e.action}</strong></Cell>
                <Cell style={{ color: t.textMuted, maxWidth: 360 }}>{e.detail ?? '—'}</Cell>
                <Cell mono>{e.fingerprint.slice(0, 10)}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {data.total > PAGE ? <Pagination pageIndex={page} pageSize={PAGE} totalCount={data.total} onPage={setPage} noun="entry" /> : null}
    </>
  );
}
