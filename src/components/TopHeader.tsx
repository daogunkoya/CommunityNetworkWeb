import React, { useState } from 'react';
import { Bell, User, LogOut, Settings, UserPlus, LogIn, Home, MessageSquare, Trophy, Calendar, MessageCircle, CheckCircle, Menu, X } from 'lucide-react';
import { MatchGrinderLogo } from './MatchGrinderLogo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate, useLocation } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { getAppName } from '@/config/app';

const navigationItems = [
  { name: 'Home', href: '/dashboard', icon: Home },
  { name: 'Discussion', href: '/discussion', icon: MessageSquare },
  { name: 'Games', href: '/games', icon: Trophy },
  { name: 'Tournament', href: '/tournament', icon: Calendar },
  { name: 'Messages', href: '/messages', icon: MessageCircle },
];

export function TopHeader() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSignOut = async (scope: 'current' | 'all' = 'current') => {
    if (scope === 'all' && !confirm('Sign out of all devices? This ends every session, including this one.')) return;
    const { error } = await signOut(scope);
    setMenuOpen(false);
    if (!error) {
      toast({
        title: scope === 'all' ? 'Signed out everywhere' : 'Logged out',
        description: scope === 'all' ? 'Every session for this account was ended.' : 'This device was signed out. Other devices stay signed in.'
      });
      return;
    }
    toast({
      title: 'Signed out on this device',
      description: 'The server did not confirm the session was revoked.',
      variant: 'destructive',
    });
  };

  const go = (href: string) => {
    setMenuOpen(false);
    navigate(href);
  };

  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-gray-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-2 min-w-0">
          {/* Logo & Brand */}
          <div className="flex items-center min-w-0">
            <MatchGrinderLogo size="md" variant="full" />
          </div>

          {/* Navigation - desktop */}
          <nav className="hidden lg:flex items-center space-x-1 min-w-0">
            {navigationItems.map((item) => (
              <Button
                key={item.name}
                variant="ghost"
                size="sm"
                onClick={() => go(item.href)}
                className={cn(
                  "relative flex items-center space-x-2 px-5 py-2.5 rounded-2xl text-sm font-medium transition-all duration-300 ease-out group overflow-hidden",
                  location.pathname === item.href
                    ? "text-white bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-indigo-500/25 hover:shadow-xl hover:shadow-indigo-500/30 transform hover:scale-105"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50/80 hover:backdrop-blur-sm border border-transparent hover:border-slate-200/50 hover:shadow-sm"
                )}
              >
                {/* Active state background animation */}
                {location.pathname === item.href && (
                  <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-90 animate-pulse-slow" />
                )}

                {/* Content with relative positioning */}
                <div className="relative flex items-center space-x-2">
                  <item.icon className={cn(
                    "h-4 w-4 transition-all duration-300",
                    location.pathname === item.href
                      ? "text-white drop-shadow-sm"
                      : "text-slate-500 group-hover:text-slate-700"
                  )} />
                  <span className={cn(
                    "font-medium tracking-wide transition-all duration-300",
                    location.pathname === item.href
                      ? "text-white drop-shadow-sm"
                      : "text-slate-600 group-hover:text-slate-900"
                  )}>
                    {item.name}
                  </span>
                </div>
              </Button>
            ))}

            {/* Admin Dynamic Navigation Item */}
            {(user as any)?.role === 'admin' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => go('/admin/reports')}
                className={cn(
                  "relative flex items-center space-x-2 px-5 py-2.5 rounded-2xl text-sm font-medium transition-all duration-300 ease-out group overflow-hidden ml-2 border border-red-200/50 bg-red-50/50 hover:bg-red-100/50 hover:border-red-300/50",
                  location.pathname === '/admin/reports'
                    ? "text-white bg-gradient-to-r from-red-500 to-red-600 shadow-lg shadow-red-500/25 transform scale-105 border-0"
                    : "text-red-700 hover:text-red-800"
                )}
              >
                <div className="relative flex items-center space-x-2">
                  <span className={cn(
                    "font-bold tracking-wide transition-all duration-300 flex items-center gap-1",
                    location.pathname === '/admin/reports' ? "text-white drop-shadow-sm" : "group-hover:text-red-900"
                  )}>
                    <CheckCircle className="w-4 h-4" /> Reports
                  </span>
                </div>
              </Button>
            )}
          </nav>

          {/* Right Side Actions */}
          <div className="flex items-center space-x-2 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden w-10 h-10 rounded-xl"
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(open => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Account menu"
                  className="w-10 h-10 rounded-xl hover:bg-gray-50"
                >
                  <User className="h-5 w-5 text-gray-600" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 mt-2 rounded-xl border-gray-100 shadow-lg">
                {user ? (
                  <>
                    <div className="px-3 py-2 border-b border-gray-100">
                      <p className="text-sm font-medium text-gray-900">{user.first_name} {user.last_name}</p>
                      <p className="text-xs text-gray-500">{user.email}</p>
                    </div>
                    <DropdownMenuItem onClick={() => go('/profile')} className="py-3">
                      <User className="mr-3 h-4 w-4" />
                      <span className="font-medium">Profile</span>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator className="bg-gray-100" />
                    <DropdownMenuItem onClick={() => handleSignOut('current')} className="py-3 text-red-600">
                      <LogOut className="mr-3 h-4 w-4" />
                      <span className="font-medium">Logout</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSignOut('all')} className="py-3 text-red-600">
                      <LogOut className="mr-3 h-4 w-4" />
                      <span className="font-medium">Sign out of all devices</span>
                    </DropdownMenuItem>
                  </>
                ) : (
                  <>
                    <DropdownMenuItem onClick={() => go('/signin')} className="py-3">
                      <LogIn className="mr-3 h-4 w-4" />
                      <span className="font-medium">Login</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => go('/register')} className="py-3">
                      <UserPlus className="mr-3 h-4 w-4" />
                      <span className="font-medium">Sign Up</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {menuOpen && (
        <nav className="lg:hidden border-t border-gray-100 bg-white px-3 py-2" aria-label="Primary">
          <div className="flex flex-col gap-1">
            {navigationItems.map((item) => (
              <Button
                key={item.name}
                variant="ghost"
                onClick={() => go(item.href)}
                className={cn(
                  'justify-start gap-2',
                  location.pathname === item.href && 'bg-slate-100 text-slate-900'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.name}
              </Button>
            ))}
            {(user as any)?.role === 'admin' && (
              <Button variant="ghost" className="justify-start" onClick={() => go('/admin/reports')}>
                Reports
              </Button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
