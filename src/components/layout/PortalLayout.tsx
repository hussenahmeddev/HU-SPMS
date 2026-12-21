import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileBarChart,
  FileSearch,
  FileText,
  FolderCheck,
  FolderKanban,
  Gauge,
  Handshake,
  History,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  LogOut,
  LucideIcon,
  Map as MapIcon,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCircle,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ROLE_NAVIGATION, NavItem } from '@/constants/navigation';
import { ACTOR_ROLES } from '@/constants/roles';
import { useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import { cn } from '@/utils/cn';
import huLogo from '@/assets/hu-logo.jpg';

const ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileBarChart,
  FileSearch,
  FileText,
  FolderCheck,
  FolderKanban,
  Gauge,
  Handshake,
  History,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  Map: MapIcon,
  Megaphone,
  MessageSquare,
  MessageSquarePlus,
  Plug,
  Printer,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCircle,
  Users,
  Wallet,
  Wrench,
};

export const PortalLayout: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: store } = useSpmsData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [bellBusy, setBellBusy] = useState(false);

  const navItems: NavItem[] = user ? ROLE_NAVIGATION[user.role] || [] : [];
  const roleInfo = user ? ACTOR_ROLES[user.role] : null;

  const roleNotifications = useMemo(
    () => (store?.notifications || []).filter((n) => Boolean(user && n.targetRoles.includes(user.role))),
    [store?.notifications, user]
  );
  const unreadCount = roleNotifications.filter((n) => !n.isRead).length;

  // Derive page title & breadcrumbs from active route
  const activeRouteMeta = useMemo(() => {
    const sectionLabel = roleInfo?.label || 'Workspace';
    for (const item of navItems) {
      if (item.path === location.pathname && !item.children) {
        return { title: item.label, section: sectionLabel };
      }
      if (item.children) {
        const child = item.children.find((c) => c.path === location.pathname);
        if (child) {
          return { title: child.label, section: item.label };
        }
      }
      if (item.path === location.pathname) {
        return { title: item.label, section: sectionLabel };
      }
    }
    return { title: 'Dashboard', section: sectionLabel };
  }, [location.pathname, navItems, roleInfo?.label]);

  // Quick global search results across navigation items & institutional entities
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const matches: { label: string; sub: string; path: string }[] = [];
    navItems.forEach((item) => {
      if (item.label.toLowerCase().includes(q)) {
        matches.push({ label: item.label, sub: 'Workspace Page', path: item.path });
      }
      item.children?.forEach((c) => {
        if (c.label.toLowerCase().includes(q)) {
          matches.push({ label: c.label, sub: item.label, path: c.path });
        }
      });
    });
    return matches.slice(0, 7);
  }, [globalSearch, navItems]);

  if (!user || !roleInfo) return null;

  const handleBellMarkAll = async () => {
    if (bellBusy) return;
    setBellBusy(true);
    try {
      await spmsService.markAllNotificationsRead(user.role);
    } catch {
      // Notification state will be reconciled on next data refresh.
    } finally {
      setBellBusy(false);
    }
  };

  const handleBellOpenNotification = async (notificationId: string, linkPath: string) => {
    setNotifOpen(false);
    if (!linkPath) return;
    if (bellBusy) {
      navigate(linkPath);
      return;
    }
    setBellBusy(true);
    try {
      await spmsService.markNotificationRead(notificationId);
    } catch {
      // Navigation still proceeds even if the read receipt fails.
    } finally {
      setBellBusy(false);
      navigate(linkPath);
    }
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNavList = (isMobile = false) => (
    <nav aria-label="Primary Navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {navItems.map((item) => {
        const Icon = ICON_MAP[item.icon] || LayoutDashboard;
        const hasChildren = Boolean(item.children?.length);
        const childActive = Boolean(
          item.children?.some((c) => location.pathname === c.path)
        );
        const isDirectActive = location.pathname === item.path;
        const isExpanded = openGroups[item.id] ?? childActive;

        if (!hasChildren) {
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end
              onClick={() => isMobile && setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
                  isActive
                    ? 'bg-white/20 text-white shadow-sm'
                    : 'text-sky-100/85 hover:bg-white/10 hover:text-white',
                  collapsed && !isMobile && 'justify-center px-2'
                )
              }
              title={collapsed && !isMobile ? item.label : undefined}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        }

        return (
          <div key={item.id} className="space-y-1">
            <button
              type="button"
              onClick={() => {
                if (collapsed && !isMobile) {
                  setCollapsed(false);
                  setOpenGroups((prev) => ({ ...prev, [item.id]: true }));
                } else {
                  toggleGroup(item.id);
                }
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
                childActive || isDirectActive
                  ? 'bg-white/18 text-white'
                  : 'text-sky-100/85 hover:bg-white/10 hover:text-white',
                collapsed && !isMobile && 'justify-center px-2'
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {(!collapsed || isMobile) &&
                (isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                ))}
            </button>

            {(!collapsed || isMobile) && isExpanded && (
              <div className="ml-4 space-y-0.5 border-l border-white/15 pl-3">
                {item.children?.map((sub) => (
                  <NavLink
                    key={sub.path}
                    to={sub.path}
                    end
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'block truncate rounded-lg px-2.5 py-1.5 text-xs transition',
                        isActive
                          ? 'bg-white/20 font-semibold text-white'
                          : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                      )
                    }
                  >
                    {sub.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FB]">
      {/* Desktop Fixed Blue Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 flex-col bg-gradient-to-b from-[#0D5B9A] via-[#0B5591] to-[#074B83] text-white transition-all duration-200 lg:flex',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        {/* Top Institutional Logo Header */}
        <div className="flex items-center justify-between border-b border-white/15 px-4 py-4">
          <Link to={roleInfo.basePath} className="flex min-w-0 items-center gap-3">
            <img
              src={huLogo}
              alt="Haramaya University Logo"
              className="h-10 w-10 shrink-0 rounded-full border border-white/40 bg-white object-cover p-0.5"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">HU-SPMS</p>
                <p className="truncate text-[11px] text-sky-200">Haramaya University</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-sky-100 hover:bg-white/15 hover:text-white"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        {renderNavList(false)}

        {/* Bottom User Account Info */}
        <div className="border-t border-white/15 p-3">
          <div
            className={cn(
              'flex items-center gap-3 rounded-xl bg-white/10 p-2.5',
              collapsed && 'justify-center'
            )}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#1166A5]">
              {user.avatarInitials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
                <p className="truncate text-[10px] text-sky-200">{roleInfo.shortLabel}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 flex-col bg-gradient-to-b from-[#0D5B9A] to-[#074B83] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 px-4 py-4">
              <div className="flex items-center gap-3">
                <img
                  src={huLogo}
                  alt="Haramaya University Logo"
                  className="h-10 w-10 rounded-full border border-white/40 bg-white object-cover p-0.5"
                />
                <div>
                  <p className="text-sm font-bold">HU-SPMS</p>
                  <p className="text-[11px] text-sky-200">{roleInfo.shortLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-sky-100 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Sticky Navbar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200 p-2 text-[#12324D] hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <span className="truncate">{roleInfo.label}</span>
                <span>/</span>
                <span className="truncate text-[#1166A5]">{activeRouteMeta.section}</span>
              </div>
              <h1 className="truncate text-lg font-bold text-[#12324D]">{activeRouteMeta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Global Search */}
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search workspace..."
                className="w-56 rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-[#12324D] outline-none transition focus:w-72 focus:border-[#1166A5] focus:bg-white"
              />
              {searchResults.length > 0 && (
                <div className="absolute right-0 z-40 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {searchResults.map((res) => (
                    <button
                      key={res.path + res.label}
                      type="button"
                      onClick={() => {
                        navigate(res.path);
                        setGlobalSearch('');
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-sky-50"
                    >
                      <span className="font-semibold text-[#12324D]">{res.label}</span>
                      <span className="text-[10px] text-[#64748B]">{res.sub}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#12324D] hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC4652] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#12324D]">
                      Notifications ({unreadCount} unread)
                    </span>
                    <button
                      type="button"
                      disabled={bellBusy || unreadCount === 0}
                      onClick={handleBellMarkAll}
                      className="text-[11px] font-semibold text-[#1166A5] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {bellBusy ? 'Marking...' : 'Mark all read'}
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {roleNotifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B]">No notifications.</p>
                    ) : (
                      roleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          disabled={bellBusy}
                          onClick={() => handleBellOpenNotification(n.id, n.linkPath)}
                          className={cn(
                            'w-full rounded-xl p-2.5 text-left transition hover:bg-slate-50 disabled:opacity-60',
                            !n.isRead && 'bg-sky-50/70'
                          )}
                        >
                          <p className="text-xs font-bold text-[#12324D]">{n.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">{n.message}</p>
                          <p className="mt-1 text-[10px] text-slate-400">{n.createdAt}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 hover:bg-slate-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1166A5] text-[11px] font-bold text-white">
                  {user.avatarInitials}
                </div>
                <span className="hidden text-xs font-semibold text-[#12324D] sm:inline">
                  {user.fullName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 z-40 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="text-xs font-bold text-[#12324D]">{user.fullName}</p>
                    <p className="truncate text-[11px] text-[#64748B]">{user.email}</p>
                    <span
                      className={cn(
                        'mt-1.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        roleInfo.badgeColor
                      )}
                    >
                      {roleInfo.shortLabel}
                    </span>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate(`${roleInfo.basePath}/profile`);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#12324D] hover:bg-slate-50"
                    >
                      <UserCircle className="h-4 w-4 text-[#1166A5]" />
                      My Profile & Security
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate('/login');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#DC4652] hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out / Switch Role
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Main Content */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
};
