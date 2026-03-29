import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Plus, Search, Edit2, Trash2, Users, X, RefreshCw, AlertCircle } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GENDERS = ['Male', 'Female', 'Other'];

const emptyForm = { first_name: '', middle_name: '', last_name: '', email: '', password: '', mobile: '', address: '', city: '', pincode: '', dob: '', gender: '', reference_details: '', notes: '' };

function calcAge(dob) {
  if (!dob) return '';
  const d = new Date(dob), today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) age--;
  return age;
}

export default function Agents() {
  const navigate = useNavigate();
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const fetchAgents = useCallback(async () => {
    setLoading(true);
    setFetchError('');
    try {
      const params = search ? { search } : {};
      const { data } = await axios.get(`${API}/agents`, { params, withCredentials: true });
      setAgents(data);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        navigate('/login');
      } else {
        setFetchError('Failed to load agents. Please try again.');
      }
    } finally { setLoading(false); }
  }, [search, navigate]);

  useEffect(() => { fetchAgents(); }, [fetchAgents]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setError(''); setShowForm(true); };
  const openEdit = (a) => {
    setEditing(a);
    setForm({ first_name: a.first_name||'', middle_name: a.middle_name||'', last_name: a.last_name||'', email: a.email||'', password: '', mobile: a.mobile||'', address: a.address||'', city: a.city||'', pincode: a.pincode||'', dob: a.dob||'', gender: a.gender||'', reference_details: a.reference_details||'', notes: a.notes||'' });
    setError(''); setShowForm(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(p => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      if (editing) {
        const payload = { ...form };
        if (!payload.password) delete payload.password;
        await axios.put(`${API}/agents/${editing._id}`, payload, { withCredentials: true });
      } else {
        await axios.post(`${API}/agents`, form, { withCredentials: true });
      }
      setShowForm(false); fetchAgents();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : Array.isArray(d) ? d.map(x => x.msg||x).join(', ') : 'Failed to save agent');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await axios.delete(`${API}/agents/${id}`, { withCredentials: true }); fetchAgents(); }
    catch { /* silent */ } finally { setDeleteConfirm(null); }
  };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50" style={{fontFamily:'Manrope,sans-serif'}}>Agents</h2>
          <p className="text-slate-400 text-sm">{agents.length} agents registered</p>
        </div>
        <button onClick={openAdd} className="btn-primary" data-testid="add-agent-btn">
          <Plus size={16} /> Add Agent
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input className="form-input pl-9" placeholder="Search agents..." value={search} onChange={e => setSearch(e.target.value)} data-testid="agent-search" />
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table" data-testid="agents-table">
            <thead>
              <tr>
                <th>Name</th><th>Email</th><th>Mobile</th><th>City</th><th>Gender</th><th>Status</th><th>Customers</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="text-center py-10 text-slate-500">Loading...</td></tr>
              ) : fetchError ? (
                <tr><td colSpan={8} className="text-center py-10">
                  <AlertCircle className="mx-auto text-red-500 mb-2" size={32} />
                  <p className="text-red-400 text-sm mb-3">{fetchError}</p>
                  <button onClick={fetchAgents} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 mx-auto">
                    <RefreshCw size={13} /> Retry
                  </button>
                </td></tr>
              ) : agents.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-10"><Users className="mx-auto text-slate-700 mb-2" size={32} /><p className="text-slate-500 text-sm">No agents found</p></td></tr>
              ) : agents.map(a => (
                <tr key={a._id} data-testid={`agent-row-${a._id}`}>
                  <td className="font-medium text-slate-200">{a.first_name} {a.middle_name || ''} {a.last_name}</td>
                  <td>{a.email}</td>
                  <td>{a.mobile || '—'}</td>
                  <td>{a.city || '—'}</td>
                  <td>{a.gender || '—'}</td>
                  <td><span className={`badge ${a.is_active ? 'badge-green' : 'badge-red'}`}>{a.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td><span className="badge badge-blue">{a.customer_count ?? 0}</span></td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(a)} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-blue-400/10 rounded transition-colors" data-testid={`edit-agent-${a._id}`}><Edit2 size={15} /></button>
                      <button onClick={() => setDeleteConfirm(a._id)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors" data-testid={`delete-agent-${a._id}`}><Trash2 size={15} /></button>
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
          <div className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-slate-800">
              <h3 className="text-lg font-semibold text-slate-100" style={{fontFamily:'Manrope,sans-serif'}}>{editing ? 'Edit Agent' : 'Add New Agent'}</h3>
              <button onClick={() => setShowForm(false)} className="text-slate-500 hover:text-slate-300"><X size={20} /></button>
            </div>
            {error && <div className="mx-6 mt-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">{error}</div>}
            <form onSubmit={handleSubmit} className="p-6 space-y-4" data-testid="agent-form">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">First Name *</label><input name="first_name" className="form-input" value={form.first_name} onChange={handleChange} required data-testid="agent-first-name" /></div>
                <div><label className="form-label">Middle Name</label><input name="middle_name" className="form-input" value={form.middle_name} onChange={handleChange} /></div>
                <div><label className="form-label">Last Name *</label><input name="last_name" className="form-input" value={form.last_name} onChange={handleChange} required data-testid="agent-last-name" /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="form-label">Email *</label><input name="email" type="email" className="form-input" value={form.email} onChange={handleChange} required data-testid="agent-email" /></div>
                <div><label className="form-label">{editing ? 'New Password (leave blank to keep)' : 'Password *'}</label><input name="password" type="password" className="form-input" value={form.password} onChange={handleChange} required={!editing} data-testid="agent-password" /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="form-label">Mobile</label><input name="mobile" className="form-input" value={form.mobile} onChange={handleChange} data-testid="agent-mobile" /></div>
                <div><label className="form-label">Gender</label>
                  <select name="gender" className="form-input" value={form.gender} onChange={handleChange} data-testid="agent-gender">
                    <option value="">Select gender</option>
                    {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>
              <div><label className="form-label">Address</label><input name="address" className="form-input" value={form.address} onChange={handleChange} /></div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">City</label><input name="city" className="form-input" value={form.city} onChange={handleChange} data-testid="agent-city" /></div>
                <div><label className="form-label">Pincode</label><input name="pincode" className="form-input" value={form.pincode} onChange={handleChange} /></div>
                <div>
                  <label className="form-label">Date of Birth {form.dob && <span className="text-blue-400">· Age: {calcAge(form.dob)}</span>}</label>
                  <input name="dob" type="date" className="form-input" value={form.dob} onChange={handleChange} />
                </div>
              </div>
              <div><label className="form-label">Reference Details</label><input name="reference_details" className="form-input" value={form.reference_details} onChange={handleChange} /></div>
              <div><label className="form-label">Notes</label><textarea name="notes" className="form-input resize-none" rows={2} value={form.notes} onChange={handleChange} /></div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary" data-testid="save-agent-btn">
                  {saving ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Saving...</span> : editing ? 'Update Agent' : 'Create Agent'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-slate-900 border border-slate-800 rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-slate-100 font-semibold mb-2">Delete Agent?</h3>
            <p className="text-slate-400 text-sm mb-5">This action cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => handleDelete(deleteConfirm)} className="btn-primary bg-red-600 hover:bg-red-700" data-testid="confirm-delete-agent">Delete</button>
              <button onClick={() => setDeleteConfirm(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
