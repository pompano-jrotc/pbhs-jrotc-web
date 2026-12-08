// src/pages/OpenHouseInterest.jsx
//
// Public interest form for Open House — no login required.
// Collects parent/student info and writes directly to Firestore.

import React, { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { CheckCircle, ChevronDown } from 'lucide-react';

const HEARD_OPTIONS = [
  'Open House Event',
  'Friend or Family',
  'Teacher or Counselor',
  'Social Media',
  'School Website',
  'Flyer',
  'Other',
];

const GRADE_OPTIONS = ['8th Grade (entering 9th)', '7th Grade (entering 8th)', 'Other / Not Sure'];
const CAMP_OPTIONS = ['Yes, definitely!', 'Maybe / Tell me more', 'Not right now'];

const Field = ({ label, required, children }) => (
  <div className="space-y-1.5">
    <label className="block text-xs font-black uppercase tracking-widest text-slate-400">
      {label}{required && <span className="text-yellow-500 ml-0.5">*</span>}
    </label>
    {children}
  </div>
);

const Input = (props) => (
  <input
    {...props}
    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition"
  />
);

const Select = ({ value, onChange, options, placeholder }) => (
  <div className="relative">
    <select
      value={value}
      onChange={onChange}
      className="w-full appearance-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition pr-10"
      style={{ colorScheme: 'dark' }}
    >
      <option value="" disabled className="bg-slate-900 text-slate-400">{placeholder}</option>
      {options.map(o => (
        <option key={o} value={o} className="bg-slate-900 text-white">{o}</option>
      ))}
    </select>
    <ChevronDown size={14} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500" />
  </div>
);

export default function OpenHouseInterest() {
  const [form, setForm] = useState({
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    studentFirstName: '',
    studentLastName: '',
    currentGrade: '',
    heardAbout: '',
    experienceCamp: '',
    comments: '',
  });
  const [agreed, setAgreed] = useState({ tos: false, marketing: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const required = ['parentName', 'parentEmail', 'studentFirstName', 'studentLastName', 'currentGrade', 'heardAbout', 'experienceCamp'];
    for (const f of required) {
      if (!form[f].trim()) {
        setError('Please fill in all required fields.');
        return;
      }
    }

    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(form.parentEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!agreed.tos) {
      setError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }
    if (!agreed.marketing) {
      setError('Please confirm you consent to receiving email updates.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'prospectiveInterest'), {
        parentName: form.parentName.trim(),
        parentEmail: form.parentEmail.trim().toLowerCase(),
        parentPhone: form.parentPhone.trim(),
        studentFirstName: form.studentFirstName.trim(),
        studentLastName: form.studentLastName.trim(),
        currentGrade: form.currentGrade,
        heardAbout: form.heardAbout,
        experienceCamp: form.experienceCamp,
        comments: form.comments.trim(),
        agreedToTos: true,
        agreedToMarketing: true,
        submittedAt: serverTimestamp(),
        source: 'open-house-2026',
      });
      setSubmitted(true);
    } catch (err) {
      console.error('Interest form submission failed:', err);
      setError('Something went wrong. Please try again or find a staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm text-center space-y-6">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-yellow-500/10 border border-yellow-500/20">
            <CheckCircle size={36} className="text-yellow-500" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black uppercase italic tracking-tight text-white">You&apos;re on the list!</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Thanks, <strong className="text-white">{form.parentName.split(' ')[0]}</strong>! We&apos;ve received your interest form for <strong className="text-white">{form.studentFirstName}</strong>. We&apos;ll be in touch when enrollment opens.
            </p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-white/5 p-5 text-left space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">What&apos;s next</p>
            <p className="text-xs text-slate-300 leading-relaxed">🗓 &nbsp;We&apos;ll send enrollment information to <strong className="text-white">{form.parentEmail}</strong> over the summer.</p>
            <p className="text-xs text-slate-300 leading-relaxed mt-2">📸 &nbsp;Follow us on social media for updates and highlights.</p>
          </div>
          <p className="text-[10px] text-slate-600">PBHS Tornado Battalion · Army JROTC</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-white/5 px-6 py-5 text-center">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-yellow-500 mb-1">PBHS Army JROTC</p>
        <h1 className="text-xl font-black uppercase italic tracking-tight text-white leading-tight">
          Tornado Battalion
        </h1>
        <p className="text-xs text-slate-400 mt-1">Open House Interest Form</p>
      </div>

      {/* Form */}
      <div className="flex-1 flex flex-col items-center px-4 py-8">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-white/5 bg-slate-900/60 p-5 space-y-1.5">
            <p className="text-xs font-bold text-white">Interested in JROTC?</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Fill out this form and we&apos;ll reach out when enrollment opens. It only takes a minute — no commitment required.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Student info */}
            <div className="space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Student Information</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="First Name" required>
                  <Input
                    type="text"
                    placeholder="First"
                    value={form.studentFirstName}
                    onChange={set('studentFirstName')}
                    autoComplete="given-name"
                  />
                </Field>
                <Field label="Last Name" required>
                  <Input
                    type="text"
                    placeholder="Last"
                    value={form.studentLastName}
                    onChange={set('studentLastName')}
                    autoComplete="family-name"
                  />
                </Field>
              </div>
              <Field label="Current Grade (this school year)" required>
                <Select
                  value={form.currentGrade}
                  onChange={set('currentGrade')}
                  options={GRADE_OPTIONS}
                  placeholder="Select grade…"
                />
              </Field>
            </div>

            {/* Parent info */}
            <div className="space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Parent / Guardian Information</p>
              <Field label="Full Name" required>
                <Input
                  type="text"
                  placeholder="Your full name"
                  value={form.parentName}
                  onChange={set('parentName')}
                  autoComplete="name"
                />
              </Field>
              <Field label="Email Address" required>
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={form.parentEmail}
                  onChange={set('parentEmail')}
                  autoComplete="email"
                  inputMode="email"
                />
              </Field>
              <Field label="Phone Number">
                <Input
                  type="tel"
                  placeholder="(optional)"
                  value={form.parentPhone}
                  onChange={set('parentPhone')}
                  autoComplete="tel"
                  inputMode="tel"
                />
              </Field>
            </div>

            {/* How they heard */}
            <Field label="How did you hear about JROTC?" required>
              <Select
                value={form.heardAbout}
                onChange={set('heardAbout')}
                options={HEARD_OPTIONS}
                placeholder="Select one…"
              />
            </Field>

            {/* Experience camp */}
            <div className="space-y-2">
              <Field label="Interested in JROTC Experience Camp?" required>
                <Select
                  value={form.experienceCamp}
                  onChange={set('experienceCamp')}
                  options={CAMP_OPTIONS}
                  placeholder="Select one…"
                />
              </Field>
              <p className="text-[11px] text-slate-500 leading-relaxed px-1">
                Experience Camp is a summer day camp for incoming freshmen to get a taste of JROTC before the school year starts.
              </p>
            </div>

            {/* Comments */}
            <Field label="Questions or Comments">
              <textarea
                rows={3}
                placeholder="Anything else you'd like us to know? (optional)"
                value={form.comments}
                onChange={set('comments')}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition resize-none"
              />
            </Field>

            {/* Consent checkboxes */}
            <div className="space-y-3 rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Agreements</p>

              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="relative mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={agreed.tos}
                    onChange={e => setAgreed(a => ({ ...a, tos: e.target.checked }))}
                  />
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${agreed.tos ? 'bg-yellow-500 border-yellow-500' : 'border-white/20 bg-white/5 group-hover:border-yellow-500/40'}`}>
                    {agreed.tos && (
                      <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                        <path d="M1 4L4 7L10 1" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                </div>
                <span className="text-xs text-slate-400 leading-relaxed">
                  I agree to the PBHS JROTC{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-yellow-500 underline underline-offset-2 hover:text-yellow-400">Terms of Service</a>
                  {' '}and{' '}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-yellow-500 underline underline-offset-2 hover:text-yellow-400">Privacy Policy</a>.
                  <span className="text-yellow-500 ml-0.5">*</span>
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="relative mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={agreed.marketing}
                    onChange={e => setAgreed(a => ({ ...a, marketing: e.target.checked }))}
                  />
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${agreed.marketing ? 'bg-yellow-500 border-yellow-500' : 'border-white/20 bg-white/5 group-hover:border-yellow-500/40'}`}>
                    {agreed.marketing && (
                      <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                        <path d="M1 4L4 7L10 1" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                </div>
                <span className="text-xs text-slate-400 leading-relaxed">
                  I consent to receiving emails from PBHS JROTC about enrollment, events, and program updates. You may unsubscribe at any time.
                  <span className="text-yellow-500 ml-0.5">*</span>
                </span>
              </label>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3">
                <p className="text-xs text-red-400">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-yellow-500 text-slate-950 font-black uppercase tracking-wider text-sm py-4 hover:bg-yellow-400 active:bg-yellow-600 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              {submitting ? 'Submitting…' : 'Submit Interest Form'}
            </button>

            <p className="text-center text-[10px] text-slate-600 leading-relaxed">
              Your information is kept private and used only by PBHS JROTC staff. We will never sell or share it.
            </p>
          </form>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-white/5 bg-slate-900/60 py-5 px-6 text-center">
        <p className="text-[10px] text-slate-600">Pompano Beach High School Army JROTC · Tornado Battalion</p>
        <p className="text-[10px] text-slate-700 mt-0.5">600 NE 13th Ave, Pompano Beach, FL 33060</p>
      </div>
    </div>
  );
}
