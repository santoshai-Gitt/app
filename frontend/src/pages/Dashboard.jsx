import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Users, UserCheck, Shield, Heart, TrendingUp, Calendar } from 'lucide-react';
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const StatCard = ({ icon: Icon, label, value, color, subtitle }) => (
  <div className="stat-card" data-testid={`stat-${label.toLowerCase().replace(/ /g,'-')}`}>
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="text-3xl font-bold text-slate-50 mt-1" style={{fontFamily:'Manrope,sans-serif'}}>{value ?? '—'}</p>
        {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon size={22} />
      </div>
    </div>
  </div>
);

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-300 font-medium mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{color: p.color}}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/dashboard/stats`, { withCredentials: true }),
      axios.get(`${API}/dashboard/charts`, { withCredentials: true }),
    ]).then(([s, c]) => {
      setStats(s.data);
      setCharts(c.data);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1,2,3,4].map(i => <div key={i} className="stat-card h-28 animate-pulse bg-slate-800" />)}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 page-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-50" style={{fontFamily:'Manrope,sans-serif'}}>
          Welcome back, {user?.first_name || 'Admin'}
        </h2>
        <p className="text-slate-400 text-sm mt-1">Here's an overview of your insurance portfolio</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {user?.role === 'admin' && (
          <StatCard icon={Users} label="Total Agents" value={stats?.total_agents} color="bg-blue-600/20 text-blue-400" />
        )}
        <StatCard icon={UserCheck} label="Total Customers" value={stats?.total_customers} color="bg-emerald-600/20 text-emerald-400" />
        <StatCard icon={Shield} label="Life Policies" value={stats?.total_life_policies} color="bg-violet-600/20 text-violet-400" />
        <StatCard icon={Heart} label="Health Policies" value={stats?.total_health_policies} color="bg-rose-600/20 text-rose-400" />
        <StatCard icon={Calendar} label="Due in 30 Days" value={stats?.upcoming_payments_30d} color="bg-amber-600/20 text-amber-400" subtitle="Upcoming payments" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Payments */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={18} className="text-blue-400" />
            <h3 className="text-slate-100 font-semibold" style={{fontFamily:'Manrope,sans-serif'}}>Upcoming Payments (30 Days)</h3>
          </div>
          {charts?.payments_by_date?.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={charts.payments_by_date}>
                <defs>
                  <linearGradient id="lifeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="healthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{fill:'#64748b', fontSize:11}} tickFormatter={d => d.slice(5)} />
                <YAxis tick={{fill:'#64748b', fontSize:11}} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{fontSize:12, color:'#94a3b8'}} />
                <Area type="monotone" dataKey="life" name="Life" stroke="#3b82f6" fill="url(#lifeGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="health" name="Health" stroke="#f43f5e" fill="url(#healthGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-slate-600 text-sm">No upcoming payments in next 30 days</div>
          )}
        </div>

        {/* Customers per Agent */}
        {user?.role === 'admin' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Users size={18} className="text-emerald-400" />
              <h3 className="text-slate-100 font-semibold" style={{fontFamily:'Manrope,sans-serif'}}>Customers per Agent</h3>
            </div>
            {charts?.customers_per_agent?.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={charts.customers_per_agent} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" tick={{fill:'#64748b', fontSize:11}} />
                  <YAxis tick={{fill:'#64748b', fontSize:11}} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="customers" name="Customers" fill="#10b981" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[220px] flex items-center justify-center text-slate-600 text-sm">No agents added yet</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
