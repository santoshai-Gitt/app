import React, { useRef } from 'react';
import { X, Printer, ShieldCheck } from 'lucide-react';

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const fmtCurrency = (v) => v != null ? `₹${Number(v).toLocaleString('en-IN')}` : '—';

const Row = ({ label, value }) => (
  value ? (
    <div className="flex justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-gray-500 text-sm font-medium w-44 flex-shrink-0">{label}</span>
      <span className="text-gray-800 text-sm font-semibold text-right">{value}</span>
    </div>
  ) : null
);

const Section = ({ title, children }) => (
  <div className="mb-5">
    <div className="bg-blue-50 px-4 py-2 rounded-md mb-2">
      <h3 className="text-blue-700 text-xs font-bold uppercase tracking-wider">{title}</h3>
    </div>
    <div className="px-2">{children}</div>
  </div>
);

export default function PolicyPrintModal({ policy, policyType, onClose }) {
  const printRef = useRef(null);

  const handlePrint = () => window.print();

  const isLife = policyType === 'Life';

  return (
    <>
      {/* Print-specific styles injected into head */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #policy-print-portal { display: block !important; }
          #policy-print-portal .no-print { display: none !important; }
        }
        @media screen {
          #policy-print-portal { display: none; }
        }
      `}</style>

      {/* Screen Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />
        <div
          className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl"
          onClick={e => e.stopPropagation()}
          data-testid="print-policy-modal"
        >
          {/* Modal header */}
          <div className="flex items-center justify-between p-5 border-b border-slate-800 no-print">
            <div className="flex items-center gap-3">
              <Printer size={18} className="text-blue-400" />
              <h3 className="text-lg font-semibold text-slate-100" style={{ fontFamily: 'Manrope,sans-serif' }}>
                Policy Summary — {policy.policy_number}
              </h3>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
              <X size={20} />
            </button>
          </div>

          {/* Preview of print content */}
          <div className="p-5">
            <div ref={printRef} className="bg-white rounded-xl p-6 shadow-inner">
              <PrintContent policy={policy} policyType={policyType} isLife={isLife} />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-5 pb-5 no-print">
            <p className="text-slate-500 text-xs">Click Print to open your browser's print dialog</p>
            <div className="flex gap-3">
              <button onClick={onClose} className="btn-secondary py-2 px-4">Cancel</button>
              <button onClick={handlePrint} className="btn-primary py-2 px-5" data-testid="print-btn">
                <Printer size={15} /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Invisible print portal — shown only during print */}
      <div id="policy-print-portal" style={{ display: 'none' }}>
        <PrintContent policy={policy} policyType={policyType} isLife={isLife} />
      </div>
    </>
  );
}

function PrintContent({ policy, policyType, isLife }) {
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', color: '#1e293b', maxWidth: '720px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', paddingBottom: '16px', borderBottom: '2px solid #2563eb' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', background: '#2563eb', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a' }}>PolicyHub</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>Insurance Management Portal</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ display: 'inline-block', background: isLife ? '#eff6ff' : '#f0fdf4', color: isLife ? '#2563eb' : '#16a34a', border: `1px solid ${isLife ? '#bfdbfe' : '#bbf7d0'}`, borderRadius: '6px', padding: '4px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {policyType} Insurance
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '6px' }}>
            Generated: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}
          </div>
        </div>
      </div>

      {/* Policy Number Banner */}
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Policy Number</div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a', fontFamily: 'monospace', letterSpacing: '0.05em' }}>{policy.policy_number}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Provider</div>
          <div style={{ fontSize: '16px', fontWeight: '700', color: '#2563eb' }}>{policy.provider}</div>
        </div>
      </div>

      {/* Policy Details */}
      <PrintSection title="Policy Details">
        <PrintRow label="Plan Name" value={policy.plan_name} />
        <PrintRow label="Start Date" value={fmtDate(policy.start_date)} />
        {isLife && <PrintRow label="Term" value={policy.term ? `${policy.term} Year${policy.term > 1 ? 's' : ''}` : null} />}
        <PrintRow label="Maturity Date" value={fmtDate(policy.maturity_date)} />
        <PrintRow label="Premium" value={fmtCurrency(policy.premium)} />
        <PrintRow label="Payment Mode" value={policy.payment_mode} />
        <PrintRow label="Next Payment Date" value={fmtDate(policy.next_payment_date)} />
        <PrintRow label="Sum Assured" value={fmtCurrency(policy.sum_assured)} />
        {isLife && <PrintRow label="Client ID" value={policy.client_id} />}
        {!isLife && <PrintRow label="Insurance ID" value={policy.insurance_id} />}
        {!isLife && <PrintRow label="Policy Type" value={policy.policy_type} />}
      </PrintSection>

      {/* Customer / Policyholder */}
      <PrintSection title="Policyholder Details">
        <PrintRow label="Full Name" value={policy.customer_name} />
        {!isLife && <PrintRow label="PAN" value={policy.pan} />}
        {!isLife && <PrintRow label="Mobile" value={policy.mobile} />}
        {!isLife && <PrintRow label="Email" value={policy.email} />}
      </PrintSection>

      {/* Nominee (Life only) */}
      {isLife && (policy.nominee_name || policy.nominee_relationship) && (
        <PrintSection title="Nominee Details">
          <PrintRow label="Nominee Name" value={policy.nominee_name} />
          <PrintRow label="Date of Birth" value={fmtDate(policy.nominee_dob)} />
          <PrintRow label="Relationship" value={policy.nominee_relationship} />
        </PrintSection>
      )}

      {/* Footer */}
      <div style={{ marginTop: '24px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: '10px', color: '#94a3b8' }}>This is a computer-generated document. No signature required.</div>
        <div style={{ fontSize: '10px', color: '#94a3b8' }}>PolicyHub &copy; {new Date().getFullYear()}</div>
      </div>
    </div>
  );
}

function PrintSection({ title, children }) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <div style={{ background: '#eff6ff', padding: '6px 12px', borderRadius: '6px', marginBottom: '8px' }}>
        <span style={{ fontSize: '10px', fontWeight: '700', color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{title}</span>
      </div>
      <div style={{ paddingLeft: '4px' }}>{children}</div>
    </div>
  );
}

function PrintRow({ label, value }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
      <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '500', flexShrink: 0, width: '160px' }}>{label}</span>
      <span style={{ fontSize: '12px', color: '#1e293b', fontWeight: '600', textAlign: 'right' }}>{value}</span>
    </div>
  );
}
