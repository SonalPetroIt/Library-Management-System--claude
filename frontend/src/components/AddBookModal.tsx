import { FormEvent, useState } from 'react';
import { api, apiError } from '../lib/api';
import { Modal, Field, Alert, Spinner } from './ui';
import { Book } from '../lib/types';

interface Ref { categories: string[]; languages: string[]; }

export default function AddBookModal({ reference, onClose, onSaved }: { reference?: Ref; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({
    isbn: '', title: '', authors: '', publisher: '', publicationYear: '', edition: '',
    category: reference?.categories?.[0] ?? 'Fiction', language: reference?.languages?.[0] ?? 'English',
    numberOfCopies: '1', shelfLocation: '', acquisitionDate: new Date().toISOString().slice(0, 10), price: '', description: '',
  });
  const [existing, setExisting] = useState<Book | null>(null);
  const [addlCopies, setAddlCopies] = useState('1');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  // §7.5 step 2/3 — ISBN lookup to detect existing title (A1)
  const lookup = async () => {
    if (!form.isbn) return;
    setError('');
    try {
      const res = await api.get(`/books/lookup/${form.isbn.replace(/[\s-]/g, '')}`);
      setExisting(res.data.found ? res.data.book : null);
    } catch (e) { setError(apiError(e)); }
  };

  const submitNew = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      await api.post('/books', {
        ...form,
        publicationYear: Number(form.publicationYear),
        numberOfCopies: Number(form.numberOfCopies),
        price: form.price ? Number(form.price) : undefined,
        edition: form.edition || undefined,
        description: form.description || undefined,
      });
      onSaved();
    } catch (e) { setError(apiError(e)); } finally { setLoading(false); }
  };

  const submitCopies = async () => {
    if (!existing) return;
    setError(''); setLoading(true);
    try {
      await api.post(`/books/${existing.id}/copies`, { additionalCopies: Number(addlCopies), shelfLocation: form.shelfLocation || undefined });
      onSaved();
    } catch (e) { setError(apiError(e)); } finally { setLoading(false); }
  };

  return (
    <Modal title="Add book" onClose={onClose}>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <Field label="ISBN (10 or 13 digits)" required>
        <div className="flex gap-2">
          <input className="input" value={form.isbn} onChange={(e) => { set('isbn', e.target.value); setExisting(null); }} onBlur={lookup} />
          <button type="button" className="btn-secondary whitespace-nowrap" onClick={lookup}>Check</button>
        </div>
      </Field>

      {existing ? (
        // A1 — add copies to existing title, metadata locked
        <div className="space-y-3">
          <Alert type="info">
            This ISBN already exists: <strong>{existing.title}</strong> ({existing.code}). Add copies below — metadata is locked.
          </Alert>
          <Field label="Additional copies" required>
            <input className="input" type="number" min={1} value={addlCopies} onChange={(e) => setAddlCopies(e.target.value)} />
          </Field>
          <Field label="New shelf location (optional)">
            <input className="input" value={form.shelfLocation} onChange={(e) => set('shelfLocation', e.target.value)} placeholder={existing.shelfLocation} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={loading} onClick={submitCopies}>{loading ? <Spinner /> : 'Add copies'}</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submitNew} className="space-y-1">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Title" required><input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} required /></Field>
            <Field label="Author(s)" required><input className="input" value={form.authors} onChange={(e) => set('authors', e.target.value)} required placeholder="Comma separated" /></Field>
            <Field label="Publisher" required><input className="input" value={form.publisher} onChange={(e) => set('publisher', e.target.value)} required /></Field>
            <Field label="Publication year" required><input className="input" type="number" value={form.publicationYear} onChange={(e) => set('publicationYear', e.target.value)} required /></Field>
            <Field label="Category" required>
              <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>{reference?.categories?.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Language" required>
              <select className="input" value={form.language} onChange={(e) => set('language', e.target.value)}>{reference?.languages?.map((l) => <option key={l}>{l}</option>)}</select>
            </Field>
            <Field label="Number of copies" required><input className="input" type="number" min={1} value={form.numberOfCopies} onChange={(e) => set('numberOfCopies', e.target.value)} required /></Field>
            <Field label="Shelf location" required><input className="input" value={form.shelfLocation} onChange={(e) => set('shelfLocation', e.target.value)} required placeholder="A-12-03" /></Field>
            <Field label="Acquisition date" required><input className="input" type="date" value={form.acquisitionDate} onChange={(e) => set('acquisitionDate', e.target.value)} required /></Field>
            <Field label="Price (₹)"><input className="input" type="number" value={form.price} onChange={(e) => set('price', e.target.value)} /></Field>
          </div>
          <Field label="Description"><textarea className="input" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={loading}>{loading ? <Spinner /> : 'Save book'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
