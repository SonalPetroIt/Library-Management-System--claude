import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { api, apiError } from '../lib/api';
import { Eligibility } from '../lib/types';
import { Modal, Alert, Spinner, Field } from './ui';

const REJECT_REASONS = [
  'Eligibility check failed', 'Incorrect book / member identification', 'Book reserved by another member',
  'Book visibly damaged at counter — needs inspection', 'Member unable to produce a valid library ID',
  'Suspicious activity', 'Other',
];

/** Issue eligibility summary + Approve/Reject (BRD §8.5–§8.7). */
export default function EligibilityModal({ transactionId, onClose, onDone }: { transactionId: number; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['eligibility', transactionId],
    queryFn: async () => (await api.get(`/transactions/${transactionId}/eligibility`)).data as Eligibility,
  });

  const approve = async () => {
    setError(''); setBusy(true);
    try { await api.post(`/transactions/${transactionId}/approve`, {}); onDone(); }
    catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };
  const reject = async () => {
    setError(''); setBusy(true);
    try { await api.post(`/transactions/${transactionId}/reject`, { reason, comments: comments || undefined }); onDone(); }
    catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title="Issue eligibility review" onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {isLoading || !data ? <Spinner /> : (
        <>
          <ul className="space-y-2 mb-4">
            {data.checks.map((c) => (
              <li key={c.key} className="flex items-start gap-2 text-sm">
                {c.passed ? <Check className="h-4 w-4 text-green-600 mt-0.5" /> : <X className="h-4 w-4 text-red-600 mt-0.5" />}
                <span><span className="font-medium">{c.label}</span>{c.message && <span className="text-red-600"> — {c.message}</span>}</span>
              </li>
            ))}
          </ul>
          {data.allPassed && data.computedDueDate && (
            <Alert type="info">All checks passed. Due date on approval: <strong>{data.computedDueDate.slice(0, 10)}</strong></Alert>
          )}

          {!rejecting ? (
            <div className="flex justify-end gap-2 mt-4">
              <button className="btn-danger" disabled={busy} onClick={() => setRejecting(true)}>Reject</button>
              <button className="btn-success" disabled={busy || !data.allPassed} onClick={approve} title={!data.allPassed ? 'Approve is disabled until all checks pass' : ''}>
                {busy ? <Spinner /> : 'Approve & issue'}
              </button>
            </div>
          ) : (
            <div className="mt-4 border-t pt-4">
              <Field label="Rejection reason" required>
                <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
              </Field>
              <Field label={`Comments ${reason === 'Other' ? '(required, min 10 chars)' : '(optional)'}`}>
                <textarea className="input" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2">
                <button className="btn-secondary" onClick={() => setRejecting(false)}>Back</button>
                <button className="btn-danger" disabled={busy} onClick={reject}>{busy ? <Spinner /> : 'Confirm reject'}</button>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
