/**
 * The second key.
 *
 * When an institution has asked that taking somebody off the desk, or exporting its incidents, needs a
 * second supervisor's yes, the service answers the first attempt with a sentence that says so. This
 * dialog is what a supervisor sees then: say why, ask, and wait. It looks every few seconds for the
 * answer and, the moment the other supervisor has said yes, hands the approval back so the caller can
 * try again with it. A refusal or a run-out key is shown as it is.
 */
import { useEffect, useRef, useState } from 'react';
import { commandApi, errorWords, type ApprovalRow } from './api';
import { T } from './theme';
import { Actions, Btn, ErrorLine, Field, Modal, Pill, Textarea, fmtDateTime } from './ui';

export const needsSecondKey = (caught: unknown) => caught instanceof Error && caught.message.includes('A second supervisor must approve');

export function SecondKeyDialog({ kind, subjectId, subjectLabel, institutionId, title, onKey, onClose }: {
  kind: 'people.remove' | 'analytics.export'; subjectId?: string | null; subjectLabel?: string | null; institutionId?: string | null; title: string;
  onKey: (approvalId: string) => void; onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [asked, setAsked] = useState<ApprovalRow | null>(null);
  const [row, setRow] = useState<ApprovalRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fired = useRef(false);

  const ask = () => {
    setBusy(true); setError(null);
    commandApi.guardAsk({ institutionId: institutionId ?? null, kind, subjectId: subjectId ?? null, subjectLabel: subjectLabel ?? null, reason: reason.trim() })
      .then(r => { setAsked(r); setRow(r); }).catch(caught => setError(errorWords(caught, 'Could not ask.'))).finally(() => setBusy(false));
  };

  useEffect(() => {
    if (!asked) return undefined;
    const look = () => {
      commandApi.guardApprovals(institutionId ?? null).then(v => {
        const mine = [...v.mine, ...v.recent].find(a => a.id === asked.id);
        if (mine) {
          setRow(mine);
          if (mine.status === 1 && !fired.current) { fired.current = true; onKey(mine.id); }
        }
      }).catch(() => undefined);
    };
    look();
    const timer = setInterval(look, 5000);
    return () => clearInterval(timer);
  }, [asked, institutionId, onKey]);

  return (
    <Modal title={title} onClose={onClose}>
      {!asked ? (
        <>
          <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.55, marginBottom: 10 }}>
            This institution asks for a second supervisor's yes before this is done. Say why, and another supervisor will be asked to confirm. The approval is for this one thing, once, and runs out.
          </div>
          <Field label="Why"><Textarea value={reason} onChange={setReason} rows={3} /></Field>
          {error ? <ErrorLine>{error}</ErrorLine> : null}
          <Actions><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={busy || reason.trim().length < 3} onClick={ask}>Ask a second supervisor</Btn></Actions>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Pill tone={row?.status === 1 ? 'good' : row?.status === 2 || row?.status === 4 ? 'bad' : 'warn'} dot>{row?.statusWords ?? 'Waiting'}</Pill>
            <span style={{ fontSize: 12, color: T.muted }}>Asked {fmtDateTime(asked.requestedAt)} · runs out {fmtDateTime(asked.expiresAt)}</span>
          </div>
          <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.55 }}>
            {row?.status === 2 ? `Refused${row.decidedBy ? ` by ${row.decidedBy}` : ''}${row.decisionNote ? `: ${row.decisionNote}` : '.'}`
              : row?.status === 4 ? 'It ran out before anyone answered. Ask again.'
              : row?.status === 1 ? 'Approved. Going ahead…'
              : 'Waiting for another supervisor. You can leave this open; it checks every few seconds.'}
          </div>
          <Actions><Btn onClick={onClose}>{row?.status === 1 ? 'Close' : 'Stop waiting'}</Btn></Actions>
        </>
      )}
    </Modal>
  );
}
