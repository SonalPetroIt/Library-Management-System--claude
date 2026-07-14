import { ReactNode } from 'react';

export function Spinner() {
  return <div className="animate-spin h-5 w-5 border-2 border-brand-600 border-t-transparent rounded-full" />;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-800', ISSUED: 'bg-blue-100 text-blue-800',
  RETURNED: 'bg-gray-100 text-gray-700', REJECTED: 'bg-red-100 text-red-800',
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800', ARCHIVED: 'bg-slate-200 text-slate-700',
  SUSPENDED: 'bg-red-100 text-red-800', EXPIRED: 'bg-orange-100 text-orange-800',
  SUBMITTED: 'bg-blue-100 text-blue-800', UNDER_REVIEW: 'bg-amber-100 text-amber-800',
  ADMIN_REVIEW: 'bg-purple-100 text-purple-800', APPROVED: 'bg-green-100 text-green-800',
  PROCURED: 'bg-teal-100 text-teal-800', CANCELLED: 'bg-gray-100 text-gray-600',
  AVAILABLE: 'bg-green-100 text-green-800', FULFILLED: 'bg-gray-100 text-gray-600',
  PAID: 'bg-green-100 text-green-800', PENDING: 'bg-amber-100 text-amber-800',
  LOST: 'bg-red-100 text-red-800', DAMAGED: 'bg-orange-100 text-orange-800',
  HIGH: 'bg-red-100 text-red-800', MEDIUM: 'bg-amber-100 text-amber-800', LOW: 'bg-gray-100 text-gray-600',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_COLORS[status] ?? 'bg-gray-100 text-gray-700'}`}>{status.replace(/_/g, ' ')}</span>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, required }: { label: string; children: ReactNode; required?: boolean }) {
  return (
    <div className="mb-3">
      <label className="label">{label}{required && <span className="text-red-500"> *</span>}</label>
      {children}
    </div>
  );
}

export function Alert({ type = 'error', children }: { type?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const cls = type === 'error' ? 'bg-red-50 text-red-700 border-red-200'
    : type === 'success' ? 'bg-green-50 text-green-700 border-green-200'
    : 'bg-blue-50 text-blue-700 border-blue-200';
  return <div className={`rounded-md border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

export function Pagination({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 mt-4">
      <button className="btn-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
      <span className="text-sm text-gray-600">Page {page} of {totalPages}</span>
      <button className="btn-secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <div className="text-center py-12 text-gray-400 text-sm">{message}</div>;
}
