import React, { useEffect, useRef, useState } from 'react';
import { notificationsService, type AppNotification } from '@/services/notifications';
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
import { ToastAction } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { getAppName } from '@/config/app';

const navigationItems = [
  { name: 'Home', href: '/dashboard', icon: Home },
  { name: 'Discussion', href: '/discussion', icon: MessageSquare },
  { name: 'Games', href: '/games', icon: Trophy },
  { name: 'Tournament', href: '/tournament', icon: Calendar },
  { name: 'Messages', href: '/messages', icon: MessageCircle },
];

function navIsActive(href: string, pathname: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TopHeader() {
  const { user, signOut, signOutLocally } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsError, setNotificationsError] = useState(false);
  const notificationRequestId = useRef(0);
  const notificationLoadRef = useRef<Promise<void> | null>(null);
  const signedInUserId = user?.id ?? null;
  const notificationUserId = useRef<number | string | null>(signedInUserId);
  notificationUserId.current = signedInUserId;

  const loadNotifications = (silent = false, force = false) => {
    if (!user) return Promise.resolve();
    if (notificationLoadRef.current && !force) return notificationLoadRef.current;

    const requestId = ++notificationRequestId.current;
    const userId = user.id;
    if (!silent) setNotificationsLoading(true);

    const request = (async () => {
      try {
        const result = await notificationsService.list();
        if (requestId !== notificationRequestId.current) return;
        if (notificationUserId.current !== userId) return;
        setNotifications(result.notifications);
        setUnreadCount(result.unread_count);
        setNotificationsError(false);
      } catch {
        if (requestId !== notificationRequestId.current) return;
        if (notificationUserId.current !== userId) return;
        setNotificationsError(true);
        if (!silent) setNotifications([]);
      } finally {
        if (requestId === notificationRequestId.current && !silent) {
          setNotificationsLoading(false);
        }
        if (notificationLoadRef.current === request) notificationLoadRef.current = null;
      }
    })();

    notificationLoadRef.current = request;
    return request;
  };

  useEffect(() => {
    notificationRequestId.current += 1;
    notificationLoadRef.current = null;
    setNotifications([]);
    setUnreadCount(0);
    setNotificationsError(false);
    if (signedInUserId == null) return;
    void loadNotifications();
    const interval = window.setInterval(() => { void loadNotifications(true); }, 60000);
    const onFocus = () => { void loadNotifications(true); };
    window.addEventListener('focus', onFocus);
    return () => {
      notificationRequestId.current += 1;
      notificationLoadRef.current = null;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [signedInUserId]);

  const openNotification = async (notification: AppNotification) => {
    setNotificationsOpen(false);
    if (!notification.read_at) {
      try {
        await notificationsService.markAsRead(notification.id);
        setUnreadCount(count => Math.max(0, count - 1));
        setNotifications(items => items.map(item => item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item));
      } catch {
        // Opening the target still matters if marking read fails.
      }
    }
    if (!notification.href) return;
    if (notification.href.startsWith('/messages')) {
      const [path, query = ''] = notification.href.split('?');
      const params = new URLSearchParams(query);
      params.set('open', String(Date.now()));
      navigate(`${path}?${params.toString()}`);
      return;
    }
    navigate(notification.href);
  };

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
      title: 'Still signed in',
      description: 'This device is still signed in because the server did not revoke the session.',
      variant: 'destructive',
      action: (
        <ToastAction
          altText="Sign out on this device anyway"
          onClick={() => {
            signOutLocally();
            toast({ title: 'Signed out on this device', description: 'The local session was cleared.' });
          }}
        >
          Sign out on this device anyway
        </ToastAction>
      ),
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
                  "relative z-10 flex items-center space-x-2 px-5 py-2.5 rounded-2xl text-sm font-medium transition-all duration-300 ease-out group",
                  navIsActive(item.href, location.pathname)
                    ? "text-white bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-indigo-500/25"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50/80 border border-transparent hover:border-slate-200/50"
                )}
              >
                <item.icon className={cn(
                  "h-4 w-4 shrink-0",
                  navIsActive(item.href, location.pathname) ? "text-white" : "text-slate-500"
                )} />
                <span className="whitespace-nowrap">{item.name}</span>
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

            {user && (
              <DropdownMenu
                open={notificationsOpen}
                onOpenChange={(open) => {
                  setNotificationsOpen(open);
                  if (open) void loadNotifications(false, true);
                }}
              >
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    className="relative w-10 h-10 rounded-xl hover:bg-gray-50"
                  >
                    <Bell className="h-5 w-5 text-gray-600" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 text-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 mt-2 rounded-xl border-gray-100 shadow-lg max-h-96 overflow-y-auto">
                  <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-900">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="text-xs text-blue-600 hover:underline"
                        onClick={async (event) => {
                          event.preventDefault();
                          try {
                            await notificationsService.markAllAsRead();
                            setUnreadCount(0);
                            setNotifications(items => items.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
                          } catch {
                            // Keep the list visible if mark-all fails.
                          }
                        }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notificationsLoading ? (
                    <div className="px-3 py-4 text-sm text-gray-500">Loading notifications...</div>
                  ) : notificationsError ? (
                    <div className="px-3 py-4 space-y-2">
                      <p className="text-sm text-red-600">Couldn't load notifications.</p>
                      <DropdownMenuItem
                        className="text-xs text-blue-600"
                        onSelect={(event) => {
                          event.preventDefault();
                          void loadNotifications(false, true);
                        }}
                      >
                        Retry
                      </DropdownMenuItem>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="px-3 py-4 text-sm text-gray-500">No notifications yet.</div>
                  ) : (
                    notifications.map(notification => (
                      <DropdownMenuItem
                        key={notification.id}
                        className="py-3 items-start"
                        onClick={() => { void openNotification(notification); }}
                      >
                        <span className="flex flex-col gap-0.5 min-w-0">
                          <span className={cn('font-medium truncate', !notification.read_at && 'text-gray-900')}>
                            {notification.title}
                          </span>
                          {notification.body && (
                            <span className="text-xs text-gray-500 line-clamp-2">{notification.body}</span>
                          )}
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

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
                  navIsActive(item.href, location.pathname) && 'bg-slate-100 text-slate-900'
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
