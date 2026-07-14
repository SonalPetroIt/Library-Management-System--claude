import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { Paginated, Reservation } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, EmptyState, Alert } from '../components/ui';

export default function Reservations() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['reservations'], queryFn: async () => (await api.get('/reservations', { params: { pageSize: 100 } })).data as Paginated<Reservation> });

  const cancel = async (id: number) => {
    try { await api.post(`/reservations/${id}/cancel`); qc.invalidateQueries({ queryKey: ['reservations'] }); }
    catch (e) { setMsg(apiError(e)); }
  };

  if (isLoading) return <Spinner />;
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Reservations" subtitle="Holds placed on unavailable books (FIFO queue)" />
      {msg && <div className="mb-4"><Alert>{msg}</Alert></div>}
      <div className="card overflow-hidden">
        {rows.length === 0 ? <EmptyState message="No reservations." /> : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left"><tr>
              <th className="px-4 py-3 font-medium">Code</th><th className="px-4 py-3 font-medium">Book</th>
              <th className="px-4 py-3 font-medium">Member</th><th className="px-4 py-3 font-medium">Queue #</th>
              <th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Hold until</th><th className="px-4 py-3"></th>
            </tr></thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3">{r.book?.title}</td>
                  <td className="px-4 py-3">{r.member?.fullName}</td>
                  <td className="px-4 py-3">{r.queuePosition}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3">{r.expiresAt?.slice(0, 10) ?? '—'}</td>
                  <td className="px-4 py-3 text-right">{(r.status === 'ACTIVE' || r.status === 'AVAILABLE') && <button className="btn-secondary py-1" onClick={() => cancel(r.id)}>Cancel</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
