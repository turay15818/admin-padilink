/**
 * The board's word list, and a place to try an advert against the rules.
 *
 * Two strengths. A "flag" word lets a listing go live and puts it in the review queue; a "block" word
 * refuses the post and tells the poster which word to take out. Words are matched whole, ignoring case,
 * accents and punctuation, so "W.A.T.S.A.P" is the same word as "watsap" and "classic" does not trip "ass".
 *
 * Every change is on the audit trail with who made it. The tester at the top saves nothing: it shows
 * what the rules would do, so a word can be checked before it goes on the list and after.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import {
  Actions, Button, Card, Cell, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Row, Table, Textarea, Toasts, fmtDate, useToasts,
} from '../components/ui';
import { adminApi, type AdminIdentity, type BannedWordAction, type BannedWordRow, type RulesCheck } from '../api/admin';

const err = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);

export function ListingRules({ identity }: { identity: AdminIdentity }) {
  const { t } = useTheme();
  const { toasts, push } = useToasts();
  const [rows, setRows] = useState<BannedWordRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<BannedWordRow | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const canEdit = identity.canManageContent;

  const load = useCallback(() => {
    adminApi.listingWords()
      .then(result => { setRows(result); setError(null); })
      .catch((caught: unknown) => setError(err(caught, 'Could not load the word list.')));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorNote message={error} />;
  if (!rows) return <Loading />;

  const remove = (row: BannedWordRow) => {
    setBusy(true);
    adminApi.removeListingWord(row.id)
      .then(() => { push(`“${row.phrase}” is off the list.`); load(); })
      .catch((caught: unknown) => push(err(caught, 'Could not remove it.'), 'error'))
      .finally(() => setBusy(false));
  };

  const blocked = rows.filter(row => row.action === 'block').length;

  return (
    <>
      <PageHeader
        title="Listing word list"
        subtitle={`${rows.length} word${rows.length === 1 ? '' : 's'} on the list: ${blocked} refuse a post, ${rows.length - blocked} send it to the review queue.`}
        action={canEdit ? <Button tone="primary" onClick={() => setEditing('new')}>Add a word</Button> : undefined}
      />

      <Tester />

      <Card pad={0}>
        {rows.length === 0 ? (
          <EmptyState icon="content" title="The list is empty" message="Add a word or phrase and choose whether it refuses a post or sends it to be looked at." />
        ) : (
          <Table head={['Word or phrase', 'What it does', 'Why', 'Added', canEdit ? '' : null]}>
            {rows.map(row => (
              <Row key={row.id}>
                <Cell><strong>{row.phrase}</strong></Cell>
                <Cell>
                  {row.action === 'block'
                    ? <Pill tone="danger">Refuses the post</Pill>
                    : <Pill tone="warning">Sends to review</Pill>}
                </Cell>
                <Cell style={{ color: t.textMuted, maxWidth: 280 }}>{row.note || '—'}</Cell>
                <Cell style={{ color: t.textMuted, whiteSpace: 'nowrap' }}>
                  {fmtDate(row.added)}{row.addedBy ? ` · ${row.addedBy}` : ''}
                </Cell>
                {canEdit ? (
                  <Cell style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <Button size="sm" tone="subtle" disabled={busy} onClick={() => setEditing(row)}>Edit</Button>{' '}
                    <Button size="sm" tone="subtle" disabled={busy} onClick={() => remove(row)}>Remove</Button>
                  </Cell>
                ) : null}
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {editing ? (
        <WordDialog
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={message => { setEditing(null); push(message); load(); }}
        />
      ) : null}
      <Toasts toasts={toasts} />
    </>
  );
}

function Tester() {
  const { t } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [result, setResult] = useState<RulesCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    if (busy || (!title.trim() && !description.trim())) return;
    setBusy(true);
    setError(null);
    adminApi.checkListingText(title, description)
      .then(setResult)
      .catch((caught: unknown) => setError(err(caught, 'Could not check that.')))
      .finally(() => setBusy(false));
  };

  const verdict = !result ? null
    : result.wouldBlock ? { tone: 'danger' as const, text: 'This would be refused.' }
    : result.wouldQueue ? { tone: 'warning' as const, text: 'This would go live and wait in the review queue.' }
    : { tone: 'success' as const, text: 'This would go live without being queued.' };

  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: t.text, marginBottom: 4 }}>Try an advert</div>
      <div style={{ fontSize: 12.5, color: t.textMuted, lineHeight: 1.55, marginBottom: 12 }}>
        Paste a title and description to see what the rules would do. Nothing is posted or saved.
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <Input value={title} onChange={setTitle} placeholder="Title" />
        <Textarea value={description} onChange={setDescription} rows={3} placeholder="Description" />
      </div>
      <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button tone="primary" disabled={busy || (!title.trim() && !description.trim())} onClick={run}>{busy ? 'Checking…' : 'Check it'}</Button>
        {verdict ? <Pill tone={verdict.tone}>{verdict.text}</Pill> : null}
      </div>
      {error ? <div style={{ marginTop: 10 }}><ErrorNote message={error} /></div> : null}
      {result && (result.words.length > 0 || result.signs.length > 0) ? (
        <ul style={{ margin: '12px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {result.words.map(hit => (
            <li key={`w-${hit.code}`} style={{ fontSize: 13, color: t.text }}>
              <strong>“{hit.title}”</strong> is on the list. <span style={{ color: t.textMuted }}>{hit.why}</span>
            </li>
          ))}
          {result.signs.map(hit => (
            <li key={`s-${hit.code}`} style={{ fontSize: 13, color: t.text }}>
              <strong>{hit.title}.</strong> <span style={{ color: t.textMuted }}>{hit.why}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function WordDialog({ existing, onClose, onDone }: {
  existing: BannedWordRow | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useTheme();
  const [phrase, setPhrase] = useState(existing?.phrase ?? '');
  const [action, setAction] = useState<BannedWordAction>(existing?.action ?? 'flag');
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = phrase.trim().length >= 2;

  const save = () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const body = { phrase, action, note: note.trim() || null };
    const call = existing ? adminApi.changeListingWord(existing.id, body) : adminApi.addListingWord(body);
    call
      .then(result => onDone(existing ? 'Saved.' : `“${result.phrase}” is on the list.`))
      .catch((caught: unknown) => setError(err(caught, 'That did not save.')))
      .finally(() => setBusy(false));
  };

  const choice = (value: BannedWordAction, label: string, hint: string) => (
    <label
      style={{
        display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer', padding: '10px 12px', borderRadius: 10,
        border: `1px solid ${action === value ? t.brand : t.border}`, background: action === value ? t.surfaceMuted : 'transparent',
      }}
    >
      <input type="radio" name="action" checked={action === value} onChange={() => setAction(value)} style={{ marginTop: 2, accentColor: t.brand }} />
      <span>
        <span style={{ fontSize: 13, fontWeight: 700, color: t.text, display: 'block' }}>{label}</span>
        <span style={{ fontSize: 11.5, color: t.textSubtle, lineHeight: 1.5 }}>{hint}</span>
      </span>
    </label>
  );

  return (
    <Modal title={existing ? `Edit “${existing.phrase}”` : 'Add a word'} onClose={onClose} width={500}>
      <Field label="Word or phrase" hint="Case, accents and punctuation are ignored. A phrase must appear as whole words.">
        <Input value={phrase} onChange={setPhrase} placeholder="western union" autoFocus />
      </Field>
      <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        {choice('flag', 'Send to review', 'The listing goes live and a person looks at it. Use for words that are usually, not always, a bad sign.')}
        {choice('block', 'Refuse the post', 'The poster is told which word to take out. Use for words nobody should post.')}
      </div>
      <Field label="Why it is on the list" hint="Optional. For the next administrator.">
        <Textarea value={note} onChange={setNote} rows={2} placeholder="Advance-fee scams ask for payment this way." />
      </Field>
      {error ? <div style={{ marginBottom: 12 }}><ErrorNote message={error} /></div> : null}
      <Actions>
        <Button tone="subtle" onClick={onClose}>Cancel</Button>
        <Button tone="primary" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
      </Actions>
    </Modal>
  );
}
