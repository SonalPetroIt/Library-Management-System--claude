import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Upload, Search } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Paginated, Book } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, Pagination, EmptyState } from '../components/ui';
import AddBookModal from '../components/AddBookModal';
import BulkUploadModal from '../components/BulkUploadModal';

export default function Catalogue() {
  const { isStaff } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);

  const ref = useQuery({ queryKey: ['reference'], queryFn: async () => (await api.get('/config/reference')).data });
  const { data, isLoading } = useQuery({
    queryKey: ['books', q, category, availableOnly, page],
    queryFn: async () => (await api.get('/books', { params: { q, category: category || undefined, availableOnly: availableOnly || undefined, page } })).data as Paginated<Book>,
  });

  return (
    <>
      <PageHeader title="Catalogue" subtitle="Search and browse the library collection"
        actions={isStaff && (
          <>
            <button className="btn-secondary" onClick={() => setShowBulk(true)}><Upload className="h-4 w-4" /> Bulk upload</button>
            <button className="btn-primary" onClick={() => setShowAdd(true)}><Plus className="h-4 w-4" /> Add book</button>
          </>
        )}
      />

      <div className="card p-4 mb-4 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[220px]">
          <label className="label">Search</label>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
            <input className="input pl-9" placeholder="Title, author, ISBN…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
        </div>
        <div>
          <label className="label">Category</label>
          <select className="input" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {ref.data?.categories?.map((c: string) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm pb-2">
          <input type="checkbox" checked={availableOnly} onChange={(e) => { setAvailableOnly(e.target.checked); setPage(1); }} /> Available only
        </label>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <div className="p-8 grid place-items-center"><Spinner /></div>
          : data?.data.length === 0 ? <EmptyState message="No books match your search." />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Author(s)</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Available</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.data.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                    <td className="px-4 py-3"><Link to={`/catalogue/${b.id}`} className="text-brand-600 hover:underline font-medium">{b.title}</Link>
                      <div className="text-xs text-gray-400">{b.shelfLocation}</div></td>
                    <td className="px-4 py-3 text-gray-600">{b.authors}</td>
                    <td className="px-4 py-3">{b.category}</td>
                    <td className="px-4 py-3">{b.availableCopies}/{b.numberOfCopies}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPage={setPage} />}

      {showAdd && <AddBookModal reference={ref.data} onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); qc.invalidateQueries({ queryKey: ['books'] }); }} />}
      {showBulk && <BulkUploadModal onClose={() => setShowBulk(false)} onDone={() => qc.invalidateQueries({ queryKey: ['books'] })} />}
    </>
  );
}
