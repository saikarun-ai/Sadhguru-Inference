import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  KeyRound,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { KUNDALINI_LADDER } from '../emoja/agents';
import { PROVIDER_CATALOG } from '../types/inference';
import type { NavTargetTab } from './IndexView';
import type { DocsSubTab } from './DocsView';

interface PresentationViewProps {
  onNavigate: (tab: NavTargetTab, docsSubTab?: DocsSubTab) => void;
  activeProviderName: string;
  sessionCount: number;
}

const SLIDE_DURATION_MS = 7500;

const SLIDE_META = [
  { id: 'thesis', num: '01', title: 'Thesis' },
  { id: 'architecture', num: '02', title: 'Architecture' },
  { id: 'routing', num: '03', title: 'Routing Modes' },
  { id: 'workflows', num: '04', title: 'Cognitive Modes' },
  { id: 'emoja', num: '05', title: 'Emoja Mirror' },
  { id: 'security', num: '06', title: 'Security & OAuth' },
  { id: 'launch', num: '07', title: 'Applications' },
] as const;

export function PresentationView({
  onNavigate,
  activeProviderName,
  sessionCount,
}: PresentationViewProps) {
  const [slideIdx, setSlideIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [expandedStage, setExpandedStage] = useState<boolean>(false);
  const [routingDemo, setRoutingDemo] = useState<'direct' | 'failover' | 'compare'>('failover');
  const [emojaVetoPreview, setEmojaVetoPreview] = useState<boolean>(false);

  const totalSlides = SLIDE_META.length;

  const nextSlide = useCallback(() => {
    setSlideIdx((idx) => (idx + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setSlideIdx((idx) => (idx - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Auto-advance timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(nextSlide, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, nextSlide]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevSlide();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'Escape' && expandedStage) {
        setExpandedStage(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextSlide, prevSlide, expandedStage]);

  return (
    <div
      className={
        expandedStage
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#0c0f14] p-4 sm:p-8 flex flex-col justify-between overflow-y-auto'
          : 'max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5'
      }
    >
      {/* Top Deck Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
            Slide {String(slideIdx + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
          </span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-medium text-slate-800 dark:text-slate-200">
            {SLIDE_META[slideIdx].title}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => {
              setSlideIdx(0);
              setIsPlaying(true);
            }}
            aria-label="Restart presentation"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setExpandedStage((e) => !e)}
            aria-label={expandedStage ? 'Exit full viewport presentation' : 'Expand presentation stage'}
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {expandedStage ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Main Slide Canvas */}
      <div className="relative border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900/60 overflow-hidden min-h-[460px] flex flex-col justify-between">
        {/* Auto-play progress line */}
        <div className="h-0.5 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          {isPlaying ? (
            <motion.div
              key={`progress-${slideIdx}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: SLIDE_DURATION_MS / 1000, ease: 'linear' }}
              style={{ transformOrigin: '0% 50%' }}
              className="h-full bg-amber-600"
            />
          ) : (
            <div
              className="h-full bg-amber-600 transition-all"
              style={{ width: `${((slideIdx + 1) / totalSlides) * 100}%` }}
            />
          )}
        </div>

        <div className="flex-1 p-6 sm:p-10 flex items-center">
          <AnimatePresence mode="wait">
            {/* SLIDE 1: THESIS */}
            {slideIdx === 0 && (
              <motion.div
                key="slide-0"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-8 space-y-5">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.1 }}
                    className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider"
                  >
                    01 · Project Overview
                  </motion.div>
                  <motion.h2
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.16 }}
                    className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08]"
                  >
                    Sadhguru Inference Engine & Emoja Reflection Layer
                  </motion.h2>
                  <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.24 }}
                    className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl"
                  >
                    One deterministic routing engine bridging cloud LLMs, free-tier gateways, and local
                    inference — paired with trauma-informed cognitive workflows and a non-diagnostic
                    symbolic mirror.
                  </motion.p>
                </div>

                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.28 }}
                  className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950/70 p-5 space-y-3 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                    Live System Footprint
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Integrated Backends</span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {PROVIDER_CATALOG.length} providers
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Active Primary</span>
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      {activeProviderName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Emoja Safety Checks</span>
                    <span className="font-mono-tabular font-semibold text-emerald-600 dark:text-emerald-400">
                      T1–T8 verified
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Logged Sessions</span>
                    <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                      {sessionCount}
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* SLIDE 2: ARCHITECTURE */}
            {slideIdx === 1 && (
              <motion.div
                key="slide-1"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-6"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    02 · Hybrid Transport Architecture
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                    Two cleanly separated execution paths
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {[
                    {
                      tag: 'Layer 1 · Browser Client',
                      title: 'React SPA + AES-256-GCM Vault',
                      desc: 'Runs prompt fencing, Emoja SUNO→SETU logic, intensity scoring, and browser-direct calls to localhost FreeLLMAPI (:3001) and Ollama (:11434).',
                      delay: 0.1,
                    },
                    {
                      tag: 'Layer 2 · Express Gateway (:3000)',
                      title: 'SSRF-Guarded Proxy & /v1 API',
                      desc: 'Enforces HTTPS, host allowlists, and DNS private-IP checks for hosted providers while exposing OpenAI-compatible /api/v1/chat/completions.',
                      delay: 0.2,
                    },
                    {
                      tag: 'Layer 3 · Upstream Models',
                      title: 'Gemini 4, OpenRouter & Cloud APIs',
                      desc: 'Server-managed Gemini SDK alongside OpenRouter ($0/$0 + PKCE), Groq, Anthropic, OpenAI, Cerebras, Mistral, DeepSeek, NVIDIA NIM, and xAI.',
                      delay: 0.3,
                    },
                  ].map((card) => (
                    <motion.div
                      key={card.title}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: card.delay }}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5"
                    >
                      <div className="text-xs font-mono-tabular text-amber-600 dark:text-amber-400">
                        {card.tag}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {card.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </motion.div>
                  ))}
                </div>

                {/* Animated Packet Bar */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-950 text-xs font-mono-tabular text-slate-300 flex items-center justify-between gap-4 overflow-hidden">
                  <span>SPA Prompt</span>
                  <div className="flex-1 h-px bg-slate-800 relative">
                    <motion.div
                      animate={{ x: ['0%', '100%'] }}
                      transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                      className="w-12 h-1 -top-0.5 bg-amber-500 rounded-full absolute"
                    />
                  </div>
                  <span className="text-amber-400">Express /api/infer</span>
                  <div className="flex-1 h-px bg-slate-800 relative">
                    <motion.div
                      animate={{ x: ['0%', '100%'] }}
                      transition={{ repeat: Infinity, duration: 2.2, delay: 0.5, ease: 'easeInOut' }}
                      className="w-12 h-1 -top-0.5 bg-emerald-400 rounded-full absolute"
                    />
                  </div>
                  <span className="text-emerald-400">Upstream Provider</span>
                </div>
              </motion.div>
            )}

            {/* SLIDE 3: ROUTING MODES */}
            {slideIdx === 2 && (
              <motion.div
                key="slide-2"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-6"
              >
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      03 · Multi-Provider Routing
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                      Three deterministic routing topologies
                    </h2>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {(['direct', 'failover', 'compare'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setRoutingDemo(m)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                          routingDemo === m
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-slate-50/70 dark:bg-slate-950/60 space-y-5">
                  {routingDemo === 'direct' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-3"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Direct Mode — Single target with full model & parameter control
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Routes straight to your chosen provider (e.g., Gemini 4 Hydrogen or FreeLLMAPI `auto`) and records exact token usage + `x-routed-via` origin.
                      </p>
                      <div className="flex items-center gap-3 font-mono-tabular text-xs pt-2">
                        <span className="px-3 py-2 rounded-lg border border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-300">
                          Prompt
                        </span>
                        <span>→</span>
                        <span className="px-3 py-2 rounded-lg border border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          {activeProviderName}
                        </span>
                      </div>
                    </motion.div>
                  )}

                  {routingDemo === 'failover' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-3"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Failover Chain — Automatic recovery across rate limits or outages
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Tries each configured provider sequentially until one returns a valid completion, logging every hop and latency in telemetry.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs pt-2">
                        <span className="px-3 py-2 rounded-lg border border-red-400/60 text-red-600 dark:text-red-300">
                          1. FreeLLMAPI Local (429)
                        </span>
                        <span>→</span>
                        <motion.span
                          animate={{ scale: [1, 1.04, 1] }}
                          transition={{ repeat: Infinity, duration: 2 }}
                          className="px-3 py-2 rounded-lg border border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        >
                          2. Google Gemini 4 (200 OK · 310ms)
                        </motion.span>
                        <span>→</span>
                        <span className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-400">
                          3. OpenRouter Free (Standby)
                        </span>
                      </div>
                    </motion.div>
                  )}

                  {routingDemo === 'compare' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-3"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Side-by-Side Compare — Parallel benchmark across up to 3 providers
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Dispatches the same prompt concurrently and displays response quality, latency in milliseconds, and `x-routed-via` metadata side by side.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 font-mono-tabular text-xs">
                        {[
                          { name: 'Gemini 4 Hydrogen', ms: '290ms' },
                          { name: 'Groq Llama 3.3 70B', ms: '185ms' },
                          { name: 'OpenRouter Free', ms: '640ms' },
                        ].map((b, i) => (
                          <motion.div
                            key={b.name}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.1 }}
                            className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-white dark:bg-slate-900"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{b.name}</div>
                            <div className="text-emerald-600 dark:text-emerald-400 mt-1">{b.ms}</div>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}

            {/* SLIDE 4: COGNITIVE WORKFLOWS */}
            {slideIdx === 3 && (
              <motion.div
                key="slide-3"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-6"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    04 · Cognitive Guidance Profiles
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                    Structured clarity, never casual filler
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      title: 'Inner Engineering',
                      focus: '30-second trigger interruption',
                      bullets: [
                        'Classifies trigger (outcome, control, image, fatigue)',
                        'Names identification + offers 1 concise reframe',
                        'Guides a 30–60s breath or witness practice',
                        'Logs 1–10 before/after intensity deltas',
                      ],
                    },
                    {
                      title: 'SatyaSandha Wellness',
                      focus: 'Trauma-informed student support',
                      bullets: [
                        'Validates emotion first in calm, plain language',
                        'Strictly one gentle intervention per turn',
                        'Automatic local crisis detection before API call',
                        'Surfaces verified helplines & campus contacts',
                      ],
                    },
                    {
                      title: 'Standard Engine',
                      focus: 'Custom system instruction & parameters',
                      bullets: [
                        'Full temperature & max-token controls',
                        'Editable per-profile knowledge base rules',
                        'Prompt injection isolation via <user_message>',
                        'Speech-to-text & optional voice synthesis',
                      ],
                    },
                  ].map((col, idx) => (
                    <motion.div
                      key={col.title}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 * (idx + 1) }}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/60 dark:bg-slate-950/60 space-y-3"
                    >
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {col.title}
                        </h3>
                        <div className="text-xs text-amber-600 dark:text-amber-400">{col.focus}</div>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                        {col.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* SLIDE 5: EMOJA REFLECTION LAYER */}
            {slideIdx === 4 && (
              <motion.div
                key="slide-4"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-5"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      05 · Emoja Reflection Layer
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                      A mirror, not a mind-reader
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmojaVetoPreview((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {emojaVetoPreview ? 'Show Standard Card' : 'Simulate Distress Veto (T2)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-5 space-y-2.5 text-xs">
                    {[
                      { agent: '1. SUNO', role: 'Sole reader of verbatim text; computes cluster & distress.' },
                      { agent: '2. DRISHTI', role: 'Checks consent, Shatkona axes, rung cap & vetoes aesthetics if distress >= 0.75.' },
                      { agent: '3. MUDRA / RANG / BINDU', role: 'Generates 3–5 emojis, OKLCH WCAG-checked hex palette, and pattern.' },
                      { agent: '4. SETU', role: 'Speaks one plain non-diagnostic sentence ("This reads as...").' },
                    ].map((row, idx) => (
                      <motion.div
                        key={row.agent}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.09 }}
                        className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/70 dark:bg-slate-950/60"
                      >
                        <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                          {row.agent}
                        </div>
                        <div className="text-slate-600 dark:text-slate-400 mt-0.5">{row.role}</div>
                      </motion.div>
                    ))}
                  </div>

                  <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-950/70 space-y-4">
                    <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-500">
                      <span>Emoja Card Preview</span>
                      <span>kundalini_max: {emojaVetoPreview ? 'feel' : 'will'}</span>
                    </div>
                    <p className="font-display text-lg text-slate-900 dark:text-slate-100">
                      {emojaVetoPreview
                        ? '“This reads as overwhelmed, mostly feeling, little seeing.”'
                        : '“This reads as sad, mostly feeling, little seeing.”'}
                    </p>

                    {emojaVetoPreview ? (
                      <div className="border border-amber-300 dark:border-amber-900/60 rounded-lg p-3 text-xs text-amber-800 dark:text-amber-300">
                        DRISHTI Veto Active: Colour palette, emojis, and pattern suppressed so acute pain stays plain and gentle.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="tracking-widest text-xl">🌧️ 💧 🫂 🌱</span>
                          <span className="text-xs text-slate-500">anchor: 💧</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {['#005d94', '#4f9ee4', '#004d58', '#f8ece0'].map((hex) => (
                            <div key={hex} className="space-y-1">
                              <div className="h-7 rounded" style={{ backgroundColor: hex }} />
                              <div className="text-[10px] font-mono-tabular text-slate-500">{hex}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                      <span>Ladder:</span>
                      {KUNDALINI_LADDER.map((r, i) => (
                        <span key={r} className={r === 'will' ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                          {r}{i < KUNDALINI_LADDER.length - 1 ? ' →' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 6: SECURITY & OAUTH */}
            {slideIdx === 5 && (
              <motion.div
                key="slide-5"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-6"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    06 · Security, Vault & OAuth 2.0 PKCE
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                    Hardened by default across proxy, storage, and reflection
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      icon: KeyRound,
                      title: 'OAuth 2.0 PKCE Login Screen',
                      text: 'Authorizes OpenRouter or custom OAuth AI gateways directly via popup + /auth/callback postMessage bridge with S256 verifier exchange.',
                    },
                    {
                      icon: ShieldCheck,
                      title: 'WebCrypto AES-256-GCM Vault',
                      text: 'API keys and OAuth Bearer tokens are encrypted locally in the browser with SHA-256 tamper checksums — never logged on the server.',
                    },
                    {
                      icon: Cpu,
                      title: 'SSRF Host & DNS Guard',
                      text: 'Server inference and OAuth exchange endpoints require HTTPS and verify resolved DNS addresses against private RFC-1918 ranges.',
                    },
                    {
                      icon: CheckCircle2,
                      title: '8 Self-Check Safety Invariants (T1–T8)',
                      text: 'Validates SUNO lineage (T1), distress veto (T2), Shatkona skew naming (T3), rung caps (T4), 1-sentence limit (T5), ban regex (T6), crisis zero-trace (T7), and /drop purge (T8).',
                    },
                  ].map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.title}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.08 * (idx + 1) }}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                      >
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <Icon className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                          <span>{item.title}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {item.text}
                        </p>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* SLIDE 7: APPLICATIONS & LAUNCH */}
            {slideIdx === 6 && (
              <motion.div
                key="slide-6"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.35 }}
                className="w-full space-y-6"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    07 · Real-World Applications & Next Steps
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
                    Ready to run, inspect, and integrate
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      title: 'Playground',
                      desc: 'Test Direct, Failover, and Compare inference live.',
                      action: () => onNavigate('playground'),
                    },
                    {
                      title: 'Emoja Mirror',
                      desc: 'Explore reflection cards, slash commands, and T1–T8.',
                      action: () => onNavigate('emoja'),
                    },
                    {
                      title: 'SRS, UML & Setup',
                      desc: 'Review system specs, sequence diagrams, and setup.',
                      action: () => onNavigate('docs', 'srs'),
                    },
                    {
                      title: 'OAuth Login',
                      desc: 'Connect OpenRouter or custom OAuth 2.0 PKCE providers.',
                      action: () => onNavigate('oauth'),
                    },
                  ].map((dest, idx) => (
                    <motion.button
                      key={dest.title}
                      type="button"
                      onClick={dest.action}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 * (idx + 1) }}
                      className="text-left border border-slate-200 dark:border-slate-800 hover:border-amber-500 rounded-xl p-5 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-4 transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                          <span>{dest.title}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {dest.desc}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        Open <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Slide Controls & Chapter Strip */}
        <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/80 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {SLIDE_META.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSlideIdx(idx);
                  setIsPlaying(false);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular transition-colors whitespace-nowrap shrink-0 ${
                  idx === slideIdx
                    ? 'bg-amber-600 text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {s.num} {s.title}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Prev
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium flex items-center gap-1 transition-colors"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <span>Keyboard: ← / → to navigate slides · Space to play/pause</span>
        <span>Sadhguru + Emoja Interactive Deck</span>
      </div>
    </div>
  );
}
