import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '../lib/api';
import { Paginated, Transaction, Member, Book } from '../lib/types';
import { PageHeader, Spinner, StatusBadge, EmptyState, Alert } from '../components/ui';
import EligibilityModal from '../components/EligibilityModal';
import ReturnModal from '../components/ReturnModal';

type Tab = 'pending' | 'issue' | 'active' | 'return';

export default function Circulation() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('pending');
  const [reviewTxn, setReviewTxn] = useState<number | null>(null);
  const [returnTxn, setReturnTxn] = useState<Transaction | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['txns'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const tabs: [Tab, string][] = [['pending', 'Pending approvals'], ['issue', 'Issue at counter'], ['active', 'Active loans'], ['return', 'Return']];

  return (
    <>
      <PageHeader title="Circulation" subtitle="Issue, approve, reject, and return books" />
      <div className="flex gap-1 mb-4 border-b">
        {tabs.map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'pending' && <PendingList onReview={setReviewTxn} />}
      {tab === 'issue' && <IssueCounter onCreated={(id) => { setReviewTxn(id); setTab('pending'); }} />}
      {tab === 'active' && <ActiveLoans onReturn={setReturnTxn} />}
      {tab === 'return' && <ActiveLoans onReturn={setReturnTxn} overdueFirst />}

      {reviewTxn && <EligibilityModal transactionId={reviewTxn} onClose={() => setReviewTxn(null)} onDone={() => { setReviewTxn(null); invalidate(); }} />}
      {returnTxn && <ReturnModal txn={returnTxn} onClose={() => setReturnTxn(null)} onDone={() => { setReturnTxn(null); invalidate(); }} />}
    </>
  );
}

function TxnTable({ rows, action }: { rows: Transaction[]; action: (t: Transaction) => React.ReactNode }) {
  if (rows.length === 0) return <EmptyState message="Nothing here." />;
  return (
    <table className="w-full text-sm">
      <thead className="bg-gray-50 text-gray-500 text-left"><tr>
        <th className="px-4 py-3 font-medium">Txn</th><th className="px-4 py-3 font-medium">Book</th>
        <th className="px-4 py-3 font-medium">Member</th><th className="px-4 py-3 font-medium">Due</th>
        <th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3"></th>
      </tr></thead>
      <tbody className="divide-y">
        {rows.map((t) => (
          <tr key={t.id} className="hover:bg-gray-50">
            <td className="px-4 py-3 font-mono text-xs">{t.code}</td>
            <td className="px-4 py-3">{t.book?.title}</td>
            <td className="px-4 py-3">{t.member?.fullName}</td>
            <td className="px-4 py-3">{t.dueDate ? t.dueDate.slice(0, 10) : '—'}</td>
            <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
            <td className="px-4 py-3 text-right">{action(t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PendingList({ onReview }: { onReview: (id: number) => void }) {
  const { data, isLoading } = useQuery({ queryKey: ['txns', 'pending'], queryFn: async () => (await api.get('/transactions', { params: { status: 'PENDING_APPROVAL', pageSize: 100 } })).data as Paginated<Transaction> });
  if (isLoading) return <Spinner />;
  return <div className="card overflow-hidden"><TxnTable rows={data?.data ?? []} action={(t) => <button className="btn-primary py-1" onClick={() => onReview(t.id)}>Review</button>} /></div>;
}

function ActiveLoans({ onReturn, overdueFirst }: { onReturn: (t: Transaction) => void; overdueFirst?: boolean }) {
  const { data, isLoading } = useQuery({
    queryKey: ['txns', 'active', overdueFirst],
    queryFn: async () => (await api.get('/transactions', { params: { status: 'ISSUED', overdue: overdueFirst ? 'true' : undefined, pageSize: 100 } })).data as Paginated<Transaction>,
  });
  if (isLoading) return <Spinner />;
  return <div className="card overflow-hidden"><TxnTable rows={data?.data ?? []} action={(t) => <button className="btn-secondary py-1" onClick={() => onReturn(t)}>Return</button>} /></div>;
}

/** Counter issue: find member + book, create the request, then review eligibility. */
function IssueCounter({ onCreated }: { onCreated: (txnId: number) => void }) {
  const [memberQ, setMemberQ] = useState('');
  const [bookQ, setBookQ] = useState('');
  const [member, setMember] = useState<Member | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');

  const members = useQuery({ queryKey: ['member-search', memberQ], enabled: memberQ.length > 1, queryFn: async () => (await api.get('/members', { params: { q: memberQ, pageSize: 5 } })).data as Paginated<Member> });
  const books = useQuery({ queryKey: ['book-search', bookQ], enabled: bookQ.length > 1, queryFn: async () => (await api.get('/books', { params: { q: bookQ, pageSize: 5 } })).data as Paginated<Book> });

  const create = async () => {
    if (!member || !book) return;
    setError('');
    try {
      const res = await api.post('/transactions/request', { bookId: book.id, memberId: member.id });
      onCreated(res.data.id);
    } catch (e) { setError(apiError(e)); }
  };

  return (
    <div className="card p-5 max-w-2xl">
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <div className="grid sm:grid-cols-2 gap-6">
        <div>
          <label className="label">1. Find member</label>
          {member ? (
            <div className="flex items-center justify-between border rounded p-2 text-sm">
              <span>{member.fullName} <span className="text-gray-400">({member.code})</span></span>
              <button className="text-brand-600 text-xs" onClick={() => setMember(null)}>change</button>
            </div>
          ) : (
            <>
              <input className="input" placeholder="Name, code, email…" value={memberQ} onChange={(e) => setMemberQ(e.target.value)} />
              {members.data?.data.map((m) => <button key={m.id} className="block w-full text-left text-sm px-2 py-1.5 hover:bg-gray-50 rounded" onClick={() => setMember(m)}>{m.fullName} <span className="text-gray-400">{m.code} · {m.status}</span></button>)}
            </>
          )}
        </div>
        <div>
          <label className="label">2. Find book</label>
          {book ? (
            <div className="flex items-center justify-between border rounded p-2 text-sm">
              <span>{book.title} <span className="text-gray-400">({book.availableCopies} avail)</span></span>
              <button className="text-brand-600 text-xs" onClick={() => setBook(null)}>change</button>
            </div>
          ) : (
            <>
              <input className="input" placeholder="Title, author, ISBN…" value={bookQ} onChange={(e) => setBookQ(e.target.value)} />
              {books.data?.data.map((b) => <button key={b.id} className="block w-full text-left text-sm px-2 py-1.5 hover:bg-gray-50 rounded" onClick={() => setBook(b)}>{b.title} <span className="text-gray-400">{b.code} · {b.availableCopies}/{b.numberOfCopies}</span></button>)}
            </>
          )}
        </div>
      </div>
      <button className="btn-primary mt-5" disabled={!member || !book} onClick={create}>Create request & review eligibility</button>
    </div>
  );
}
