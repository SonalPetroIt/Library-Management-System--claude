import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { apiError } from '../lib/api';
import { Alert, Spinner } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) { setError(apiError(err)); } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="card w-full max-w-md p-8">
        <div className="flex items-center gap-2 justify-center mb-6">
          <BookOpen className="h-8 w-8 text-brand-600" />
          <h1 className="text-xl font-semibold">Library Management System</h1>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn-primary w-full" disabled={loading}>{loading ? <Spinner /> : 'Sign in'}</button>
        </form>
        <p className="text-sm text-center text-gray-500 mt-4">
          New member? <Link to="/register" className="text-brand-600 hover:underline">Create an account</Link>
        </p>
        <div className="mt-6 text-xs text-gray-400 border-t pt-4">
          <p className="font-medium mb-1">Demo accounts</p>
          <p>admin@library.test / Admin@12345</p>
          <p>librarian@library.test / Librarian@12345</p>
          <p>member@library.test / Member@12345</p>
        </div>
      </div>
    </div>
  );
}
