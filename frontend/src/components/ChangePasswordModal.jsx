import React, { useState } from 'react';
import axios from 'axios';
import { X, Lock, Eye, EyeOff, CheckCircle2 } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function ChangePasswordModal({ onClose }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleChange = (e) => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password !== form.confirm_password) {
      setError('New passwords do not match');
      return;
    }
    if (form.new_password.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      await axios.post(`${API}/auth/change-password`, {
        current_password: form.current_password,
        new_password: form.new_password,
      }, { withCredentials: true });
      setSuccess(true);
      setTimeout(onClose, 1800);
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />
      <div
        className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl"
        onClick={e => e.stopPropagation()}
        data-testid="change-password-modal"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600/20 rounded-lg flex items-center justify-center">
              <Lock size={18} className="text-blue-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-100" style={{ fontFamily: 'Manrope,sans-serif' }}>
              Change Password
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          {success ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <div className="w-14 h-14 bg-emerald-600/20 rounded-full flex items-center justify-center">
                <CheckCircle2 size={28} className="text-emerald-400" />
              </div>
              <p className="text-slate-200 font-semibold">Password changed successfully!</p>
              <p className="text-slate-500 text-sm">Closing...</p>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm" data-testid="change-password-error">
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-4" data-testid="change-password-form">
                <div>
                  <label className="form-label">Current Password</label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type={showCurrent ? 'text' : 'password'}
                      name="current_password"
                      className="form-input pl-9 pr-10"
                      placeholder="Enter current password"
                      value={form.current_password}
                      onChange={handleChange}
                      required
                      data-testid="current-password-input"
                    />
                    <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                      {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="form-label">New Password</label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type={showNew ? 'text' : 'password'}
                      name="new_password"
                      className="form-input pl-9 pr-10"
                      placeholder="Min. 6 characters"
                      value={form.new_password}
                      onChange={handleChange}
                      required
                      data-testid="new-password-input"
                    />
                    <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                      {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  {/* Strength hint */}
                  {form.new_password && (
                    <div className="mt-1.5 flex gap-1">
                      {[1,2,3,4].map(i => (
                        <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${
                          form.new_password.length >= i * 2
                            ? form.new_password.length >= 8 ? 'bg-emerald-500' : 'bg-amber-500'
                            : 'bg-slate-700'
                        }`} />
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="form-label">Confirm New Password</label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="password"
                      name="confirm_password"
                      className={`form-input pl-9 ${form.confirm_password && form.confirm_password !== form.new_password ? 'border-red-500/50' : ''}`}
                      placeholder="Re-enter new password"
                      value={form.confirm_password}
                      onChange={handleChange}
                      required
                      data-testid="confirm-password-input"
                    />
                  </div>
                  {form.confirm_password && form.confirm_password !== form.new_password && (
                    <p className="text-red-400 text-xs mt-1">Passwords do not match</p>
                  )}
                </div>

                <div className="flex gap-3 pt-2">
                  <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center" data-testid="change-password-submit">
                    {loading
                      ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Changing...</span>
                      : 'Change Password'}
                  </button>
                  <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
