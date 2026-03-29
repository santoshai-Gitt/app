import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import {
  LayoutDashboard, Users, UserCheck, Shield, Heart, BarChart2,
  LogOut, Bell, Menu, X, Clock, AlertTriangle, CheckCircle2, ShieldCheck, KeyRound, UserCircle
} from 'lucide-react';
import ChangePasswordModal from '@/components/ChangePasswordModal';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { path: '/customers', label: 'Customers', icon: UserCheck },
  { path: '/life-insurance', label: 'Life Insurance', icon: Shield },
  { path: '/health-insurance', label: 'Health Insurance', icon: Heart },
  { path: '/reports', label: 'Reports', icon: BarChart2 },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const notifRef = useRef(null);
  const userRef = useRef(null);

  const allNavItems = user?.role === 'admin'
    ? [navItems[0], { path: '/agents', label: 'Agents', icon: Users }, ...navItems.slice(1)]
    : navItems;

  const fetchNotifications = async () => {
    try {
      const { data } = await axios.get(`${API}/notifications`, { withCredentials: true });
      setNotifications(data);
    } catch { /* silent */ }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifications(false);
      if (userRef.current && !userRef.current.contains(e.target)) setShowUserMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const markAsRead = async (id) => {
    await axios.put(`${API}/notifications/${id}/read`, {}, { withCredentials: true });
    fetchNotifications();
  };

  const markAllRead = async () => {
    await axios.put(`${API}/notifications/mark-all-read`, {}, { withCredentials: true });
    fetchNotifications();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getPageTitle = () => {
    const map = { '/': 'Dashboard', '/agents': 'Agents', '/customers': 'Customers', '/life-insurance': 'Life Insurance', '/health-insurance': 'Health Insurance', '/reports': 'Reports', '/profile': 'My Profile' };
    return map[location.pathname] || 'Dashboard';
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
        <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={20} className="text-white" />
        </div>
        <div>
          <div className="text-slate-50 font-bold text-base leading-tight" style={{fontFamily:'Manrope,sans-serif'}}>PolicyHub</div>
          <div className="text-slate-500 text-xs">Insurance Portal</div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {allNavItems.map(({ path, label, icon: Icon, exact }) => (
          <NavLink
            key={path}
            to={path}
            end={exact}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={() => setSidebarOpen(false)}
            data-testid={`nav-${label.toLowerCase().replace(/ /g, '-')}`}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-800 p-4 space-y-1">
        {/* Clickable profile block */}
        <NavLink
          to="/profile"
          end
          className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all cursor-pointer ${isActive ? 'bg-blue-600/15 border border-blue-600/25' : 'hover:bg-slate-800/60'}`}
          onClick={() => setSidebarOpen(false)}
          data-testid="nav-profile"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center flex-shrink-0">
            <span className="text-white text-sm font-bold">{(user?.first_name || user?.email || 'U')[0].toUpperCase()}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-slate-200 text-sm font-medium truncate leading-tight">{user?.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : user?.email}</div>
            <div className="text-xs mt-0.5">
              <span className={`badge ${user?.role === 'admin' ? 'badge-blue' : 'badge-green'}`}>{user?.role}</span>
            </div>
          </div>
          <UserCircle size={15} className="text-slate-500 flex-shrink-0" />
        </NavLink>

        <button onClick={() => { setShowChangePassword(true); setSidebarOpen(false); }} className="sidebar-link w-full" data-testid="change-password-btn">
          <KeyRound size={17} /><span>Change Password</span>
        </button>
        <button onClick={handleLogout} className="sidebar-link w-full" data-testid="logout-btn">
          <LogOut size={17} /><span>Logout</span>
        </button>
      </div>
    </div>
  );

  const NotifIcon = ({ type }) => {
    if (type === 'expiry') return <AlertTriangle size={16} className="text-amber-400" />;
    return <Clock size={16} className="text-blue-400" />;
  };

  return (
    <div className="flex h-screen bg-slate-950 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 flex-shrink-0 bg-slate-950 border-r border-slate-800">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-slate-950 border-r border-slate-800">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header */}
        <header className="flex-shrink-0 h-16 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <button className="md:hidden text-slate-400 hover:text-slate-200" onClick={() => setSidebarOpen(true)} data-testid="mobile-menu-btn">
              <Menu size={22} />
            </button>
            <h1 className="text-slate-100 font-semibold text-lg" style={{fontFamily:'Manrope,sans-serif'}}>{getPageTitle()}</h1>
          </div>
          <div className="flex items-center gap-2">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button onClick={() => setShowNotifications(!showNotifications)} className="relative p-2 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors" data-testid="notifications-btn">
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl z-50 overflow-hidden" data-testid="notifications-panel">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                    <span className="text-slate-200 font-semibold text-sm" style={{fontFamily:'Manrope,sans-serif'}}>Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1" data-testid="mark-all-read-btn">
                        <CheckCircle2 size={13} /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-slate-500 text-sm">No upcoming renewals or expiries</div>
                    ) : (
                      notifications.map(notif => (
                        <div key={notif.id} className={`px-4 py-3 border-b border-slate-800 hover:bg-slate-800/50 transition-colors ${notif.is_read ? 'opacity-60' : ''}`}>
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex-shrink-0"><NotifIcon type={notif.type} /></div>
                            <div className="flex-1 min-w-0">
                              <p className="text-slate-200 text-sm font-medium truncate">{notif.customer_name}</p>
                              <p className="text-slate-400 text-xs mt-0.5 truncate">{notif.message}</p>
                              <p className="text-slate-500 text-xs mt-0.5">Policy: {notif.policy_number}</p>
                            </div>
                            {!notif.is_read && (
                              <button onClick={() => markAsRead(notif.id)} className="flex-shrink-0 text-xs text-slate-500 hover:text-blue-400 transition-colors" data-testid={`mark-read-${notif.id}`}>
                                <CheckCircle2 size={15} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 page-enter">
          <Outlet />
        </main>
      </div>

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  );
}
