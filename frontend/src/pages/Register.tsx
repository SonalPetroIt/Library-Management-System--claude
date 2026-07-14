import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { apiError } from '../lib/api';
import { Alert, Spinner } from '../components/ui';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '', address: '', membershipType: 'PUBLIC' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try { await register(form); navigate('/dashboard'); }
    catch (err) { setError(apiError(err)); } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-xl font-semibold mb-1">Create member account</h1>
        <p className="text-sm text-gray-500 mb-5">Register to browse, reserve, and request books.</p>
        <form onSubmit={submit} className="space-y-3">
          {error && <Alert>{error}</Alert>}
          <div><label className="label">Full name</label><input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required /></div>
          <div><label className="label">Email</label><input className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required /></div>
          <div><label className="label">Password</label><input className="input" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required />
            <p className="text-xs text-gray-400 mt-1">Min 8 chars, upper + lower + digit + symbol.</p></div>
          <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} required /></div>
          <div><label className="label">Address</label><input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} required /></div>
          <div><label className="label">Membership type</label>
            <select className="input" value={form.membershipType} onChange={(e) => set('membershipType', e.target.value)}>
              <option value="PUBLIC">Public</option><option value="STUDENT">Student</option>
              <option value="FACULTY">Faculty</option><option value="PREMIUM">Premium</option>
            </select>
          </div>
          <button className="btn-primary w-full" disabled={loading}>{loading ? <Spinner /> : 'Register'}</button>
        </form>
        <p className="text-sm text-center text-gray-500 mt-4">
          Have an account? <Link to="/login" className="text-brand-600 hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
