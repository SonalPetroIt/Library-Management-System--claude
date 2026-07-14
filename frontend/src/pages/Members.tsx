import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, apiError } from '../lib/api';
import { Paginated, Member } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, EmptyState, Pagination, Modal, Field, Alert } from '../components/ui';

export default function Members() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState('');

  const { data, isLoading } = useQuery({ queryKey: ['members', q, page], queryFn: async () => (await api.get('/members', { params: { q: q || undefined, page } })).data as Paginated<Member> });

  const toggle = async (m: Member) => {
    const status = m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try { await api.post(`/members/${m.id}/status`, { status, reason: status === 'SUSPENDED' ? 'Manual suspension' : undefined }); qc.invalidateQueries({ queryKey: ['members'] }); }
    catch (e) { setMsg(apiError(e)); }
  };

  return (
    <>
      <PageHeader title="Members" subtitle="Manage library members"
        actions={<button className="btn-primary" onClick={() => setShowAdd(true)}><Plus className="h-4 w-4" /> Add member</button>} />
      {msg && <div className="mb-4"><Alert>{msg}</Alert></div>}
      <div className="card p-3 mb-4"><input className="input max-w-sm" placeholder="Search name, code, email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>

      <div className="card overflow-hidden">
        {isLoading ? <div className="p-8 grid place-items-center"><Spinner /></div>
          : data?.data.length === 0 ? <EmptyState message="No members found." />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left"><tr>
                <th className="px-4 py-3 font-medium">Code</th><th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Valid till</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"></th>
              </tr></thead>
              <tbody className="divide-y">
                {data?.data.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{m.code}</td>
                    <td className="px-4 py-3 font-medium">{m.fullName}</td>
                    <td className="px-4 py-3 text-gray-600">{m.email}</td>
                    <td className="px-4 py-3">{m.membershipType?.name}</td>
                    <td className="px-4 py-3">{m.endDate?.slice(0, 10)}</td>
                    <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                    <td className="px-4 py-3 text-right"><button className="btn-secondary py-1" onClick={() => toggle(m)}>{m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPage={setPage} />}
      {showAdd && <AddMemberModal onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); qc.invalidateQueries({ queryKey: ['members'] }); }} />}
    </>
  );
}

function AddMemberModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({ fullName: '', email: '', phone: '', address: '', membershipType: 'PUBLIC' });
  const [tempPassword, setTempPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async () => {
    setError(''); setBusy(true);
    try {
      const res = await api.post('/members', form);
      if (res.data.temporaryPassword) setTempPassword(res.data.temporaryPassword);
      else onDone();
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Add member" onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {tempPassword ? (
        <div className="space-y-3">
          <Alert type="success">Member created. Temporary password (share securely):</Alert>
          <div className="font-mono text-lg bg-gray-100 rounded p-3 text-center">{tempPassword}</div>
          <div className="flex justify-end"><button className="btn-primary" onClick={onDone}>Done</button></div>
        </div>
      ) : (
        <>
          <Field label="Full name" required><input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} /></Field>
          <Field label="Email" required><input className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" required><input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Membership type" required><select className="input" value={form.membershipType} onChange={(e) => set('membershipType', e.target.value)}><option value="PUBLIC">Public</option><option value="STUDENT">Student</option><option value="FACULTY">Faculty</option><option value="PREMIUM">Premium</option></select></Field>
          </div>
          <Field label="Address" required><textarea className="input" rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? <Spinner /> : 'Create'}</button></div>
        </>
      )}
    </Modal>
  );
}
