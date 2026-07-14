import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Book } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, Alert, Modal, Field } from '../components/ui';

export default function BookDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, isStaff } = useAuth();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const { data: book, isLoading } = useQuery({
    queryKey: ['book', id],
    queryFn: async () => (await api.get(`/books/${id}`)).data as Book,
  });

  if (isLoading || !book) return <Spinner />;

  const act = async (fn: () => Promise<unknown>, success: string) => {
    setMsg(null);
    try { await fn(); setMsg({ type: 'success', text: success }); qc.invalidateQueries({ queryKey: ['book', id] }); }
    catch (e) { setMsg({ type: 'error', text: apiError(e) }); }
  };

  const reserve = () => act(() => api.post('/reservations', { bookId: book.id }), 'Reservation placed. You will be notified when a copy is available.');
  const requestIssue = () => act(() => api.post('/transactions/request', { bookId: book.id }), 'Borrow request submitted for librarian approval.');
  const approve = () => act(() => api.post(`/books/${book.id}/approve`), 'Book approved and activated.');

  const info: [string, string | number | undefined][] = [
    ['ISBN', book.isbn], ['Publisher', book.publisher], ['Year', book.publicationYear], ['Edition', book.edition],
    ['Category', book.category], ['Language', book.language], ['Shelf', book.shelfLocation],
    ['Acquired', book.acquisitionDate?.slice(0, 10)], ['Price', book.price ? `₹${book.price}` : '—'],
    ['Copies', `${book.availableCopies} available / ${book.numberOfCopies} total`],
  ];

  return (
    <>
      <PageHeader title={book.title} subtitle={`${book.authors} · ${book.code}`}
        actions={<button className="btn-secondary" onClick={() => navigate(-1)}>Back</button>} />
      {msg && <div className="mb-4"><Alert type={msg.type}>{msg.text}</Alert></div>}

      <div className="card p-6 mb-4">
        <div className="flex items-center gap-3 mb-4">
          <StatusBadge status={book.status} />
          <span className="text-sm text-gray-500">{book.availableCopies > 0 ? 'Available to borrow' : 'No copies available'}</span>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {info.map(([k, v]) => <div key={k}><dt className="text-xs text-gray-400">{k}</dt><dd className="text-sm font-medium">{v ?? '—'}</dd></div>)}
        </dl>
        {book.description && <p className="mt-4 text-sm text-gray-600">{book.description}</p>}
      </div>

      <div className="flex gap-2 flex-wrap">
        {user?.role === 'MEMBER' && book.status === 'ACTIVE' && (
          book.availableCopies > 0
            ? <button className="btn-primary" onClick={requestIssue}>Request to borrow</button>
            : <button className="btn-secondary" onClick={reserve}>Reserve</button>
        )}
        {isStaff && book.status === 'PENDING_APPROVAL' && user?.role === 'ADMIN' && (
          <button className="btn-success" onClick={approve}>Approve book</button>
        )}
        {isStaff && book.status === 'ACTIVE' && (
          <button className="btn-danger" onClick={() => setArchiveOpen(true)}>Archive</button>
        )}
      </div>

      {archiveOpen && <ArchiveModal book={book} onClose={() => setArchiveOpen(false)} onDone={() => { setArchiveOpen(false); setMsg({ type: 'success', text: 'Book archived.' }); qc.invalidateQueries({ queryKey: ['book', id] }); }} />}
    </>
  );
}

function ArchiveModal({ book, onClose, onDone }: { book: Book; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('Outdated');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    setError('');
    try { await api.post(`/archive/books/${book.id}/archive`, { reason, notes: notes || undefined }); onDone(); }
    catch (e) { setError(apiError(e)); }
  };
  return (
    <Modal title={`Archive ${book.code}`} onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <Field label="Reason" required>
        <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
          {['Outdated', 'Damaged', 'Low Usage', 'Other'].map((r) => <option key={r}>{r}</option>)}
        </select>
      </Field>
      <Field label={`Notes ${reason === 'Other' ? '(required)' : '(optional)'}`}>
        <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-danger" onClick={submit}>Archive</button></div>
    </Modal>
  );
}
