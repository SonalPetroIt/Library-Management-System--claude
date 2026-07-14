import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ThumbsUp } from 'lucide-react';
import { api, apiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Paginated, BookRequest } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, EmptyState, Alert, Pagination } from '../components/ui';
import NewRequestModal from '../components/NewRequestModal';
import ReviewRequestModal from '../components/ReviewRequestModal';

export default function Requests() {
  const { isStaff, user } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [showNew, setShowNew] = useState(false);
  const [review, setReview] = useState<BookRequest | null>(null);
  const [msg, setMsg] = useState('');

  const ref = useQuery({ queryKey: ['reference'], queryFn: async () => (await api.get('/config/reference')).data });
  const { data, isLoading } = useQuery({
    queryKey: ['requests', status, page],
    queryFn: async () => (await api.get('/requests', { params: { status: status || undefined, page } })).data as Paginated<BookRequest>,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['requests'] });
  const upvote = async (id: number) => { try { await api.post(`/requests/${id}/vote`); invalidate(); } catch (e) { setMsg(apiError(e)); } };
  const cancel = async (id: number) => { try { await api.post(`/requests/${id}/cancel`); invalidate(); } catch (e) { setMsg(apiError(e)); } };

  const statuses = ['SUBMITTED', 'UNDER_REVIEW', 'ADMIN_REVIEW', 'APPROVED', 'REJECTED', 'PROCURED', 'CANCELLED'];

  return (
    <>
      <PageHeader title="Book requests" subtitle={isStaff ? 'Review member requests for new titles' : 'Request titles the library does not yet stock'}
        actions={user?.role === 'MEMBER' && <button className="btn-primary" onClick={() => setShowNew(true)}><Plus className="h-4 w-4" /> New request</button>} />
      {msg && <div className="mb-4"><Alert>{msg}</Alert></div>}

      <div className="card p-3 mb-4 flex gap-3 items-center">
        <label className="text-sm text-gray-500">Status</label>
        <select className="input max-w-xs" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option>{statuses.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <div className="p-8 grid place-items-center"><Spinner /></div>
          : data?.data.length === 0 ? <EmptyState message="No requests." />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left"><tr>
                <th className="px-4 py-3 font-medium">Code</th><th className="px-4 py-3 font-medium">Title</th>
                {isStaff && <th className="px-4 py-3 font-medium">Requester</th>}
                <th className="px-4 py-3 font-medium">Priority</th><th className="px-4 py-3 font-medium">Votes</th>
                <th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"></th>
              </tr></thead>
              <tbody className="divide-y">
                {data?.data.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                    <td className="px-4 py-3"><div className="font-medium">{r.title}</div><div className="text-xs text-gray-400">{r.authors}</div></td>
                    {isStaff && <td className="px-4 py-3">{r.member?.fullName}</td>}
                    <td className="px-4 py-3"><StatusBadge status={r.priority} /></td>
                    <td className="px-4 py-3">{r._count?.votes ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {isStaff && <button className="btn-secondary py-1" onClick={() => setReview(r)}>Review</button>}
                      {user?.role === 'MEMBER' && ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) && r.memberId !== user.memberId && (
                        <button className="btn-secondary py-1" onClick={() => upvote(r.id)}><ThumbsUp className="h-3 w-3" /></button>
                      )}
                      {user?.role === 'MEMBER' && r.memberId === user.memberId && !['PROCURED', 'CANCELLED', 'REJECTED'].includes(r.status) && (
                        <button className="btn-secondary py-1" onClick={() => cancel(r.id)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPage={setPage} />}

      {showNew && <NewRequestModal categories={ref.data?.categories ?? []} onClose={() => setShowNew(false)} onDone={() => { setShowNew(false); invalidate(); }} />}
      {review && <ReviewRequestModal request={review} categories={ref.data?.categories ?? []} onClose={() => setReview(null)} onDone={() => { setReview(null); invalidate(); }} />}
    </>
  );
}
