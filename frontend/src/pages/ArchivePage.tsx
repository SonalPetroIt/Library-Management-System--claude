import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Paginated, Book } from '../lib/types';
import { PageHeader, Spinner, EmptyState, Pagination, Modal, Field, Alert } from '../components/ui';

export default function ArchivePage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [restore, setRestore] = useState<Book | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['archive', page], queryFn: async () => (await api.get('/archive', { params: { page } })).data as Paginated<Book> });

  return (
    <>
      <PageHeader title="Archive" subtitle="Books moved out of the active catalogue (retained for reference)" />
      <div className="card overflow-hidden">
        {isLoading ? <div className="p-8 grid place-items-center"><Spinner /></div>
          : data?.data.length === 0 ? <EmptyState message="No archived books." />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left"><tr>
                <th className="px-4 py-3 font-medium">Code</th><th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Archived</th><th className="px-4 py-3 font-medium">Reason</th><th className="px-4 py-3"></th>
              </tr></thead>
              <tbody className="divide-y">
                {data?.data.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                    <td className="px-4 py-3">{b.title}<div className="text-xs text-gray-400">{b.authors}</div></td>
                    <td className="px-4 py-3">{b.archiveDate?.slice(0, 10)}</td>
                    <td className="px-4 py-3">{b.archiveReason}</td>
                    <td className="px-4 py-3 text-right">{user?.role === 'ADMIN' && <button className="btn-secondary py-1" onClick={() => setRestore(b)}>Restore</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPage={setPage} />}
      {restore && <RestoreModal book={restore} onClose={() => setRestore(null)} onDone={() => { setRestore(null); qc.invalidateQueries({ queryKey: ['archive'] }); }} />}
    </>
  );
}

function RestoreModal({ book, onClose, onDone }: { book: Book; onClose: () => void; onDone: () => void }) {
  const [justification, setJustification] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    setError('');
    try { await api.post(`/archive/books/${book.id}/restore`, { justification }); onDone(); }
    catch (e) { setError(apiError(e)); }
  };
  return (
    <Modal title={`Restore ${book.code}`} onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <Field label="Justification" required><textarea className="input" rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} /></Field>
      <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!justification} onClick={submit}>Restore to active</button></div>
    </Modal>
  );
}
