import {
  Activity,
  ArrowRight,
  Cpu,
  GitBranch,
  KeyRound,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PROVIDER_CATALOG } from '../types/inference';

import type { DocsSubTab } from './DocsView';

export type NavTargetTab =
  | 'index'
  | 'presentation'
  | 'playground'
  | 'emoja'
  | 'providers'
  | 'integrate'
  | 'docs'
  | 'sessions'
  | 'oauth';

interface IndexViewProps {
  onNavigate: (tab: NavTargetTab, docsSubTab?: DocsSubTab) => void;
  activeProviderName: string;
  sessionCount: number;
}

const ARCHITECTURE_STEPS = [
  {
    num: '01',
    title: 'Unified Multi-Provider Routing',
    summary:
      'Execute prompts directly against Google Gemini, FreeLLMAPI gateways, OpenRouter free-tier models, OpenAI, Anthropic, Groq, Cerebras, or local Ollama — or chain them into deterministic failover and side-by-side comparison grids.',
  },
  {
    num: '02',
    title: 'Context-Fenced Cognitive Profiles',
    summary:
      'Switch between Inner Engineering (30-second trigger interruption), SatyaSandha (trauma-informed support with helpline escalation), and Standard Engine with customizable system prompts and knowledge bases.',
  },
  {
    num: '03',
    title: 'Emoja Reflection Layer',
    summary:
      'A strict text-only mirror (`SUNO → DRISHTI → MUDRA / RANG / BINDU / KATHA → SETU`) that translates phrasing into OKLCH color tokens, emoji mini-narratives, and Shatkona axis balances while vetoing aesthetics during acute distress.',
  },
  {
    num: '04',
    title: 'OpenAI-Compatible Gateway & Provider OAuth',
    summary:
      'Expose Sadhguru at `/api/v1/chat/completions` for external SDKs, encrypt provider credentials locally with WebCrypto AES-256-GCM, and provision OpenRouter keys directly via OAuth PKCE.',
  },
];

const APPLICATIONS = [
  {
    domain: 'Student & Campus Support Systems',
    title: 'Trauma-Informed First Response & Crisis Boundary',
    detail:
      'SatyaSandha and Emoja isolate crisis language before aesthetic or generative layers run, surfacing local campus contacts and verified crisis helplines with zero card or trace retention.',
    metric: '0ms local crisis gate',
    target: 'emoja' as NavTargetTab,
    cta: 'Open Emoja Layer',
  },
  {
    domain: 'Production AI Engineering',
    title: 'Zero-Downtime Provider Failover & Free-Tier Aggregation',
    detail:
      'Combine FreeLLMAPI local gateways (`auto` routing), OpenRouter `$0/$0` models, Groq, and Gemini 4 into resilient inference chains with per-hop latency and `x-routed-via` telemetry.',
    metric: `${PROVIDER_CATALOG.length} integrated providers`,
    target: 'providers' as NavTargetTab,
    cta: 'Configure Providers',
  },
  {
    domain: 'Reflective Journaling & Clarity',
    title: 'Non-Diagnostic Trigger Interruption',
    detail:
      'Measure emotional intensity before and after a single 30-second reframing turn, or inspect how words map across Ground/Aspire, Hold/Release, and See/Feel axes without clinical labels.',
    metric: '1–10 intensity tracking',
    target: 'playground' as NavTargetTab,
    cta: 'Launch Playground',
  },
  {
    domain: 'Developer Tooling & Agents',
    title: 'Drop-In Gateway Integration',
    detail:
      'Point any OpenAI Python, Node, or cURL client at Sadhguru using model aliases like `sadhguru/auto` or `openrouter:<model>` to swap backends without changing application code.',
    metric: 'OpenAI v1 schema',
    target: 'integrate' as NavTargetTab,
    cta: 'View API Integration',
  },
];

export function IndexView({ onNavigate, activeProviderName, sessionCount }: IndexViewProps) {
  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Proposition Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end border-b border-slate-200 dark:border-slate-800 pb-10">
        <div className="lg:col-span-8 space-y-5">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400 tracking-wide uppercase">
            Sadhguru Inference Engine · Overview & Applications
          </div>
          <h1
            className="font-display font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-[1.08]"
            style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)' }}
          >
            Deterministic multi-provider inference with a human-safe reflection layer.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            Sadhguru unifies cloud and local LLM gateways behind one routing engine, pairing direct,
            failover, and comparative execution with cognitive guidance workflows and the non-diagnostic
            Emoja mirror.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              Open Inference Playground
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('emoja')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Try Emoja Mirror
            </button>
            <button
              type="button"
              onClick={() => onNavigate('presentation')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Animated Presentation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('oauth')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              OAuth Login
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-5 space-y-4">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2.5">
            Active Engine Snapshot
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Primary Provider</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{activeProviderName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Supported Backends</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                {PROVIDER_CATALOG.length} providers
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Routing Topologies</span>
              <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                Direct · Failover · Compare
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Logged Sessions</span>
              <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                {sessionCount}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* How the Inference Engine Works */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              How Sadhguru Inference Works
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Four layered stages isolate safety checks, provider transport, and reflective presentation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ARCHITECTURE_STEPS.map((step) => (
            <div
              key={step.num}
              className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/40 p-5 space-y-2.5"
            >
              <div className="flex items-baseline gap-3">
                <span className="font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
                  {step.num}
                </span>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {step.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Possible Applications */}
      <section className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Possible Applications
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Practical deployments spanning resilient API routing, personal clarity, and safe reflection.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {APPLICATIONS.map((app) => (
            <div
              key={app.title}
              className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-700 dark:text-amber-400">
                    {app.domain}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {app.metric}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {app.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {app.detail}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(app.target)}
                  className="text-xs font-medium text-slate-900 dark:text-slate-100 hover:text-amber-600 dark:hover:text-amber-400 flex items-center gap-1.5 transition-colors"
                >
                  {app.cta}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Access & Security Model */}
      <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <GitBranch className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>SSRF-Hardened Server Proxy</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Hosted providers validate host allowlists, enforce HTTPS, and block loopback or private IP resolution while local gateways run browser-direct.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Provider API OAuth & Vault</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Provision OpenRouter keys via OAuth PKCE or connect custom OAuth endpoints in a popup bridge; all credentials stay encrypted in AES-256-GCM.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Safety-First Veto Checks</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Emoja enforces non-diagnostic phrasing (`T6`), Kundalini rung caps (`T4`), and immediate `/drop` deletion across browser storage (`T8`).
          </p>
        </div>
      </section>

      {/* Technical Documentation & Setup Directory */}
      <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Architecture Specs, UML & Setup
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Inspect the Software Requirements Specification (SRS), component/sequence UML diagrams, and installation steps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('docs', 'srs')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            SRS Page
          </button>
          <button
            type="button"
            onClick={() => onNavigate('docs', 'uml')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            UML Diagrams
          </button>
          <button
            type="button"
            onClick={() => onNavigate('docs', 'setup')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Install & Config
          </button>
          <button
            type="button"
            onClick={() => onNavigate('integrate')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            API SDKs
          </button>
        </div>
      </section>

      {/* Quiet Module Directory Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            Sadhguru Inference Engine
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Emoja Layer
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            {PROVIDER_CATALOG.length} AI Providers
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            OpenAI `/v1` Gateway
          </span>
        </div>
        <span>Local-first encrypted credential storage</span>
      </footer>
    </div>
  );
}
