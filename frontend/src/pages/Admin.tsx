import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { PageHeader, Spinner, StatusBadge, Alert } from '../components/ui';

type Tab = 'config' | 'membership' | 'users' | 'audit' | 'jobs';

export default function Admin() {
  const [tab, setTab] = useState<Tab>('config');
  const tabs: [Tab, string][] = [['config', 'System config'], ['membership', 'Membership types'], ['users', 'Staff users'], ['audit', 'Audit log'], ['jobs', 'Jobs']];
  return (
    <>
      <PageHeader title="Administration" subtitle="Configure business rules, staff, and operations" />
      <div className="flex gap-1 mb-4 border-b">
        {tabs.map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500'}`}>{l}</button>
        ))}
      </div>
      {tab === 'config' && <ConfigTab />}
      {tab === 'membership' && <MembershipTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'audit' && <AuditTab />}
      {tab === 'jobs' && <JobsTab />}
    </>
  );
}

function ConfigTab() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['config'], queryFn: async () => (await api.get('/config')).data as { key: string; value: string; valueType: string; description: string }[] });
  const save = async (key: string, value: string) => { try { await api.patch(`/config/${key}`, { value }); setMsg(`${key} updated`); qc.invalidateQueries({ queryKey: ['config'] }); } catch (e) { setMsg(apiError(e)); } };
  if (isLoading) return <Spinner />;
  return (
    <div className="card p-5">
      {msg && <div className="mb-3"><Alert type="info">{msg}</Alert></div>}
      <div className="space-y-3">
        {data?.map((c) => <ConfigRow key={c.key} c={c} onSave={save} />)}
      </div>
    </div>
  );
}

function ConfigRow({ c, onSave }: { c: { key: string; value: string; valueType: string; description: string }; onSave: (k: string, v: string) => void }) {
  const [value, setValue] = useState(c.value);
  return (
    <div className="flex items-center gap-3 border-b pb-3">
      <div className="flex-1">
        <div className="font-medium text-sm">{c.key}</div>
        <div className="text-xs text-gray-400">{c.description}</div>
      </div>
      {c.valueType === 'boolean'
        ? <select className="input w-28" value={value} onChange={(e) => setValue(e.target.value)}><option value="true">true</option><option value="false">false</option></select>
        : <input className="input w-40" value={value} onChange={(e) => setValue(e.target.value)} />}
      <button className="btn-secondary" disabled={value === c.value} onClick={() => onSave(c.key, value)}>Save</button>
    </div>
  );
}

function MembershipTab() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['reference'], queryFn: async () => (await api.get('/config/reference')).data });
  const save = async (name: string, body: Record<string, number>) => { try { await api.patch(`/config/membership-types/${name}`, body); setMsg(`${name} updated`); qc.invalidateQueries({ queryKey: ['reference'] }); } catch (e) { setMsg(apiError(e)); } };
  if (isLoading) return <Spinner />;
  return (
    <div className="card p-5">
      {msg && <div className="mb-3"><Alert type="info">{msg}</Alert></div>}
      <table className="w-full text-sm">
        <thead className="text-gray-500 text-left"><tr><th className="py-2">Type</th><th>Borrow limit</th><th>Loan days</th><th>Max renewals</th><th>Fine threshold</th><th></th></tr></thead>
        <tbody>{data?.membershipTypes?.map((m: { name: string; borrowLimit: number; loanPeriodDays: number; maxRenewals: number; fineThreshold: number }) => <MtRow key={m.name} m={m} onSave={save} />)}</tbody>
      </table>
    </div>
  );
}

function MtRow({ m, onSave }: { m: { name: string; borrowLimit: number; loanPeriodDays: number; maxRenewals: number; fineThreshold: number }; onSave: (n: string, b: Record<string, number>) => void }) {
  const [v, setV] = useState({ borrowLimit: m.borrowLimit, loanPeriodDays: m.loanPeriodDays, maxRenewals: m.maxRenewals, fineThreshold: m.fineThreshold });
  const num = (k: keyof typeof v) => <input className="input w-20" type="number" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />;
  return (
    <tr className="border-t"><td className="py-2 font-medium">{m.name}</td><td>{num('borrowLimit')}</td><td>{num('loanPeriodDays')}</td><td>{num('maxRenewals')}</td><td>{num('fineThreshold')}</td>
      <td><button className="btn-secondary" onClick={() => onSave(m.name, v)}>Save</button></td></tr>
  );
}

function UsersTab() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ email: '', fullName: '', password: '', role: 'LIBRARIAN' });
  const { data, isLoading } = useQuery({ queryKey: ['users'], queryFn: async () => (await api.get('/users')).data });
  const create = async () => { try { await api.post('/users', form); setForm({ email: '', fullName: '', password: '', role: 'LIBRARIAN' }); qc.invalidateQueries({ queryKey: ['users'] }); } catch (e) { setMsg(apiError(e)); } };
  const toggle = async (id: number, isActive: boolean) => { try { await api.post(`/users/${id}/active`, { isActive: !isActive }); qc.invalidateQueries({ queryKey: ['users'] }); } catch (e) { setMsg(apiError(e)); } };
  if (isLoading) return <Spinner />;
  return (
    <div className="space-y-4">
      {msg && <Alert>{msg}</Alert>}
      <div className="card p-4 flex flex-wrap gap-2 items-end">
        <div><label className="label">Full name</label><input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
        <div><label className="label">Email</label><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="label">Password</label><input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <div><label className="label">Role</label><select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="LIBRARIAN">Librarian</option><option value="ADMIN">Admin</option></select></div>
        <button className="btn-primary" onClick={create}>Add staff</button>
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Active</th><th></th></tr></thead>
          <tbody className="divide-y">
            {data?.data?.map((u: { id: number; fullName: string; email: string; role: string; isActive: boolean }) => (
              <tr key={u.id}><td className="px-4 py-3">{u.fullName}</td><td className="px-4 py-3">{u.email}</td><td className="px-4 py-3"><StatusBadge status={u.role} /></td><td className="px-4 py-3">{u.isActive ? 'Yes' : 'No'}</td>
                <td className="px-4 py-3 text-right">{u.role !== 'MEMBER' && <button className="btn-secondary py-1" onClick={() => toggle(u.id, u.isActive)}>{u.isActive ? 'Deactivate' : 'Activate'}</button>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditTab() {
  const { data, isLoading } = useQuery({ queryKey: ['audit'], queryFn: async () => (await api.get('/audit', { params: { pageSize: 50 } })).data });
  if (isLoading) return <Spinner />;
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-left"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th></tr></thead>
        <tbody className="divide-y">
          {data?.data?.map((a: { id: number; createdAt: string; actorLabel: string; action: string; entityType: string; entityId: string }) => (
            <tr key={a.id}><td className="px-4 py-3 text-xs">{new Date(a.createdAt).toLocaleString()}</td><td className="px-4 py-3 text-xs">{a.actorLabel}</td>
              <td className="px-4 py-3"><StatusBadge status={a.action} /></td><td className="px-4 py-3 font-mono text-xs">{a.entityType}:{a.entityId}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function JobsTab() {
  const [result, setResult] = useState('');
  const run = async (job: string) => { setResult('Running…'); try { const res = await api.post(`/admin/jobs/${job}/run`); setResult(JSON.stringify(res.data, null, 2)); } catch (e) { setResult(apiError(e)); } };
  return (
    <div className="card p-5">
      <p className="text-sm text-gray-500 mb-4">Manually trigger scheduled jobs (they also run automatically — archive daily 02:00, overdue daily 06:00).</p>
      <div className="flex gap-2 mb-4">
        <button className="btn-primary" onClick={() => run('archive')}>Run archive job</button>
        <button className="btn-primary" onClick={() => run('overdue')}>Run overdue job</button>
      </div>
      {result && <pre className="text-xs bg-gray-50 rounded p-4 overflow-auto">{result}</pre>}
    </div>
  );
}
