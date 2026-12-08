// src/pages/AdminProspects.jsx
//
// Admin view for Open House prospective interest submissions.
// Staff (70+) can view, filter, export to CSV, and send mass emails.

import React, { useState, useEffect, useCallback } from 'react';
import { collection, query, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import AdminPageHeader from '../components/AdminPageHeader';
import { usePageMeta } from '../hooks/usePageMeta';
import { Users, Download, Mail, X, ChevronDown, Search, RefreshCw, Send } from 'lucide-react';

const API_BASE = '/api/admin-update-account';

async function getIdToken(user) {
  return user.getIdToken();
}

const CAMP_FILTER_OPTIONS = [
  { value: 'all', label: 'All Submissions' },
  { value: 'Yes, definitely!', label: 'Camp: Yes' },
  { value: 'Maybe / Tell me more', label: 'Camp: Maybe' },
  { value: 'Not right now', label: 'Camp: No' },
];

function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function downloadCSV(rows) {
  const headers = [
    'Student First', 'Student Last', 'Grade', 'Parent Name', 'Parent Email',
    'Parent Phone', 'Heard About', 'Experience Camp', 'Comments', 'Submitted',
  ];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map(r => [
      r.studentFirstName, r.studentLastName, r.currentGrade,
      r.parentName, r.parentEmail, r.parentPhone,
      r.heardAbout, r.experienceCamp, r.comments,
      formatDate(r.submittedAt),
    ].map(escape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `jrotc-prospects-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminProspects() {
  usePageMeta({ title: 'Prospects', description: 'Open House interest form submissions.', path: '/admin/prospects' });

  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [campFilter, setCampFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [emailModal, setEmailModal] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'prospectiveInterest'), orderBy('submittedAt', 'desc')));
      setRows(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('Failed to load prospects:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = rows.filter(r => {
    if (campFilter !== 'all' && r.experienceCamp !== campFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        (r.studentFirstName || '').toLowerCase().includes(q) ||
        (r.studentLastName || '').toLowerCase().includes(q) ||
        (r.parentName || '').toLowerCase().includes(q) ||
        (r.parentEmail || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSendEmail = async () => {
    if (!emailSubject.trim() || !emailBody.trim()) {
      setSendResult({ error: 'Subject and message body are required.' });
      return;
    }
    setSending(true);
    setSendResult(null);
    try {
      const token = await getIdToken(user);
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          type: 'send-interest-emails',
          targetUid: user.uid,
          subject: emailSubject.trim(),
          body: emailBody.trim(),
          campFilter: campFilter === 'all' ? null : campFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send emails');
      setSendResult({ success: true, count: data.count });
    } catch (err) {
      setSendResult({ error: err.message });
    } finally {
      setSending(false);
    }
  };

  const campCount = (val) => rows.filter(r => r.experienceCamp === val).length;

  return (
    <div className="p-6 md:p-8">
      <AdminPageHeader
        icon={Users}
        title="Prospects"
        meta="Open House interest form submissions — parents who expressed interest at the event."
      />

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total Submitted', value: rows.length },
          { label: 'Camp: Yes', value: campCount('Yes, definitely!') },
          { label: 'Camp: Maybe', value: campCount('Maybe / Tell me more') },
          { label: 'Camp: No', value: campCount('Not right now') },
        ].map(s => (
          <div key={s.label} className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900/40 p-4 text-center">
            <p className="text-2xl font-black italic text-yellow-500">{s.value}</p>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {/* Search */}
        <div className="relative flex-1 min-w-[180px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name or email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition"
          />
        </div>

        {/* Camp filter */}
        <div className="relative">
          <select
            value={campFilter}
            onChange={e => setCampFilter(e.target.value)}
            className="appearance-none pl-3 pr-8 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-sm text-slate-900 dark:text-white outline-none focus:border-yellow-500/50 transition"
            style={{ colorScheme: 'dark' }}
          >
            {CAMP_FILTER_OPTIONS.map(o => (
              <option key={o.value} value={o.value} className="bg-slate-900 text-white">{o.label}</option>
            ))}
          </select>
          <ChevronDown size={12} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        </div>

        {/* Refresh */}
        <button
          onClick={load}
          className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 transition"
          title="Refresh"
        >
          <RefreshCw size={14} className="text-slate-500" />
        </button>

        {/* CSV Export */}
        <button
          onClick={() => downloadCSV(filtered)}
          disabled={filtered.length === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition text-sm font-semibold text-slate-700 dark:text-slate-300"
        >
          <Download size={13} />
          Export CSV
        </button>

        {/* Mass email */}
        <button
          onClick={() => { setEmailModal(true); setSendResult(null); }}
          disabled={rows.length === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black uppercase tracking-wide text-xs disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          <Mail size={13} />
          Send Email
        </button>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900/40 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-block w-6 h-6 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-400">No submissions found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-white/2">
                  {['Student', 'Grade', 'Parent', 'Email', 'Phone', 'Heard', 'Camp', 'Submitted'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr key={r.id} className={`border-b border-slate-100 dark:border-white/5 last:border-0 ${i % 2 === 1 ? 'bg-slate-50/50 dark:bg-white/[0.015]' : ''}`}>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {r.studentFirstName} {r.studentLastName}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap text-xs">{r.currentGrade}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{r.parentName}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      <a href={`mailto:${r.parentEmail}`} className="hover:text-yellow-500 transition">{r.parentEmail}</a>
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">{r.parentPhone || '—'}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 text-xs">{r.heardAbout}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                        r.experienceCamp === 'Yes, definitely!'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                          : r.experienceCamp === 'Maybe / Tell me more'
                          ? 'bg-yellow-100 dark:bg-yellow-950/60 text-yellow-700 dark:text-yellow-400'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-500'
                      }`}>
                        {r.experienceCamp === 'Yes, definitely!' ? 'Yes' : r.experienceCamp === 'Maybe / Tell me more' ? 'Maybe' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 dark:text-slate-500 text-xs whitespace-nowrap">{formatDate(r.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filtered.length > 0 && (
        <p className="mt-3 text-xs text-slate-400 text-right">
          Showing {filtered.length} of {rows.length} submission{rows.length !== 1 ? 's' : ''}
        </p>
      )}

      {/* Mass Email Modal */}
      {emailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center">
                  <Send size={15} className="text-yellow-500" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Send Mass Email</h3>
                  <p className="text-[11px] text-slate-400">
                    {campFilter === 'all'
                      ? `Will send to all ${rows.length} parent email${rows.length !== 1 ? 's' : ''}`
                      : `Will send to ${rows.filter(r => r.experienceCamp === campFilter).length} filtered email${rows.filter(r => r.experienceCamp === campFilter).length !== 1 ? 's' : ''}`}
                  </p>
                </div>
              </div>
              <button onClick={() => { setEmailModal(false); setSendResult(null); }} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition">
                <X size={15} className="text-slate-400" />
              </button>
            </div>

            {/* Modal body */}
            <div className="px-6 py-5 space-y-4">
              {sendResult?.success ? (
                <div className="text-center py-4 space-y-3">
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60">
                    <Send size={22} className="text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Emails sent!</p>
                  <p className="text-xs text-slate-500">Successfully sent to {sendResult.count} recipient{sendResult.count !== 1 ? 's' : ''}.</p>
                  <button
                    onClick={() => { setEmailModal(false); setSendResult(null); }}
                    className="mt-2 px-6 py-2.5 rounded-xl bg-yellow-500 text-slate-950 font-black uppercase tracking-wide text-xs hover:bg-yellow-400 transition"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-1.5">
                      Subject<span className="text-yellow-500 ml-0.5">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. PBHS JROTC Summer Enrollment Now Open!"
                      value={emailSubject}
                      onChange={e => setEmailSubject(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-transparent px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-1.5">
                      Message<span className="text-yellow-500 ml-0.5">*</span>
                    </label>
                    <textarea
                      rows={6}
                      placeholder="Write your message here. Each parent will receive this email individually."
                      value={emailBody}
                      onChange={e => setEmailBody(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-transparent px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition resize-none"
                    />
                  </div>

                  {sendResult?.error && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40 px-4 py-3">
                      <p className="text-xs text-red-600 dark:text-red-400">{sendResult.error}</p>
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-1">
                    <button
                      onClick={() => { setEmailModal(false); setSendResult(null); }}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSendEmail}
                      disabled={sending}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black uppercase tracking-wide text-xs disabled:opacity-60 disabled:cursor-not-allowed transition"
                    >
                      {sending ? (
                        <>
                          <div className="w-3 h-3 border border-slate-950 border-t-transparent rounded-full animate-spin" />
                          Sending…
                        </>
                      ) : (
                        <>
                          <Send size={12} />
                          Send Emails
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
