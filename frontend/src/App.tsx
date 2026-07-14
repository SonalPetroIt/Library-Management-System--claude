import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Role } from './lib/types';
import { Spinner } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Catalogue from './pages/Catalogue';
import BookDetail from './pages/BookDetail';
import Circulation from './pages/Circulation';
import MyLoans from './pages/MyLoans';
import Reservations from './pages/Reservations';
import Requests from './pages/Requests';
import Members from './pages/Members';
import ArchivePage from './pages/ArchivePage';
import Reports from './pages/Reports';
import Admin from './pages/Admin';

function Protected({ roles, children }: { roles?: Role[]; children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

const STAFF: Role[] = ['ADMIN', 'LIBRARIAN'];

export default function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" /> : <Register />} />

      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/catalogue" element={<Catalogue />} />
        <Route path="/catalogue/:id" element={<BookDetail />} />
        <Route path="/reservations" element={<Reservations />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/my-loans" element={<Protected roles={['MEMBER']}><MyLoans /></Protected>} />
        <Route path="/circulation" element={<Protected roles={STAFF}><Circulation /></Protected>} />
        <Route path="/members" element={<Protected roles={STAFF}><Members /></Protected>} />
        <Route path="/archive" element={<Protected roles={STAFF}><ArchivePage /></Protected>} />
        <Route path="/reports" element={<Protected roles={STAFF}><Reports /></Protected>} />
        <Route path="/admin" element={<Protected roles={['ADMIN']}><Admin /></Protected>} />
      </Route>

      <Route path="*" element={<Navigate to={loading ? '/login' : '/dashboard'} replace />} />
    </Routes>
  );
}
