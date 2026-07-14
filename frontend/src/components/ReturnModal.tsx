import { useState } from 'react';
import { api, apiError } from '../lib/api';
import { Transaction } from '../lib/types';
import { Modal, Alert, Field, Spinner } from './ui';

/** Return sub-flow §8.9 — condition, fine/charge collection. */
export default function ReturnModal({ txn, onClose, onDone }: { txn: Transaction; onClose: () => void; onDone: () => void }) {
  const [condition, setCondition] = useState<'GOOD' | 'DAMAGED' | 'LOST'>('GOOD');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'RECEIPT'>('CASH');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [waiveFine, setWaiveFine] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(''); setBusy(true);
    try {
      await api.post(`/transactions/${txn.id}/return`, { condition, paymentMode, receiptNumber: receiptNumber || undefined, waiveFine });
      onDone();
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Return · ${txn.book?.title}`} onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <p className="text-sm text-gray-500 mb-3">Due {txn.dueDate?.slice(0, 10)} · Member {txn.member?.fullName}</p>
      <Field label="Condition" required>
        <select className="input" value={condition} onChange={(e) => setCondition(e.target.value as never)}>
          <option value="GOOD">Good</option><option value="DAMAGED">Damaged (charge applies)</option><option value="LOST">Lost (price + penalty)</option>
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm mb-3">
        <input type="checkbox" checked={waiveFine} onChange={(e) => setWaiveFine(e.target.checked)} /> Waive fines/charges
      </label>
      {!waiveFine && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Payment mode"><select className="input" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as never)}><option value="CASH">Cash</option><option value="RECEIPT">Receipt</option></select></Field>
          <Field label="Receipt number"><input className="input" value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} /></Field>
        </div>
      )}
      <div className="flex justify-end gap-2 mt-2">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy} onClick={submit}>{busy ? <Spinner /> : 'Confirm return'}</button>
      </div>
    </Modal>
  );
}
