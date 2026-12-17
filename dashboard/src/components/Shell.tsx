import { Building2, LayoutDashboard, LogOut, Menu, Moon, ScrollText, Sun } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';
import { toggleTheme, useTheme } from '../lib/theme';
import { IconButton } from './ui';

const LINKS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/rooms', label: 'Rooms & schedules', icon: Building2 },
  { to: '/proof', label: 'Proof trail', icon: ScrollText },
];

export const Brand = () => (
  <span className="flex items-center gap-3 font-display text-lg leading-tight font-semibold">
    <img src="/icon.svg" alt="" className="size-10" />
    <span>Cleaning Plan<br />Manager</span>
  </span>
);

export function Shell() {
  const [open, setOpen] = useState(false);
  const { session } = useAuth();
  const theme = useTheme();

  return (
    <div className="mx-auto flex min-h-dvh max-w-[100rem] gap-6 p-4 max-lg:flex-col lg:p-6">
      <aside className="glass z-20 flex shrink-0 flex-col rounded-3xl p-4 lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:w-64">
        <div className="flex items-center justify-between lg:px-2 lg:pt-2">
          <Brand />
          <div className="lg:hidden">
            <IconButton icon={Menu} label="Menu" aria-expanded={open} onClick={() => setOpen(!open)} />
          </div>
        </div>

        <div className={`${open ? 'flex' : 'hidden'} grow flex-col max-lg:mt-4 lg:mt-9 lg:flex`}>
          <nav className="grid gap-1">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex h-12 items-center gap-3 rounded-2xl px-3.5 font-medium transition-colors ${
                    isActive ? 'brand-fill' : 'hover:bg-field'
                  }`
                }
              >
                <Icon className="size-5" /> {label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex items-center gap-1 border-t border-line pt-3 max-lg:mt-4">
            <p className="min-w-0 grow truncate px-2 text-sm text-muted" title={session?.user.email}>
              {session?.user.email}
            </p>
            <IconButton
              icon={theme === 'dark' ? Sun : Moon}
              label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
              onClick={toggleTheme}
            />
            <IconButton icon={LogOut} label="Sign out" onClick={() => void supabase.auth.signOut()} />
          </div>
        </div>
      </aside>

      <main className="min-w-0 grow lg:py-2">
        <Outlet />
      </main>
    </div>
  );
}
