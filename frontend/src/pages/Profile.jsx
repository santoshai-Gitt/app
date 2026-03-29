import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '@/contexts/AuthContext';
import { User, Save, CheckCircle2, KeyRound, Mail, Phone, MapPin, Calendar, Info } from 'lucide-react';
import ChangePasswordModal from '@/components/ChangePasswordModal';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GENDERS = ['Male', 'Female', 'Other'];

function calcAge(dob) {
  if (!dob) return null;
  const d = new Date(dob), today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  if (today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate())) age--;
  return age;
}

const Field = ({ label, name, type = 'text', value, onChange, readOnly, icon: Icon, hint }) => (
  <div>
    <label className="form-label">{label}{hint && <span className="ml-1 text-slate-600 normal-case font-normal tracking-normal">{hint}</span>}</label>
    <div className="relative">
      {Icon && <Icon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />}
      <input
        type={type}
        name={name}
        className={`form-input ${Icon ? 'pl-9' : ''} ${readOnly ? 'opacity-50 cursor-not-allowed' : ''}`}
        value={value || ''}
        onChange={onChange}
        readOnly={readOnly}
        data-testid={`profile-${name}`}
      />
    </div>
  </div>
);

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);

  useEffect(() => {
    axios.get(`${API}/profile`, { withCredentials: true })
      .then(({ data }) => {
        setForm(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(p => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSaving(true); setSaved(false);
    try {
      const payload = {
        first_name: form.first_name,
        middle_name: form.middle_name || null,
        last_name: form.last_name,
        mobile: form.mobile || null,
        address: form.address || null,
        city: form.city || null,
        pincode: form.pincode || null,
        dob: form.dob || null,
        gender: form.gender || null,
        reference_details: form.reference_details || null,
        notes: form.notes || null,
      };
      const { data } = await axios.put(`${API}/profile`, payload, { withCredentials: true });
      setForm(data);
      // Update auth context so sidebar name refreshes
      setUser(prev => ({ ...prev, first_name: data.first_name, last_name: data.last_name, mobile: data.mobile }));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const age = calcAge(form.dob);
  const initials = `${form.first_name?.[0] || ''}${form.last_name?.[0] || ''}`.toUpperCase() || form.email?.[0]?.toUpperCase() || 'U';

  if (loading) return (
    <div className="flex items-center justify-center h-48">
      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6 page-enter">
      {/* Header Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          {/* Avatar */}
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center flex-shrink-0 shadow-lg shadow-blue-900/40" data-testid="profile-avatar">
            <span className="text-white text-2xl font-bold" style={{ fontFamily: 'Manrope,sans-serif' }}>{initials}</span>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <h2 className="text-2xl font-bold text-slate-50" style={{ fontFamily: 'Manrope,sans-serif' }}>
              {form.first_name} {form.middle_name || ''} {form.last_name}
            </h2>
            <p className="text-slate-400 text-sm mt-0.5 flex items-center justify-center sm:justify-start gap-1.5">
              <Mail size={13} />
              {form.email}
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 mt-2">
              <span className={`badge ${form.role === 'admin' ? 'badge-blue' : 'badge-green'} capitalize`}>
                {form.role}
              </span>
              {age && <span className="badge badge-slate">Age {age}</span>}
              {form.city && <span className="badge badge-slate"><MapPin size={11} className="mr-0.5" />{form.city}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Edit Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-800">
          <User size={17} className="text-blue-400" />
          <h3 className="text-slate-100 font-semibold" style={{ fontFamily: 'Manrope,sans-serif' }}>Personal Information</h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5" data-testid="profile-form">
          {error && (
            <div className="px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm" data-testid="profile-error">{error}</div>
          )}
          {saved && (
            <div className="px-4 py-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400 text-sm flex items-center gap-2" data-testid="profile-success">
              <CheckCircle2 size={15} /> Profile updated successfully!
            </div>
          )}

          {/* Name row */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Full Name</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="First Name" name="first_name" value={form.first_name} onChange={handleChange} />
              <Field label="Middle Name" name="middle_name" value={form.middle_name} onChange={handleChange} />
              <Field label="Last Name" name="last_name" value={form.last_name} onChange={handleChange} />
            </div>
          </div>

          {/* Contact */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Contact Details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Email" name="email" type="email" value={form.email} icon={Mail} readOnly hint="(managed by admin)" />
              <Field label="Mobile" name="mobile" value={form.mobile} onChange={handleChange} icon={Phone} />
            </div>
          </div>

          {/* Address */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Address</p>
            <div className="space-y-3">
              <Field label="Street Address" name="address" value={form.address} onChange={handleChange} icon={MapPin} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="City" name="city" value={form.city} onChange={handleChange} />
                <Field label="Pincode" name="pincode" value={form.pincode} onChange={handleChange} />
              </div>
            </div>
          </div>

          {/* Personal */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Personal Details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="form-label">
                  Date of Birth
                  {form.dob && age !== null && <span className="ml-2 text-blue-400 normal-case font-normal tracking-normal">· Age: {age}</span>}
                </label>
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input type="date" name="dob" className="form-input pl-9" value={form.dob || ''} onChange={handleChange} data-testid="profile-dob" />
                </div>
              </div>
              <div>
                <label className="form-label">Gender</label>
                <select name="gender" className="form-input" value={form.gender || ''} onChange={handleChange} data-testid="profile-gender">
                  <option value="">Select gender</option>
                  {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Reference & Notes */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Additional Info</p>
            <div className="space-y-3">
              <Field label="Reference Details" name="reference_details" value={form.reference_details} onChange={handleChange} icon={Info} />
              <div>
                <label className="form-label">Notes</label>
                <textarea
                  name="notes"
                  className="form-input resize-none"
                  rows={3}
                  value={form.notes || ''}
                  onChange={handleChange}
                  placeholder="Any additional notes..."
                  data-testid="profile-notes"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button type="submit" disabled={saving} className="btn-primary" data-testid="save-profile-btn">
              {saving
                ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Saving...</span>
                : <><Save size={15} /> Save Changes</>}
            </button>
          </div>
        </form>
      </div>

      {/* Security Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <KeyRound size={17} className="text-amber-400" />
          <h3 className="text-slate-100 font-semibold" style={{ fontFamily: 'Manrope,sans-serif' }}>Account Security</h3>
        </div>
        <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-xl">
          <div>
            <p className="text-slate-200 text-sm font-medium">Password</p>
            <p className="text-slate-500 text-xs mt-0.5">Last changed: unknown · Recommended to change every 90 days</p>
          </div>
          <button
            onClick={() => setShowChangePassword(true)}
            className="btn-secondary py-2 px-4 text-sm"
            data-testid="open-change-password-btn"
          >
            <KeyRound size={14} /> Change
          </button>
        </div>
      </div>

      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}
    </div>
  );
}
