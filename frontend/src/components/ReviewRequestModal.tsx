import { useState } from 'react';
import { api, apiError } from '../lib/api';
import { BookRequest } from '../lib/types';
import { Modal, Field, Alert, Spinner, StatusBadge } from './ui';
import { useAuth } from '../lib/auth';

const REJECT_REASONS = [
  'Already available in the catalogue', 'Out of collection policy / scope', 'Out of print or not available from suppliers',
  'Exceeds available budget for the period', 'Insufficient demand', 'Duplicate request', 'Procurement failed', 'Other',
];

/** Librarian/Admin review of a book request (§9.6–§9.9). */
export default function ReviewRequestModal({ request, categories, onClose, onDone }: { request: BookRequest; categories: string[]; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const [mode, setMode] = useState<'view' | 'approve' | 'reject' | 'admin' | 'procure'>('view');
  const [cost, setCost] = useState('');
  const [comments, setComments] = useState('');
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (fn: () => Promise<unknown>) => {
    setError(''); setBusy(true);
    try { await fn(); onDone(); } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const startReview = () => call(() => api.post(`/requests/${request.id}/review`));
  const approve = () => call(() => api.post(`/requests/${request.id}/approve`, { estimatedCost: Number(cost), comments: comments || undefined }));
  const reject = () => call(() => api.post(`/requests/${request.id}/reject`, { reason, comments }));
  const adminDecision = (decision: string) => call(() => api.post(`/requests/${request.id}/admin-decision`, { decision, comments: comments || undefined, reason: comments || 'Admin decision' }));

  const isAdmin = user?.role === 'ADMIN';

  return (
    <Modal title={`Request ${request.code}`} onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <div className="space-y-1 text-sm mb-4">
        <div className="flex justify-between"><span className="text-gray-400">Title</span><span className="font-medium">{request.title}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Author(s)</span><span>{request.authors}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Category</span><span>{request.category}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Priority</span><StatusBadge status={request.priority} /></div>
        <div className="flex justify-between"><span className="text-gray-400">Upvotes</span><span>{request._count?.votes ?? 0}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Status</span><StatusBadge status={request.status} /></div>
        <div className="pt-2"><span className="text-gray-400">Reason:</span> {request.reason}</div>
        {request.reviewerComments && <div><span className="text-gray-400">Reviewer:</span> {request.reviewerComments}</div>}
      </div>

      {mode === 'view' && (
        <div className="flex flex-wrap justify-end gap-2">
          {request.status === 'SUBMITTED' && <button className="btn-secondary" onClick={startReview} disabled={busy}>Start review</button>}
          {(request.status === 'SUBMITTED' || request.status === 'UNDER_REVIEW') && <>
            <button className="btn-danger" onClick={() => setMode('reject')}>Reject</button>
            <button className="btn-success" onClick={() => setMode('approve')}>Approve</button>
          </>}
          {request.status === 'ADMIN_REVIEW' && isAdmin && <button className="btn-primary" onClick={() => setMode('admin')}>Admin decision</button>}
          {request.status === 'APPROVED' && <button className="btn-primary" onClick={() => setMode('procure')}>Mark procured → add to catalogue</button>}
        </div>
      )}

      {mode === 'approve' && (
        <div className="border-t pt-3">
          <Field label="Estimated cost (₹)" required><input className="input" type="number" value={cost} onChange={(e) => setCost(e.target.value)} /></Field>
          <p className="text-xs text-gray-400 mb-2">Above the configured threshold, this escalates to Admin for approval (BR-15).</p>
          <Field label="Comments"><textarea className="input" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={() => setMode('view')}>Back</button><button className="btn-success" disabled={busy || !cost} onClick={approve}>{busy ? <Spinner /> : 'Confirm approve'}</button></div>
        </div>
      )}

      {mode === 'reject' && (
        <div className="border-t pt-3">
          <Field label="Reason" required><select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Comments" required><textarea className="input" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={() => setMode('view')}>Back</button><button className="btn-danger" disabled={busy || !comments} onClick={reject}>{busy ? <Spinner /> : 'Confirm reject'}</button></div>
        </div>
      )}

      {mode === 'admin' && (
        <div className="border-t pt-3">
          <p className="text-sm mb-2">Estimated cost: <strong>₹{request.estimatedCost}</strong></p>
          <Field label="Comments"><textarea className="input" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => adminDecision('SEND_BACK')} disabled={busy}>Send back</button>
            <button className="btn-danger" onClick={() => adminDecision('REJECT')} disabled={busy}>Reject</button>
            <button className="btn-success" onClick={() => adminDecision('APPROVE')} disabled={busy}>Approve</button>
          </div>
        </div>
      )}

      {mode === 'procure' && <ProcureForm request={request} categories={categories} onBack={() => setMode('view')} onDone={onDone} />}
    </Modal>
  );
}

function ProcureForm({ request, categories, onBack, onDone }: { request: BookRequest; categories: string[]; onBack: () => void; onDone: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({
    isbn: request.isbn ?? '', title: request.title, authors: request.authors, publisher: '', publicationYear: String(new Date().getFullYear()),
    category: request.category, language: 'English', numberOfCopies: '1', shelfLocation: '', acquisitionDate: new Date().toISOString().slice(0, 10), price: String(request.estimatedCost ?? ''),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async () => {
    setError(''); setBusy(true);
    try {
      await api.post(`/requests/${request.id}/procure`, { ...form, publicationYear: Number(form.publicationYear), numberOfCopies: Number(form.numberOfCopies), price: form.price ? Number(form.price) : undefined });
      onDone();
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <div className="border-t pt-3">
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <p className="text-xs text-gray-400 mb-2">Complete cataloguing details (Add Book workflow §7).</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="ISBN" required><input className="input" value={form.isbn} onChange={(e) => set('isbn', e.target.value)} /></Field>
        <Field label="Publisher" required><input className="input" value={form.publisher} onChange={(e) => set('publisher', e.target.value)} /></Field>
        <Field label="Pub. year" required><input className="input" type="number" value={form.publicationYear} onChange={(e) => set('publicationYear', e.target.value)} /></Field>
        <Field label="Category" required><select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Copies" required><input className="input" type="number" value={form.numberOfCopies} onChange={(e) => set('numberOfCopies', e.target.value)} /></Field>
        <Field label="Shelf" required><input className="input" value={form.shelfLocation} onChange={(e) => set('shelfLocation', e.target.value)} /></Field>
      </div>
      <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onBack}>Back</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? <Spinner /> : 'Add to catalogue'}</button></div>
    </div>
  );
}
