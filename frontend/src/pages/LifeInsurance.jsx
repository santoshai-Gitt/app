import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Plus, Search, Edit2, Trash2, Shield, X, Filter, Printer } from 'lucide-react';
import PolicyPrintModal from '@/components/PolicyPrintModal';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PAYMENT_MODES = ['Monthly', 'Quarterly', 'Half-Yearly', 'Yearly'];
const RELATIONSHIPS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'];

const emptyForm = { customer_id: '', provider: '', plan_name: '', policy_number: '', start_date: '', term: '', premium: '', payment_mode: 'Yearly', maturity_date: '', client_id: '', sum_assured: '', nominee_name: '', nominee_dob: '', nominee_relationship: '' };

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN') : '—';
const fmtCurrency = (v) => v ? `₹${Number(v).toLocaleString('en-IN')}` : '—';

function calcNextDate(startDate, mode) {
  if (!startDate || !mode) return '';
  try {
    const intervals = { Monthly: 1, Quarterly: 3, 'Half-Yearly': 6, Yearly: 12 };
    const months = intervals[mode];
    let d = new Date(startDate);
    const today = new Date();
    while (d <= today) {
      d.setMonth(d.getMonth() + months);
    }
    return d.toISOString().slice(0, 10);
  } catch { return ''; }
}

export default function LifeInsurance() {
  const navigate = useNavigate();
  const [policies, setPolicies] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [providerFilter, setProviderFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [nameFilter, setNameFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [printPolicy, setPrintPolicy] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [polRes, custRes] = await Promise.all([
        axios.get(`${API}/life-policies`, { params: { provider: providerFilter||undefined, payment_mode: modeFilter||undefined, customer_name: nameFilter||undefined }, withCredentials: true }),
        axios.get(`${API}/customers`, { withCredentials: true }),
      ]);
      setPolicies(polRes.data);
      setCustomers(custRes.data);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) navigate('/login');
    } finally { setLoading(false); }
  }, [providerFilter, modeFilter, nameFilter, navigate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setError(''); setShowForm(true); };
  const openEdit = (p) => {
    setEditing(p);
    setForm({ customer_id: p.customer_id||'', provider: p.provider||'', plan_name: p.plan_name||'', policy_number: p.policy_number||'', start_date: p.start_date||'', term: p.term?.toString()||'', premium: p.premium?.toString()||'', payment_mode: p.payment_mode||'Yearly', maturity_date: p.maturity_date||'', client_id: p.client_id||'', sum_assured: p.sum_assured?.toString()||'', nominee_name: p.nominee_name||'', nominee_dob: p.nominee_dob||'', nominee_relationship: p.nominee_relationship||'' });
    setError(''); setShowForm(true);
  };

  const handleChange = (e) => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      const payload = { ...form, term: form.term ? Number(form.term) : null, premium: Number(form.premium), sum_assured: Number(form.sum_assured) };
      if (editing) await axios.put(`${API}/life-policies/${editing._id}`, payload, { withCredentials: true });
      else await axios.post(`${API}/life-policies`, payload, { withCredentials: true });
      setShowForm(false); fetchData();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : Array.isArray(d) ? d.map(x => x.msg||x).join(', ') : 'Failed to save policy');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await axios.delete(`${API}/life-policies/${id}`, { withCredentials: true }); fetchData(); }
    catch { /* silent */ } finally { setDeleteConfirm(null); }
  };

  const previewNextDate = calcNextDate(form.start_date, form.payment_mode);

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50" style={{fontFamily:'Manrope,sans-serif'}}>Life Insurance Policies</h2>
          <p className="text-slate-400 text-sm">{policies.length} policies</p>
        </div>
        <button onClick={openAdd} className="btn-primary" data-testid="add-life-policy-btn"><Plus size={16} /> Add Policy</button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="form-input pl-9" placeholder="Customer name..." value={nameFilter} onChange={e => setNameFilter(e.target.value)} data-testid="life-customer-filter" />
        </div>
        <input className="form-input w-48" placeholder="Provider..." value={providerFilter} onChange={e => setProviderFilter(e.target.value)} data-testid="life-provider-filter" />
        <select className="form-input w-44" value={modeFilter} onChange={e => setModeFilter(e.target.value)} data-testid="life-mode-filter">
          <option value="">All Modes</option>
          {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table" data-testid="life-policies-table">
            <thead>
              <tr><th>Policy #</th><th>Customer</th><th>Provider</th><th>Plan</th><th>Premium</th><th>Mode</th><th>Next Payment</th><th>Maturity</th><th>Sum Assured</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="text-center py-10 text-slate-500">Loading...</td></tr>
              ) : policies.length === 0 ? (
                <tr><td colSpan={10} className="text-center py-10"><Shield className="mx-auto text-slate-700 mb-2" size={32} /><p className="text-slate-500 text-sm">No policies found</p></td></tr>
              ) : policies.map(p => (
                <tr key={p._id} data-testid={`life-policy-row-${p._id}`}>
                  <td className="font-mono text-slate-200 text-sm">{p.policy_number}</td>
                  <td className="font-medium">{p.customer_name}</td>
                  <td>{p.provider}</td>
                  <td className="max-w-[120px] truncate" title={p.plan_name}>{p.plan_name}</td>
                  <td>{fmtCurrency(p.premium)}</td>
                  <td><span className="badge badge-slate">{p.payment_mode}</span></td>
                  <td><span className="text-blue-300">{fmtDate(p.next_payment_date)}</span></td>
                  <td>{fmtDate(p.maturity_date)}</td>
                  <td>{fmtCurrency(p.sum_assured)}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setPrintPolicy(p)} className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-emerald-400/10 rounded transition-colors" title="Print Policy Summary" data-testid={`print-life-${p._id}`}><Printer size={15} /></button>
                      <button onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-blue-400/10 rounded transition-colors" data-testid={`edit-life-${p._id}`}><Edit2 size={15} /></button>
                      <button onClick={() => setDeleteConfirm(p._id)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors" data-testid={`delete-life-${p._id}`}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />
          <div className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-slate-800">
              <h3 className="text-lg font-semibold text-slate-100" style={{fontFamily:'Manrope,sans-serif'}}>{editing ? 'Edit Life Policy' : 'Add Life Insurance Policy'}</h3>
              <button onClick={() => setShowForm(false)} className="text-slate-500 hover:text-slate-300"><X size={20} /></button>
            </div>
            {error && <div className="mx-6 mt-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">{error}</div>}
            <form onSubmit={handleSubmit} className="p-6 space-y-4" data-testid="life-policy-form">
              {/* Customer */}
              <div>
                <label className="form-label">Customer *</label>
                <select name="customer_id" className="form-input" value={form.customer_id} onChange={handleChange} required data-testid="life-customer-select">
                  <option value="">Select customer</option>
                  {customers.map(c => <option key={c._id} value={c._id}>{c.first_name} {c.last_name} — {c.mobile}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">Provider *</label><input name="provider" className="form-input" value={form.provider} onChange={handleChange} required data-testid="life-provider" /></div>
                <div><label className="form-label">Plan Name *</label><input name="plan_name" className="form-input" value={form.plan_name} onChange={handleChange} required /></div>
                <div><label className="form-label">Policy Number *</label><input name="policy_number" className="form-input" value={form.policy_number} onChange={handleChange} required data-testid="life-policy-number" /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">Start Date *</label><input name="start_date" type="date" className="form-input" value={form.start_date} onChange={handleChange} required data-testid="life-start-date" /></div>
                <div><label className="form-label">Term (Years)</label><input name="term" type="number" min="1" max="50" className="form-input" value={form.term} onChange={handleChange} /></div>
                <div><label className="form-label">Maturity Date</label><input name="maturity_date" type="date" className="form-input" value={form.maturity_date} onChange={handleChange} /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">Premium (₹) *</label><input name="premium" type="number" min="0" step="0.01" className="form-input" value={form.premium} onChange={handleChange} required data-testid="life-premium" /></div>
                <div>
                  <label className="form-label">Payment Mode *</label>
                  <select name="payment_mode" className="form-input" value={form.payment_mode} onChange={handleChange} required data-testid="life-payment-mode">
                    {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Sum Assured (₹) *</label><input name="sum_assured" type="number" min="0" className="form-input" value={form.sum_assured} onChange={handleChange} required /></div>
              </div>
              {/* Next Payment Preview */}
              {previewNextDate && (
                <div className="px-4 py-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                  <p className="text-blue-400 text-sm">Next Payment Date (calculated): <strong>{new Date(previewNextDate).toLocaleDateString('en-IN')}</strong></p>
                </div>
              )}
              <div><label className="form-label">Client ID</label><input name="client_id" className="form-input" value={form.client_id} onChange={handleChange} /></div>
              <div className="border-t border-slate-800 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Nominee Details</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div><label className="form-label">Nominee Name</label><input name="nominee_name" className="form-input" value={form.nominee_name} onChange={handleChange} data-testid="life-nominee-name" /></div>
                  <div><label className="form-label">Nominee DOB</label><input name="nominee_dob" type="date" className="form-input" value={form.nominee_dob} onChange={handleChange} /></div>
                  <div><label className="form-label">Relationship</label>
                    <select name="nominee_relationship" className="form-input" value={form.nominee_relationship} onChange={handleChange}>
                      <option value="">Select</option>
                      {RELATIONSHIPS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary" data-testid="save-life-policy-btn">
                  {saving ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Saving...</span> : editing ? 'Update Policy' : 'Add Policy'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-slate-900 border border-slate-800 rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-slate-100 font-semibold mb-2">Delete Policy?</h3>
            <p className="text-slate-400 text-sm mb-5">This action cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => handleDelete(deleteConfirm)} className="btn-primary bg-red-600 hover:bg-red-700" data-testid="confirm-delete-life">Delete</button>
              <button onClick={() => setDeleteConfirm(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Print Modal */}
      {printPolicy && (
        <PolicyPrintModal
          policy={printPolicy}
          policyType="Life"
          onClose={() => setPrintPolicy(null)}
        />
      )}
    </div>
  );
}
