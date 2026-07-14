import { useState } from 'react';
import { api, apiError, getAccessToken } from '../lib/api';
import { Modal, Alert, Spinner } from './ui';

interface BulkResult { total: number; succeededCount: number; failedCount: number; failed: { row: number; errors: string[] }[]; }

export default function BulkUploadModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const downloadTemplate = async () => {
    const res = await api.get('/books/bulk/template', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a'); a.href = url; a.download = 'book-bulk-template.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async () => {
    if (!file) return;
    setError(''); setLoading(true);
    try {
      const fd = new FormData(); fd.append('file', file);
      const res = await api.post('/books/bulk', fd, { headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${getAccessToken()}` } });
      setResult(res.data);
      onDone();
    } catch (e) { setError(apiError(e)); } finally { setLoading(false); }
  };

  return (
    <Modal title="Bulk upload books" onClose={onClose}>
      <p className="text-sm text-gray-500 mb-3">Upload a CSV using the template. Each row is validated; failures are reported with reasons (A2).</p>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <button className="btn-secondary mb-4" onClick={downloadTemplate}>Download CSV template</button>
      <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block mb-4 text-sm" />

      {result && (
        <div className="mb-3">
          <Alert type={result.failedCount === 0 ? 'success' : 'info'}>
            Imported {result.succeededCount}/{result.total}. {result.failedCount} failed.
          </Alert>
          {result.failed.length > 0 && (
            <div className="mt-2 max-h-40 overflow-y-auto text-xs border rounded p-2 bg-gray-50">
              {result.failed.map((f) => <div key={f.row} className="py-1 border-b last:border-0"><strong>Row {f.row}:</strong> {f.errors.join('; ')}</div>)}
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Close</button>
        <button className="btn-primary" disabled={!file || loading} onClick={upload}>{loading ? <Spinner /> : 'Upload'}</button>
      </div>
    </Modal>
  );
}
