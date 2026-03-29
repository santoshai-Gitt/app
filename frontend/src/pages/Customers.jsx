import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Plus, Search, Edit2, Trash2, UserCheck, X, Filter } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GENDERS = ['Male', 'Female', 'Other'];

const emptyForm = { first_name: '', middle_name: '', last_name: '', mobile: '', email: '', address: '', city: '', pincode: '', dob: '', gender: '', reference: '', notes: '' };

function calcAge(dob) {
  if (!dob) return null;
  const d = new Date(dob), today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) age--;
  return age;
}

const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-IN') : '—';

export default function Customers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${API}/customers`, { params: { search: search || undefined, mobile: mobile || undefined, city: city || undefined }, withCredentials: true });
      setCustomers(data);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) navigate('/login');
    } finally { setLoading(false); }
  }, [search, mobile, city, navigate]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setError(''); setShowForm(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({ first_name: c.first_name||'', middle_name: c.middle_name||'', last_name: c.last_name||'', mobile: c.mobile||'', email: c.email||'', address: c.address||'', city: c.city||'', pincode: c.pincode||'', dob: c.dob||'', gender: c.gender||'', reference: c.reference||'', notes: c.notes||'' });
    setError(''); setShowForm(true);
  };

  const handleChange = (e) => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      if (editing) await axios.put(`${API}/customers/${editing._id}`, form, { withCredentials: true });
      else await axios.post(`${API}/customers`, form, { withCredentials: true });
      setShowForm(false); fetchCustomers();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : Array.isArray(d) ? d.map(x => x.msg||x).join(', ') : 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await axios.delete(`${API}/customers/${id}`, { withCredentials: true }); fetchCustomers(); }
    catch { /* silent */ } finally { setDeleteConfirm(null); }
  };

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50" style={{fontFamily:'Manrope,sans-serif'}}>Customers</h2>
          <p className="text-slate-400 text-sm">{customers.length} customers found</p>
        </div>
        <button onClick={openAdd} className="btn-primary" data-testid="add-customer-btn"><Plus size={16} /> Add Customer</button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3" data-testid="customer-filters">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="form-input pl-9" placeholder="Search by name..." value={search} onChange={e => setSearch(e.target.value)} data-testid="customer-search" />
        </div>
        <div className="relative">
          <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="form-input pl-9 w-44" placeholder="Mobile..." value={mobile} onChange={e => setMobile(e.target.value)} data-testid="customer-mobile-filter" />
        </div>
        <div className="relative">
          <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="form-input pl-9 w-36" placeholder="City..." value={city} onChange={e => setCity(e.target.value)} data-testid="customer-city-filter" />
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table" data-testid="customers-table">
            <thead>
              <tr><th>Name</th><th>Mobile</th><th>Email</th><th>City</th><th>DOB</th><th>Age</th><th>Gender</th><th>Reference</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="text-center py-10 text-slate-500">Loading...</td></tr>
              ) : customers.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-10"><UserCheck className="mx-auto text-slate-700 mb-2" size={32} /><p className="text-slate-500 text-sm">No customers found</p></td></tr>
              ) : customers.map(c => (
                <tr key={c._id} data-testid={`customer-row-${c._id}`}>
                  <td className="font-medium text-slate-200">{c.first_name} {c.middle_name||''} {c.last_name}</td>
                  <td>{c.mobile}</td>
                  <td>{c.email || '—'}</td>
                  <td>{c.city || '—'}</td>
                  <td>{formatDate(c.dob)}</td>
                  <td>{c.age ?? calcAge(c.dob) ?? '—'}</td>
                  <td>{c.gender || '—'}</td>
                  <td className="max-w-[120px] truncate" title={c.reference}>{c.reference || '—'}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(c)} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-blue-400/10 rounded transition-colors" data-testid={`edit-customer-${c._id}`}><Edit2 size={15} /></button>
                      <button onClick={() => setDeleteConfirm(c._id)} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors" data-testid={`delete-customer-${c._id}`}><Trash2 size={15} /></button>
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
              <h3 className="text-lg font-semibold text-slate-100" style={{fontFamily:'Manrope,sans-serif'}}>{editing ? 'Edit Customer' : 'Add Customer'}</h3>
              <button onClick={() => setShowForm(false)} className="text-slate-500 hover:text-slate-300"><X size={20} /></button>
            </div>
            {error && <div className="mx-6 mt-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">{error}</div>}
            <form onSubmit={handleSubmit} className="p-6 space-y-4" data-testid="customer-form">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">First Name *</label><input name="first_name" className="form-input" value={form.first_name} onChange={handleChange} required data-testid="customer-first-name" /></div>
                <div><label className="form-label">Middle Name</label><input name="middle_name" className="form-input" value={form.middle_name} onChange={handleChange} /></div>
                <div><label className="form-label">Last Name *</label><input name="last_name" className="form-input" value={form.last_name} onChange={handleChange} required data-testid="customer-last-name" /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="form-label">Mobile *</label><input name="mobile" className="form-input" value={form.mobile} onChange={handleChange} required data-testid="customer-mobile" /></div>
                <div><label className="form-label">Email</label><input name="email" type="email" className="form-input" value={form.email} onChange={handleChange} /></div>
              </div>
              <div><label className="form-label">Address</label><input name="address" className="form-input" value={form.address} onChange={handleChange} /></div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="form-label">City</label><input name="city" className="form-input" value={form.city} onChange={handleChange} data-testid="customer-city" /></div>
                <div><label className="form-label">Pincode</label><input name="pincode" className="form-input" value={form.pincode} onChange={handleChange} /></div>
                <div>
                  <label className="form-label">DOB {form.dob && <span className="text-blue-400">· Age: {calcAge(form.dob)}</span>}</label>
                  <input name="dob" type="date" className="form-input" value={form.dob} onChange={handleChange} data-testid="customer-dob" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="form-label">Gender</label>
                  <select name="gender" className="form-input" value={form.gender} onChange={handleChange}>
                    <option value="">Select gender</option>
                    {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Reference</label><input name="reference" className="form-input" value={form.reference} onChange={handleChange} /></div>
              </div>
              <div><label className="form-label">Notes</label><textarea name="notes" className="form-input resize-none" rows={2} value={form.notes} onChange={handleChange} /></div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary" data-testid="save-customer-btn">
                  {saving ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Saving...</span> : editing ? 'Update Customer' : 'Add Customer'}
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
            <h3 className="text-slate-100 font-semibold mb-2">Delete Customer?</h3>
            <p className="text-slate-400 text-sm mb-5">This will permanently remove the customer record.</p>
            <div className="flex gap-3">
              <button onClick={() => handleDelete(deleteConfirm)} className="btn-primary bg-red-600 hover:bg-red-700" data-testid="confirm-delete-customer">Delete</button>
              <button onClick={() => setDeleteConfirm(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
