import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { Paginated, Transaction } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, EmptyState, Alert } from '../components/ui';

export default function MyLoans() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['my-loans'], queryFn: async () => (await api.get('/transactions', { params: { pageSize: 100 } })).data as Paginated<Transaction> });

  const renew = async (id: number) => {
    setMsg(null);
    try { await api.post(`/transactions/${id}/renew`); setMsg({ type: 'success', text: 'Renewed. Check the new due date.' }); qc.invalidateQueries({ queryKey: ['my-loans'] }); }
    catch (e) { setMsg({ type: 'error', text: apiError(e) }); }
  };

  if (isLoading) return <Spinner />;
  const rows = data?.data ?? [];

  return (
    <>
      <PageHeader title="My loans" subtitle="Your borrowing history and active loans" />
      {msg && <div className="mb-4"><Alert type={msg.type}>{msg.text}</Alert></div>}
      <div className="card overflow-hidden">
        {rows.length === 0 ? <EmptyState message="You have no loans yet." /> : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left"><tr>
              <th className="px-4 py-3 font-medium">Book</th><th className="px-4 py-3 font-medium">Issued</th>
              <th className="px-4 py-3 font-medium">Due</th><th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Fine</th><th className="px-4 py-3"></th>
            </tr></thead>
            <tbody className="divide-y">
              {rows.map((t) => {
                const overdue = t.status === 'ISSUED' && t.dueDate && new Date(t.dueDate) < new Date();
                const totalFine = t.fineAmount + t.damageCharge + t.lostCharge;
                return (
                  <tr key={t.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">{t.book?.title}{t.rejectionReason && <div className="text-xs text-red-500">Rejected: {t.rejectionReason}</div>}</td>
                    <td className="px-4 py-3">{t.issueDate?.slice(0, 10) ?? '—'}</td>
                    <td className={`px-4 py-3 ${overdue ? 'text-red-600 font-medium' : ''}`}>{t.dueDate?.slice(0, 10) ?? '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3">{totalFine > 0 ? `₹${totalFine} (${t.fineStatus})` : '—'}</td>
                    <td className="px-4 py-3 text-right">{t.status === 'ISSUED' && <button className="btn-secondary py-1" onClick={() => renew(t.id)}>Renew</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
