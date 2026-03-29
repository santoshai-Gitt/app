import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Download, Filter, BarChart2, Search, RefreshCw } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PAYMENT_MODES = ['Monthly', 'Quarterly', 'Half-Yearly', 'Yearly'];

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN') : '—';
const fmtCurrency = (v) => v ? `₹${Number(v).toLocaleString('en-IN')}` : '—';

export default function Reports() {
  const navigate = useNavigate();
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [filters, setFilters] = useState({ provider: '', customer_name: '', payment_due_from: '', payment_due_to: '', policy_type: '', payment_mode: '' });

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const p = {};
      Object.entries(filters).forEach(([k, v]) => { if (v) p[k] = v; });
      const { data } = await axios.get(`${API}/reports/policies`, { params: p, withCredentials: true });
      setPolicies(data);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) navigate('/login');
    } finally { setLoading(false); }
  }, [filters, navigate]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
      const url = `${API}/reports/export?${params.toString()}`;
      const res = await axios.get(url, { withCredentials: true, responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `policies_report_${new Date().toISOString().slice(0,10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(blobUrl);
    } catch { /* silent */ } finally { setExporting(false); }
  };

  const handleFilter = (e) => setFilters(p => ({ ...p, [e.target.name]: e.target.value }));
  const clearFilters = () => setFilters({ provider: '', customer_name: '', payment_due_from: '', payment_due_to: '', policy_type: '', payment_mode: '' });

  const typeColors = { Life: 'badge-blue', Health: 'badge-green' };
  const subtypeColors = { Individual: 'badge-slate', Family: 'badge-amber', Group: 'badge-purple' };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50" style={{fontFamily:'Manrope,sans-serif'}}>Policy Reports</h2>
          <p className="text-slate-400 text-sm">{policies.length} policies matching filters</p>
        </div>
        <button onClick={handleExport} disabled={exporting || policies.length === 0} className="btn-primary" data-testid="export-csv-btn">
          {exporting ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Exporting...</span> : <><Download size={16} /> Export CSV</>}
        </button>
      </div>

      {/* Filter Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5" data-testid="report-filters">
        <div className="flex items-center gap-2 mb-4">
          <Filter size={16} className="text-slate-400" />
          <span className="text-sm font-semibold text-slate-300">Filters</span>
          <button onClick={clearFilters} className="ml-auto text-xs text-slate-500 hover:text-blue-400 flex items-center gap-1" data-testid="clear-filters-btn">
            <RefreshCw size={12} /> Clear All
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="form-label">Customer Name</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input name="customer_name" className="form-input pl-9" placeholder="Search customer..." value={filters.customer_name} onChange={handleFilter} data-testid="report-customer-filter" />
            </div>
          </div>
          <div>
            <label className="form-label">Insurance Provider</label>
            <input name="provider" className="form-input" placeholder="e.g. LIC, HDFC..." value={filters.provider} onChange={handleFilter} data-testid="report-provider-filter" />
          </div>
          <div>
            <label className="form-label">Policy Type</label>
            <select name="policy_type" className="form-input" value={filters.policy_type} onChange={handleFilter} data-testid="report-type-filter">
              <option value="">All Types</option>
              <option value="life">Life Insurance</option>
              <option value="health">Health Insurance</option>
            </select>
          </div>
          <div>
            <label className="form-label">Payment Mode</label>
            <select name="payment_mode" className="form-input" value={filters.payment_mode} onChange={handleFilter} data-testid="report-mode-filter">
              <option value="">All Modes</option>
              {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Payment Due From</label>
            <input name="payment_due_from" type="date" className="form-input" value={filters.payment_due_from} onChange={handleFilter} data-testid="report-due-from" />
          </div>
          <div>
            <label className="form-label">Payment Due To</label>
            <input name="payment_due_to" type="date" className="form-input" value={filters.payment_due_to} onChange={handleFilter} data-testid="report-due-to" />
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table" data-testid="reports-table">
            <thead>
              <tr><th>Type</th><th>Policy #</th><th>Customer</th><th>Provider</th><th>Plan</th><th>Premium</th><th>Mode</th><th>Next Payment</th><th>Maturity</th><th>Sum Assured</th><th>Subtype</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} className="text-center py-10 text-slate-500">Loading...</td></tr>
              ) : policies.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-10"><BarChart2 className="mx-auto text-slate-700 mb-2" size={32} /><p className="text-slate-500 text-sm">No policies match the current filters</p></td></tr>
              ) : policies.map((p, idx) => (
                <tr key={idx} data-testid={`report-row-${idx}`}>
                  <td><span className={`badge ${typeColors[p.policy_type] || 'badge-slate'}`}>{p.policy_type}</span></td>
                  <td className="font-mono text-sm">{p.policy_number}</td>
                  <td className="font-medium text-slate-200">{p.customer_name}</td>
                  <td>{p.provider}</td>
                  <td className="max-w-[120px] truncate" title={p.plan_name}>{p.plan_name}</td>
                  <td>{fmtCurrency(p.premium)}</td>
                  <td><span className="badge badge-slate">{p.payment_mode}</span></td>
                  <td><span className="text-blue-300">{fmtDate(p.next_payment_date)}</span></td>
                  <td>{fmtDate(p.maturity_date)}</td>
                  <td>{fmtCurrency(p.sum_assured)}</td>
                  <td>{p.policy_subtype ? <span className={`badge ${subtypeColors[p.policy_subtype] || 'badge-slate'}`}>{p.policy_subtype}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
