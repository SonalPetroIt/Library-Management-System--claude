import { useState } from 'react';
import { api, apiError } from '../lib/api';
import { Modal, Field, Alert, Spinner } from './ui';

export default function NewRequestModal({ categories, onClose, onDone }: { categories: string[]; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({ title: '', authors: '', isbn: '', publisherEdition: '', category: categories[0] ?? 'Fiction', reason: '', priority: 'MEDIUM' });
  const [dup, setDup] = useState<{ type: string; message: string; requestId?: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (force = false) => {
    setError(''); setBusy(true);
    try {
      const res = await api.post('/requests', { ...form, isbn: form.isbn || undefined, publisherEdition: form.publisherEdition || undefined, force });
      if (res.data.duplicate) {
        setDup({ type: res.data.duplicate, message: res.data.message, requestId: res.data.request?.id });
      } else { onDone(); }
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const upvote = async () => {
    if (!dup?.requestId) return;
    try { await api.post(`/requests/${dup.requestId}/vote`); onDone(); } catch (e) { setError(apiError(e)); }
  };

  return (
    <Modal title="Request a new title" onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {dup ? (
        <div className="space-y-3">
          <Alert type="info">{dup.message}</Alert>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setDup(null)}>Edit request</button>
            {dup.type === 'REQUEST' && <button className="btn-primary" onClick={upvote}>Upvote existing</button>}
            <button className="btn-secondary" onClick={() => submit(true)}>Submit anyway</button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Title" required><input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Author(s)" required><input className="input" value={form.authors} onChange={(e) => set('authors', e.target.value)} /></Field>
            <Field label="ISBN (if known)"><input className="input" value={form.isbn} onChange={(e) => set('isbn', e.target.value)} /></Field>
            <Field label="Publisher / Edition"><input className="input" value={form.publisherEdition} onChange={(e) => set('publisherEdition', e.target.value)} /></Field>
            <Field label="Category" required><select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Priority"><select className="input" value={form.priority} onChange={(e) => set('priority', e.target.value)}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></Field>
          </div>
          <Field label="Reason / justification" required><textarea className="input" rows={3} value={form.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Coursework, research, interest…" /></Field>
          <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => submit(false)}>{busy ? <Spinner /> : 'Submit request'}</button></div>
        </>
      )}
    </Modal>
  );
}
