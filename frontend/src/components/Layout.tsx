import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen, LayoutDashboard, Library, Users, ArrowLeftRight, FileText,
  Archive, BarChart3, Settings, LogOut, Bookmark, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Role } from '../lib/types';

interface NavItem { to: string; label: string; icon: typeof BookOpen; roles: Role[]; }

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'LIBRARIAN', 'MEMBER'] },
  { to: '/catalogue', label: 'Catalogue', icon: Library, roles: ['ADMIN', 'LIBRARIAN', 'MEMBER'] },
  { to: '/circulation', label: 'Circulation', icon: ArrowLeftRight, roles: ['ADMIN', 'LIBRARIAN'] },
  { to: '/my-loans', label: 'My Loans', icon: BookOpen, roles: ['MEMBER'] },
  { to: '/reservations', label: 'Reservations', icon: Bookmark, roles: ['ADMIN', 'LIBRARIAN', 'MEMBER'] },
  { to: '/requests', label: 'Book Requests', icon: FileText, roles: ['ADMIN', 'LIBRARIAN', 'MEMBER'] },
  { to: '/members', label: 'Members', icon: Users, roles: ['ADMIN', 'LIBRARIAN'] },
  { to: '/archive', label: 'Archive', icon: Archive, roles: ['ADMIN', 'LIBRARIAN'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['ADMIN', 'LIBRARIAN'] },
  { to: '/admin', label: 'Administration', icon: Settings, roles: ['ADMIN'] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const items = NAV.filter((n) => n.roles.includes(user.role));

  return (
    <div className="min-h-screen flex bg-gray-50">
      <aside className="w-60 bg-brand-900 text-white flex flex-col fixed h-full">
        <div className="px-5 py-5 flex items-center gap-2 border-b border-white/10">
          <BookOpen className="h-6 w-6" />
          <span className="font-semibold">Library MS</span>
        </div>
        <nav className="flex-1 py-4 overflow-y-auto">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-2.5 text-sm transition ${isActive ? 'bg-white/15 border-r-2 border-white font-medium' : 'text-white/80 hover:bg-white/10'}`}>
              <n.icon className="h-4 w-4" /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-2 text-sm mb-3">
            <ShieldCheck className="h-4 w-4 text-white/60" />
            <div className="min-w-0">
              <div className="truncate font-medium">{user.fullName}</div>
              <div className="text-white/60 text-xs">{user.role}</div>
            </div>
          </div>
          <button onClick={() => { logout().then(() => navigate('/login')); }}
            className="btn w-full bg-white/10 text-white hover:bg-white/20 text-sm">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 ml-60 p-8 max-w-[1400px]">
        <Outlet />
      </main>
    </div>
  );
}
