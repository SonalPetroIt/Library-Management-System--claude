import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader, Spinner } from '../components/ui';

const REPORTS: { key: string; label: string; path: string }[] = [
  { key: 'issue-return-reject', label: 'Issue / Return / Rejection', path: '/reports/issue-return-reject' },
  { key: 'overdue', label: 'Overdue books', path: '/reports/overdue' },
  { key: 'fine-collection', label: 'Fine collection', path: '/reports/fine-collection' },
  { key: 'most-issued', label: 'Most-issued books', path: '/reports/most-issued' },
  { key: 'member-activity', label: 'Member activity', path: '/reports/member-activity' },
  { key: 'new-acquisitions', label: 'New acquisitions', path: '/reports/new-acquisitions' },
  { key: 'book-requests', label: 'Book requests', path: '/reports/book-requests' },
  { key: 'top-requested', label: 'Top requested titles', path: '/reports/top-requested' },
  { key: 'archive', label: 'Archive report', path: '/reports/archive' },
  { key: 'inventory', label: 'Inventory / stock', path: '/reports/inventory' },
];

export default function Reports() {
  const [active, setActive] = useState(REPORTS[0]);
  const { data, isLoading } = useQuery({ queryKey: ['report', active.key], queryFn: async () => (await api.get(active.path)).data });

  const exportCsv = async () => {
    const res = await api.get(active.path, { params: { format: 'csv' }, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a'); a.href = url; a.download = `${active.key}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="Reports" subtitle="Operational and management reports (BRD §13)"
        actions={<button className="btn-secondary" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</button>} />
      <div className="flex gap-6">
        <div className="w-56 shrink-0 space-y-1">
          {REPORTS.map((r) => (
            <button key={r.key} onClick={() => setActive(r)}
              className={`block w-full text-left px-3 py-2 rounded text-sm ${active.key === r.key ? 'bg-brand-600 text-white' : 'hover:bg-gray-100 text-gray-700'}`}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex-1 card p-5 overflow-auto">
          <h3 className="font-semibold mb-3">{active.label}</h3>
          {isLoading ? <Spinner /> : <pre className="text-xs bg-gray-50 rounded p-4 overflow-auto max-h-[65vh]">{JSON.stringify(data, null, 2)}</pre>}
        </div>
      </div>
    </>
  );
}
