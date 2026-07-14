import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookCheck, Clock, XCircle, RotateCcw, Send } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PageHeader, Spinner, StatusBadge } from '../components/ui';
import { Paginated, Transaction, BookRequest } from '../lib/types';

function Stat({ icon: Icon, label, value, color }: { icon: typeof Clock; label: string; value: number; color: string }) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`h-11 w-11 rounded-lg grid place-items-center ${color}`}><Icon className="h-5 w-5" /></div>
      <div>
        <div className="text-2xl font-semibold">{value}</div>
        <div className="text-sm text-gray-500">{label}</div>
      </div>
    </div>
  );
}

function StaffDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get('/transactions/dashboard')).data as Record<string, number>,
  });
  if (isLoading || !data) return <Spinner />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat icon={Clock} label="Pending approvals" value={data.pendingApprovals} color="bg-amber-100 text-amber-700" />
      <Stat icon={BookCheck} label="Currently issued" value={data.issued} color="bg-blue-100 text-blue-700" />
      <Stat icon={AlertTriangle} label="Overdue" value={data.overdue} color="bg-red-100 text-red-700" />
      <Stat icon={Send} label="Issued today" value={data.issuedToday} color="bg-green-100 text-green-700" />
      <Stat icon={RotateCcw} label="Returned today" value={data.returnedToday} color="bg-teal-100 text-teal-700" />
      <Stat icon={XCircle} label="Rejected today" value={data.rejectedToday} color="bg-gray-100 text-gray-700" />
    </div>
  );
}

function MemberDashboard() {
  const loans = useQuery({ queryKey: ['my-loans-summary'], queryFn: async () => (await api.get('/transactions', { params: { pageSize: 5 } })).data as Paginated<Transaction> });
  const reqs = useQuery({ queryKey: ['my-req-summary'], queryFn: async () => (await api.get('/requests', { params: { pageSize: 5 } })).data as Paginated<BookRequest> });
  const active = loans.data?.data.filter((t) => t.status === 'ISSUED') ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="card p-5">
        <div className="flex justify-between items-center mb-3"><h3 className="font-semibold">Active loans</h3><Link to="/my-loans" className="text-sm text-brand-600">View all</Link></div>
        {active.length === 0 ? <p className="text-sm text-gray-400">No active loans.</p> : active.map((t) => (
          <div key={t.id} className="flex justify-between py-2 border-b last:border-0 text-sm">
            <span>{t.book?.title}</span><span className="text-gray-500">Due {t.dueDate?.slice(0, 10)}</span>
          </div>
        ))}
      </div>
      <div className="card p-5">
        <div className="flex justify-between items-center mb-3"><h3 className="font-semibold">Recent requests</h3><Link to="/requests" className="text-sm text-brand-600">View all</Link></div>
        {(reqs.data?.data.length ?? 0) === 0 ? <p className="text-sm text-gray-400">No requests yet.</p> : reqs.data?.data.map((r) => (
          <div key={r.id} className="flex justify-between py-2 border-b last:border-0 text-sm">
            <span>{r.title}</span><StatusBadge status={r.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, isStaff } = useAuth();
  return (
    <>
      <PageHeader title={`Welcome, ${user?.fullName.split(' ')[0]}`} subtitle={isStaff ? 'Library operations overview' : 'Your library at a glance'} />
      {isStaff ? <StaffDashboard /> : <MemberDashboard />}
    </>
  );
}
