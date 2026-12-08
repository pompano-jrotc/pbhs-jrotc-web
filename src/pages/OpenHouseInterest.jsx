// src/pages/OpenHouseInterest.jsx
//
// Public interest form for Open House — no login required.
// Multi-step conversational flow; creates a Firestore doc on step 1
// and updates it on every subsequent step so partial submissions
// are captured even if the visitor leaves early.

import React, { useState, useEffect, useRef } from 'react';
import { collection, addDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { CheckCircle, ChevronLeft } from 'lucide-react';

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
const CAMP_OPTIONS  = ['Yes, definitely!', 'Maybe / Tell me more', 'Not right now'];

const STEPS = [
  {
    key: 'studentFirstName',
    type: 'text',
    question: () => "What's the student's first name?",
    placeholder: 'First name',
    autoComplete: 'given-name',
  },
  {
    key: 'studentLastName',
    type: 'text',
    question: (d) => `And ${d.studentFirstName}'s last name?`,
    placeholder: 'Last name',
    autoComplete: 'family-name',
  },
  {
    key: 'currentGrade',
    type: 'choice',
    question: (d) => `What grade is ${d.studentFirstName} in this school year?`,
    options: GRADE_OPTIONS,
  },
  {
    key: 'experienceCamp',
    type: 'choice',
    question: (d) => `Is ${d.studentFirstName} interested in JROTC Experience Camp?`,
    subtitle: 'A free summer day camp for incoming freshmen to get a taste of JROTC before the school year starts.',
    options: CAMP_OPTIONS,
  },
  {
    key: 'parentName',
    type: 'text',
    question: (d) => `Great! What's your name, ${d.studentFirstName}'s parent or guardian?`,
    placeholder: 'Your full name',
    autoComplete: 'name',
  },
  {
    key: 'parentEmail',
    type: 'email',
    question: (d) => `Where should we send enrollment info for ${d.studentFirstName}?`,
    subtitle: "We'll reach out when enrollment opens. No spam.",
    placeholder: 'your@email.com',
    autoComplete: 'email',
    inputMode: 'email',
  },
  {
    key: 'heardAbout',
    type: 'multiChoice',
    question: () => 'How did you hear about JROTC?',
    subtitle: 'Select all that apply.',
    options: HEARD_OPTIONS,
  },
  {
    key: 'comments',
    type: 'textarea',
    question: (d) => `Any questions for us about ${d.studentFirstName}?`,
    subtitle: 'Optional — tap Skip to finish.',
    placeholder: "What would you like to know?",
    optional: true,
  },
  {
    key: '_consent',
    type: 'consent',
    question: () => "Almost done!",
    subtitle: "Just two quick confirmations and you're all set.",
  },
];

export default function OpenHouseInterest() {
  const [stepIdx, setStepIdx]   = useState(0);
  const [data, setData]         = useState({});
  const [inputVal, setInputVal] = useState('');
  const [agreed, setAgreed]     = useState({ tos: false, marketing: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [error, setError]           = useState('');

  // useRef so we always have the latest DocumentReference in closures
  // without stale state issues between async createDoc and the next step.
  const docRefObj = useRef(null);
  const inputRef  = useRef(null);

  const step     = STEPS[stepIdx];
  const q        = typeof step.question  === 'function' ? step.question(data)  : step.question;
  const sub      = typeof step.subtitle  === 'function' ? step.subtitle(data)  : (step.subtitle || null);
  const progress = (stepIdx / STEPS.length) * 100;

  useEffect(() => {
    setError('');
    if (step.type !== 'choice' && step.type !== 'consent') {
      setInputVal(data[step.key] || '');
    }
    const t = setTimeout(() => inputRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [stepIdx]);

  // ── Firestore helpers ────────────────────────────────────────────────────

  const createDoc = async (firstName) => {
    try {
      const ref = await addDoc(collection(db, 'prospectiveInterest'), {
        studentFirstName: firstName,
        submittedAt: serverTimestamp(),
        source: 'open-house-2026',
        completed: false,
      });
      docRefObj.current = ref;
    } catch (err) {
      console.error('Failed to create prospect doc:', err);
    }
  };

  const saveField = async (key, value) => {
    if (!docRefObj.current) return;
    try {
      await updateDoc(docRefObj.current, { [key]: value });
    } catch (err) {
      console.error(`Failed to save ${key}:`, err);
    }
  };

  // ── Navigation ───────────────────────────────────────────────────────────

  const advance = async (key, value) => {
    if (!step.optional && step.type !== 'consent') {
      const v = typeof value === 'string' ? value.trim() : value;
      if (!v) { setError('Please answer this question to continue.'); return; }
      if (key === 'parentEmail' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
        setError('Please enter a valid email address.');
        return;
      }
    }

    const val     = typeof value === 'string' ? value.trim() : value;
    const updated = { ...data, [key]: val };
    setData(updated);
    setError('');

    if (key === 'studentFirstName') {
      createDoc(val); // fire-and-forget; docRefObj.current set when it resolves
    } else {
      saveField(key, val);
    }

    setStepIdx(i => i + 1);
  };

  const goBack = () => { setError(''); setStepIdx(i => Math.max(0, i - 1)); };
  const skip   = () => { setError(''); setStepIdx(i => i + 1); };

  const handleConsent = async () => {
    if (!agreed.tos)       { setError('Please agree to the Terms of Service and Privacy Policy.'); return; }
    if (!agreed.marketing) { setError('Please confirm you consent to receiving email updates.'); return; }

    setSubmitting(true);
    try {
      if (docRefObj.current) {
        await updateDoc(docRefObj.current, {
          ...data,
          agreedToTos: true,
          agreedToMarketing: true,
          completed: true,
        });
      } else {
        // Fallback: doc creation failed on step 1 — submit everything now.
        await addDoc(collection(db, 'prospectiveInterest'), {
          ...data,
          agreedToTos: true,
          agreedToMarketing: true,
          completed: true,
          submittedAt: serverTimestamp(),
          source: 'open-house-2026',
        });
      }
      setSubmitted(true);
    } catch (err) {
      console.error('Failed to submit:', err);
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Success screen ───────────────────────────────────────────────────────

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
              Thanks, <strong className="text-white">{data.parentName?.split(' ')[0]}</strong>! We&apos;ve received your interest form for{' '}
              <strong className="text-white">{data.studentFirstName}</strong>. We&apos;ll be in touch when enrollment opens.
            </p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-white/5 p-5 text-left space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">What&apos;s next</p>
            <p className="text-xs text-slate-300 leading-relaxed">
              🗓 &nbsp;We&apos;ll send enrollment info to <strong className="text-white">{data.parentEmail}</strong> over the summer.
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              📸 &nbsp;Follow us on social media for updates and highlights.
            </p>
          </div>
          <p className="text-[10px] text-slate-600">PBHS Tornado Battalion · Army JROTC</p>
        </div>
      </div>
    );
  }

  // ── Checkbox component ───────────────────────────────────────────────────

  const Checkbox = ({ checked, onChange, children }) => (
    <label className="flex items-start gap-3 cursor-pointer group">
      <div className="relative mt-0.5 shrink-0">
        <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
        <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
          checked ? 'bg-yellow-500 border-yellow-500' : 'border-white/20 bg-white/5 group-hover:border-yellow-500/40'
        }`}>
          {checked && (
            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
              <path d="M1 4L4 7L10 1" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </div>
      </div>
      <span className="text-sm text-slate-400 leading-relaxed">{children}</span>
    </label>
  );

  // ── Form screen ──────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Top bar */}
      <div className="px-5 pt-5 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <button
            onClick={goBack}
            disabled={stepIdx === 0}
            className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-300 disabled:opacity-0 disabled:pointer-events-none transition"
          >
            <ChevronLeft size={14} /> Back
          </button>
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-600">
            {stepIdx + 1} / {STEPS.length}
          </span>
          <div className="w-12" />
        </div>
        <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
          <div
            className="h-full bg-yellow-500 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Question + input */}
      <div className="flex-1 flex flex-col justify-center px-5 pb-10 pt-2">
        <div className="w-full max-w-sm mx-auto space-y-7">

          {/* Question text */}
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500">
              PBHS JROTC — Open House
            </p>
            <h2 className="text-2xl font-black uppercase italic tracking-tight text-white leading-tight">
              {q}
            </h2>
            {sub && <p className="text-sm text-slate-400 leading-relaxed">{sub}</p>}
          </div>

          {/* Text / email / tel */}
          {(step.type === 'text' || step.type === 'email' || step.type === 'tel') && (
            <div className="space-y-3">
              <input
                ref={inputRef}
                type={step.type}
                placeholder={step.placeholder}
                value={inputVal}
                autoComplete={step.autoComplete}
                inputMode={step.inputMode}
                onChange={e => { setInputVal(e.target.value); setError(''); }}
                onKeyDown={e => { if (e.key === 'Enter') advance(step.key, inputVal); }}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-4 text-base text-white placeholder-slate-600 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition"
              />
              {error && <p className="text-xs text-red-400">{error}</p>}
              <div className="flex gap-2">
                {step.optional && (
                  <button onClick={skip} className="flex-1 py-3.5 rounded-xl border border-white/10 text-slate-400 font-bold text-sm hover:border-white/20 transition">
                    Skip
                  </button>
                )}
                <button
                  onClick={() => advance(step.key, inputVal)}
                  className="flex-1 py-3.5 rounded-xl bg-yellow-500 text-slate-950 font-black text-sm uppercase tracking-wider hover:bg-yellow-400 active:bg-yellow-600 transition"
                >
                  Continue →
                </button>
              </div>
            </div>
          )}

          {/* Textarea */}
          {step.type === 'textarea' && (
            <div className="space-y-3">
              <textarea
                ref={inputRef}
                rows={4}
                placeholder={step.placeholder}
                value={inputVal}
                onChange={e => setInputVal(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-white placeholder-slate-600 outline-none focus:border-yellow-500/50 focus:ring-2 focus:ring-yellow-500/20 transition resize-none"
              />
              {error && <p className="text-xs text-red-400">{error}</p>}
              <div className="flex gap-2">
                <button onClick={skip} className="flex-1 py-3.5 rounded-xl border border-white/10 text-slate-400 font-bold text-sm hover:border-white/20 transition">
                  Skip
                </button>
                <button
                  onClick={() => advance(step.key, inputVal)}
                  className="flex-1 py-3.5 rounded-xl bg-yellow-500 text-slate-950 font-black text-sm uppercase tracking-wider hover:bg-yellow-400 active:bg-yellow-600 transition"
                >
                  Continue →
                </button>
              </div>
            </div>
          )}

          {/* Single choice — tap advances immediately */}
          {step.type === 'choice' && (
            <div className="space-y-2.5">
              {step.options.map(opt => (
                <button
                  key={opt}
                  onClick={() => advance(step.key, opt)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border font-semibold text-sm transition-all ${
                    data[step.key] === opt
                      ? 'border-yellow-500 bg-yellow-500/10 text-yellow-400'
                      : 'border-white/10 bg-white/5 text-white hover:border-yellow-500/40 hover:bg-white/[0.08]'
                  }`}
                >
                  {opt}
                </button>
              ))}
              {error && <p className="text-xs text-red-400 pt-1">{error}</p>}
            </div>
          )}

          {/* Multi-select choice — toggle, then Continue */}
          {step.type === 'multiChoice' && (() => {
            const selected = Array.isArray(data[step.key]) ? data[step.key] : [];
            const toggle = (opt) => {
              const next = selected.includes(opt)
                ? selected.filter(x => x !== opt)
                : [...selected, opt];
              setData(d => ({ ...d, [step.key]: next }));
              setError('');
            };
            return (
              <div className="space-y-2.5">
                {step.options.map(opt => {
                  const on = selected.includes(opt);
                  return (
                    <button
                      key={opt}
                      onClick={() => toggle(opt)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border font-semibold text-sm transition-all flex items-center justify-between gap-3 ${
                        on
                          ? 'border-yellow-500 bg-yellow-500/10 text-yellow-400'
                          : 'border-white/10 bg-white/5 text-white hover:border-yellow-500/40 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span>{opt}</span>
                      {on && (
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0">
                          <path d="M2 7L5.5 10.5L12 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </button>
                  );
                })}
                {error && <p className="text-xs text-red-400 pt-1">{error}</p>}
                {selected.length > 0 && (
                  <button
                    onClick={() => advance(step.key, selected)}
                    className="w-full py-3.5 rounded-xl bg-yellow-500 text-slate-950 font-black text-sm uppercase tracking-wider hover:bg-yellow-400 active:bg-yellow-600 transition mt-1"
                  >
                    Continue →
                  </button>
                )}
              </div>
            );
          })()}

          {/* Consent + submit */}
          {step.type === 'consent' && (
            <div className="space-y-5">
              <Checkbox
                checked={agreed.tos}
                onChange={e => { setAgreed(a => ({ ...a, tos: e.target.checked })); setError(''); }}
              >
                I agree to the PBHS JROTC{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-yellow-500 underline underline-offset-2 hover:text-yellow-400">Terms of Service</a>
                {' '}and{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-yellow-500 underline underline-offset-2 hover:text-yellow-400">Privacy Policy</a>.
                <span className="text-yellow-500 ml-0.5">*</span>
              </Checkbox>

              <Checkbox
                checked={agreed.marketing}
                onChange={e => { setAgreed(a => ({ ...a, marketing: e.target.checked })); setError(''); }}
              >
                I consent to receiving emails from PBHS JROTC about enrollment, events, and program updates. You may unsubscribe at any time.
                <span className="text-yellow-500 ml-0.5">*</span>
              </Checkbox>

              {error && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3">
                  <p className="text-xs text-red-400">{error}</p>
                </div>
              )}

              <button
                onClick={handleConsent}
                disabled={submitting}
                className="w-full py-4 rounded-xl bg-yellow-500 text-slate-950 font-black text-sm uppercase tracking-wider hover:bg-yellow-400 active:bg-yellow-600 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                {submitting ? 'Submitting…' : 'Submit Interest Form'}
              </button>

              <p className="text-center text-[10px] text-slate-700 leading-relaxed">
                Your information is kept private and used only by PBHS JROTC staff.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-white/5 py-4 px-5 text-center">
        <p className="text-[10px] text-slate-700">Pompano Beach High School Army JROTC · Tornado Battalion</p>
        <p className="text-[10px] text-slate-800 mt-0.5">600 NE 13th Ave, Pompano Beach, FL 33060</p>
      </div>
    </div>
  );
}
