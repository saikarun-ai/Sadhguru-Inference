import { useEffect, useState } from 'react';
import { Check, Copy, FileText, GitFork, Terminal } from 'lucide-react';
import { isWebCryptoAvailable } from '../lib/cryptoStore';
import { PROVIDER_CATALOG } from '../types/inference';

export type DocsSubTab = 'srs' | 'uml' | 'setup';
type UmlDiagramId = 'architecture' | 'inference-seq' | 'emoja-seq' | 'oauth-seq';

interface DocsViewProps {
  initialTab?: DocsSubTab;
  geminiConfigured: boolean;
  onNotify: (msg: string) => void;
  onOpenOAuthLogin: () => void;
}

const FR_ROWS = [
  {
    id: 'FR-01',
    module: 'Inference Router',
    req: 'Support Direct, Failover Chain, and Side-by-Side Compare (up to 3 providers) routing modes across 15+ providers.',
    priority: 'Must',
  },
  {
    id: 'FR-02',
    module: 'Gateway API',
    req: 'Expose OpenAI-compatible POST /api/v1/chat/completions and GET /api/v1/models supporting sadhguru/auto and provider:model addressing.',
    priority: 'Must',
  },
  {
    id: 'FR-03',
    module: 'Cognitive Profiles',
    req: 'Provide Inner Engineering, SatyaSandha Wellness, and Standard Engine workflows with fenced <user_message> prompt isolation.',
    priority: 'Must',
  },
  {
    id: 'FR-04',
    module: 'Emoja Mirror',
    req: 'Execute text-only SUNO → DRISHTI → MUDRA/RANG/BINDU/KATHA → SETU pipeline producing 3–5 emojis, OKLCH hex palette, pattern, Shatkona scores, and 1 plain sentence.',
    priority: 'Must',
  },
  {
    id: 'FR-05',
    module: 'Crisis Gate',
    req: 'Detect acute self-harm/abuse phrases locally; immediately suppress cards, colors, emojis, and audit logs while surfacing CrisisCard helplines.',
    priority: 'Critical',
  },
  {
    id: 'FR-06',
    module: 'Emoja Commands',
    req: 'Support /card, /save, /drop (immediate local storage purge), /pause, /resume, /ground, /crisis, /mas, /katha, /consent, /help, and /quit.',
    priority: 'Must',
  },
  {
    id: 'FR-07',
    module: 'OAuth PKCE',
    req: 'Provision OpenRouter keys and custom OAuth 2.0 Bearer tokens via popup authorization and /auth/callback postMessage bridge.',
    priority: 'Should',
  },
  {
    id: 'FR-08',
    module: 'Intensity Log',
    req: 'Record before/after 1–10 intensity scores, compute deltas, and render trend sparklines with JSON/CSV telemetry export.',
    priority: 'Should',
  },
];

const NFR_ROWS = [
  {
    id: 'NFR-01',
    category: 'Security / SSRF',
    spec: 'Server proxy validates HTTPS protocol, host allowlists, and DNS resolution to reject loopback and RFC-1918 private IPs.',
  },
  {
    id: 'NFR-02',
    category: 'Key Encryption',
    spec: 'Browser-stored provider keys and OAuth tokens are encrypted at rest with WebCrypto AES-256-GCM (PBKDF2 120k iterations) + SHA-256 integrity checks.',
  },
  {
    id: 'NFR-03',
    category: 'Non-Diagnostic Guard',
    spec: 'SETU outputs pass DIAGNOSTIC_BAN_REGEX filtering ("you are", "diagnos", "disorder", "I sense that"), verified by self-check T6.',
  },
  {
    id: 'NFR-04',
    category: 'Accessibility',
    spec: 'RANG calculates WCAG 2.1 relative luminance contrast ratios across OKLCH palette stops, flagging pairs below 4.5:1.',
  },
  {
    id: 'NFR-05',
    category: 'Timeout Bounds',
    spec: 'Upstream hosted inference calls abort at 45s; model catalog discovery and OAuth token exchanges abort at 15s.',
  },
];

function CopyCodeBlock({
  title,
  code,
  onCopy,
}: {
  title: string;
  code: string;
  onCopy: (label: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopy(title);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onCopy('Clipboard unavailable');
    }
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-950">
      <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 text-xs font-mono-tabular text-slate-200 overflow-x-auto leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

function UmlDiagramCanvas({ active }: { active: UmlDiagramId }) {
  if (active === 'architecture') {
    return (
      <svg viewBox="0 0 880 420" className="w-full h-auto" role="img" aria-label="Sadhguru Component Architecture UML Diagram">
        <rect x="0" y="0" width="880" height="420" rx="12" className="fill-slate-950" />
        {/* Client SPA Box */}
        <rect x="28" y="32" width="260" height="356" rx="10" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
        <text x="48" y="60" className="fill-amber-400 text-[12px] font-semibold">«Client SPA» React + Vite</text>
        <rect x="48" y="80" width="220" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="64" y="108" className="fill-slate-100 text-[12px] font-medium">Playground & Cognitive Router</text>
        <rect x="48" y="142" width="220" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="64" y="170" className="fill-slate-100 text-[12px] font-medium">Emoja (SUNO → DRISHTI → SETU)</text>
        <rect x="48" y="204" width="220" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="64" y="232" className="fill-slate-100 text-[12px] font-medium">OAuth PKCE Popup Client</text>
        <rect x="48" y="266" width="220" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="64" y="294" className="fill-slate-100 text-[12px] font-medium">AES-256-GCM Local Vault</text>
        <text x="48" y="346" className="fill-slate-400 text-[11px]">Direct Local: FreeLLMAPI / Ollama</text>

        {/* Express Gateway Box */}
        <rect x="336" y="32" width="244" height="356" rx="10" className="fill-slate-900 stroke-amber-500/60" strokeWidth="1.5" />
        <text x="356" y="60" className="fill-amber-400 text-[12px] font-semibold">«Server Proxy» Express :3000</text>
        <rect x="356" y="80" width="204" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="370" y="108" className="fill-slate-100 text-[12px]">POST /api/infer & /v1/chat</text>
        <rect x="356" y="142" width="204" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="370" y="170" className="fill-slate-100 text-[12px]">SSRF Guard (HTTPS + DNS)</text>
        <rect x="356" y="204" width="204" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="370" y="232" className="fill-slate-100 text-[12px]">GET /auth/callback Bridge</text>
        <rect x="356" y="266" width="204" height="48" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="370" y="294" className="fill-slate-100 text-[12px]">POST /api/oauth/*/exchange</text>
        <text x="356" y="346" className="fill-slate-400 text-[11px]">Server Secret: GEMINI_API_KEY</text>

        {/* External Providers */}
        <rect x="628" y="32" width="224" height="356" rx="10" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
        <text x="648" y="60" className="fill-emerald-400 text-[12px] font-semibold">«External APIs» Backends</text>
        <rect x="648" y="80" width="184" height="54" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="664" y="104" className="fill-slate-100 text-[12px]">Google Gemini SDK</text>
        <text x="664" y="122" className="fill-slate-400 text-[10px]">gemini-4-hydrogen / neon</text>
        <rect x="648" y="148" width="184" height="54" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="664" y="172" className="fill-slate-100 text-[12px]">OpenRouter / OAuth Gateways</text>
        <text x="664" y="190" className="fill-slate-400 text-[10px]">PKCE Key + $0/$0 Models</text>
        <rect x="648" y="216" width="184" height="54" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="664" y="240" className="fill-slate-100 text-[12px]">Cloud OpenAI / Anthropic</text>
        <text x="664" y="258" className="fill-slate-400 text-[10px]">Groq · Cerebras · DeepSeek</text>
        <rect x="648" y="284" width="184" height="54" rx="6" className="fill-slate-800 stroke-slate-600" />
        <text x="664" y="308" className="fill-slate-100 text-[12px]">Local FreeLLMAPI / Ollama</text>
        <text x="664" y="326" className="fill-slate-400 text-[10px]">Browser-Direct HTTP :3001</text>

        {/* Arrows */}
        <line x1="288" y1="104" x2="354" y2="104" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="354,104 346,99 346,109" className="fill-amber-400" />
        <line x1="288" y1="228" x2="354" y2="228" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="354,228 346,223 346,233" className="fill-emerald-400" />
        <line x1="560" y1="104" x2="646" y2="104" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="646,104 638,99 638,109" className="fill-amber-400" />
        <line x1="560" y1="168" x2="646" y2="174" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="646,174 638,169 638,179" className="fill-emerald-400" />
        <line x1="560" y1="242" x2="646" y2="242" className="stroke-slate-400" strokeWidth="2" />
        <polygon points="646,242 638,237 638,247" className="fill-slate-400" />
      </svg>
    );
  }

  if (active === 'inference-seq') {
    return (
      <svg viewBox="0 0 880 390" className="w-full h-auto" role="img" aria-label="Inference & Failover Sequence UML Diagram">
        <rect x="0" y="0" width="880" height="390" rx="12" className="fill-slate-950" />
        {[
          { x: 90, label: 'User / SDK' },
          { x: 270, label: 'Sadhguru Router' },
          { x: 470, label: 'Crisis & Fence Gate' },
          { x: 670, label: 'Provider Chain' },
        ].map((actor) => (
          <g key={actor.label}>
            <rect x={actor.x - 68} y="24" width="136" height="36" rx="6" className="fill-slate-800 stroke-slate-600" />
            <text x={actor.x} y="46" textAnchor="middle" className="fill-slate-100 text-[12px] font-medium">
              {actor.label}
            </text>
            <line x1={actor.x} y1="60" x2={actor.x} y2="358" className="stroke-slate-700" strokeDasharray="5 5" />
          </g>
        ))}

        {/* Steps */}
        <line x1="90" y1="98" x2="266" y2="98" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="266,98 258,93 258,103" className="fill-amber-400" />
        <text x="178" y="90" textAnchor="middle" className="fill-slate-200 text-[11px]">1. Prompt + Profile</text>

        <line x1="270" y1="142" x2="466" y2="142" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="466,142 458,137 458,147" className="fill-amber-400" />
        <text x="368" y="134" textAnchor="middle" className="fill-slate-200 text-[11px]">2. detectCrisis() + Fence</text>

        <line x1="470" y1="186" x2="666" y2="186" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="666,186 658,181 658,191" className="fill-emerald-400" />
        <text x="568" y="178" textAnchor="middle" className="fill-slate-200 text-[11px]">3. Execute Target #1</text>

        <line x1="670" y1="230" x2="474" y2="230" className="stroke-red-400" strokeWidth="1.5" strokeDasharray="4 3" />
        <polygon points="474,230 482,225 482,235" className="fill-red-400" />
        <text x="568" y="222" textAnchor="middle" className="fill-red-300 text-[11px]">4a. 429/Timeout → Failover Hop #2</text>

        <line x1="670" y1="276" x2="274" y2="276" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="274,276 282,271 282,281" className="fill-emerald-400" />
        <text x="470" y="268" textAnchor="middle" className="fill-emerald-300 text-[11px]">4b. Sanitized Text + x-routed-via + Latency</text>

        <line x1="270" y1="322" x2="94" y2="322" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="94,322 102,317 102,327" className="fill-amber-400" />
        <text x="180" y="314" textAnchor="middle" className="fill-slate-200 text-[11px]">5. Render + Log Telemetry</text>
      </svg>
    );
  }

  if (active === 'emoja-seq') {
    return (
      <svg viewBox="0 0 880 390" className="w-full h-auto" role="img" aria-label="Emoja Multi-Agent Trust Boundary UML Diagram">
        <rect x="0" y="0" width="880" height="390" rx="12" className="fill-slate-950" />
        {[
          { x: 96, label: 'SUNO (Raw Text)' },
          { x: 288, label: 'DRISHTI (Policy)' },
          { x: 500, label: 'MUDRA / RANG / BINDU' },
          { x: 740, label: 'SETU (Single Voice)' },
        ].map((actor) => (
          <g key={actor.label}>
            <rect x={actor.x - 82} y="24" width="164" height="36" rx="6" className="fill-slate-800 stroke-slate-600" />
            <text x={actor.x} y="46" textAnchor="middle" className="fill-slate-100 text-[11px] font-medium">
              {actor.label}
            </text>
            <line x1={actor.x} y1="60" x2={actor.x} y2="358" className="stroke-slate-700" strokeDasharray="5 5" />
          </g>
        ))}

        <line x1="96" y1="100" x2="284" y2="100" className="stroke-amber-400" strokeWidth="2" />
        <polygon points="284,100 276,95 276,105" className="fill-amber-400" />
        <text x="190" y="92" textAnchor="middle" className="fill-slate-200 text-[11px]">SunoReading (cluster, distress, shatkona)</text>

        {/* Veto Guard Box */}
        <rect x="210" y="122" width="560" height="84" rx="8" className="fill-red-950/30 stroke-red-500/60" />
        <text x="226" y="144" className="fill-red-300 text-[11px] font-semibold">ALT [crisis || !consent || paused || distress &gt;= 0.75]</text>
        <line x1="288" y1="176" x2="736" y2="176" className="stroke-red-400" strokeWidth="2" />
        <polygon points="736,176 728,171 728,181" className="fill-red-400" />
        <text x="510" y="168" textAnchor="middle" className="fill-red-200 text-[11px]">Veto aesthetics → Plain text / CrisisCard (null card & null trace on crisis)</text>

        {/* Normal flow */}
        <line x1="288" y1="244" x2="496" y2="244" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="496,244 488,239 488,249" className="fill-emerald-400" />
        <text x="392" y="236" textAnchor="middle" className="fill-emerald-300 text-[11px]">Permitted: generate OKLCH + emojis + pattern</text>

        <line x1="500" y1="288" x2="736" y2="288" className="stroke-emerald-400" strokeWidth="2" />
        <polygon points="736,288 728,283 728,293" className="fill-emerald-400" />
        <text x="618" y="280" textAnchor="middle" className="fill-emerald-300 text-[11px]">Compose EmojaCard + 1 non-diagnostic sentence</text>

        <text x="740" y="334" textAnchor="middle" className="fill-slate-400 text-[11px]">Enforce T6 Ban Regex & kundalini_max cap</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 880 390" className="w-full h-auto" role="img" aria-label="OAuth 2.0 PKCE Popup Flow UML Diagram">
      <rect x="0" y="0" width="880" height="390" rx="12" className="fill-slate-950" />
      {[
        { x: 100, label: 'OAuth Login UI' },
        { x: 320, label: 'Provider Auth Popup' },
        { x: 540, label: 'Express /auth/callback' },
        { x: 760, label: 'Exchange & Vault' },
      ].map((actor) => (
        <g key={actor.label}>
          <rect x={actor.x - 76} y="24" width="152" height="36" rx="6" className="fill-slate-800 stroke-slate-600" />
          <text x={actor.x} y="46" textAnchor="middle" className="fill-slate-100 text-[11px] font-medium">
            {actor.label}
          </text>
          <line x1={actor.x} y1="60" x2={actor.x} y2="358" className="stroke-slate-700" strokeDasharray="5 5" />
        </g>
      ))}

      <line x1="100" y1="100" x2="316" y2="100" className="stroke-amber-400" strokeWidth="2" />
      <polygon points="316,100 308,95 308,105" className="fill-amber-400" />
      <text x="208" y="92" textAnchor="middle" className="fill-slate-200 text-[11px]">1. Open direct URL + S256 code_challenge</text>

      <line x1="320" y1="150" x2="536" y2="150" className="stroke-emerald-400" strokeWidth="2" />
      <polygon points="536,150 528,145 528,155" className="fill-emerald-400" />
      <text x="428" y="142" textAnchor="middle" className="fill-slate-200 text-[11px]">2. User approves → Redirect ?code=...&amp;state=...</text>

      <line x1="540" y1="202" x2="104" y2="202" className="stroke-emerald-400" strokeWidth="2" />
      <polygon points="104,202 112,197 112,207" className="fill-emerald-400" />
      <text x="320" y="194" textAnchor="middle" className="fill-emerald-300 text-[11px]">3. window.opener.postMessage(OAUTH_PROVIDER_CODE) + close()</text>

      <line x1="100" y1="254" x2="756" y2="254" className="stroke-amber-400" strokeWidth="2" />
      <polygon points="756,254 748,249 748,259" className="fill-amber-400" />
      <text x="428" y="246" textAnchor="middle" className="fill-slate-200 text-[11px]">4. POST /api/oauth/*/exchange (code + codeVerifier)</text>

      <line x1="760" y1="306" x2="104" y2="306" className="stroke-emerald-400" strokeWidth="2" />
      <polygon points="104,306 112,301 112,311" className="fill-emerald-400" />
      <text x="430" y="298" textAnchor="middle" className="fill-emerald-300 text-[11px]">5. Encrypt key/Bearer token with AES-256-GCM into vault</text>
    </svg>
  );
}

export function DocsView({
  initialTab = 'srs',
  geminiConfigured,
  onNotify,
  onOpenOAuthLogin,
}: DocsViewProps) {
  const [subTab, setSubTab] = useState<DocsSubTab>(initialTab);
  const [umlDiagram, setUmlDiagram] = useState<UmlDiagramId>('architecture');

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://your-sadhguru-host';

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            System Documentation & Setup
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Software Requirements Specification (SRS), UML diagrams, and installation & OAuth configuration.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'srs', label: 'SRS Specification', icon: FileText },
              { id: 'uml', label: 'UML Diagrams', icon: GitFork },
              { id: 'setup', label: 'Install & Config', icon: Terminal },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  subTab === item.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. SRS PAGE */}
      {subTab === 'srs' && (
        <div className="space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-slate-500">
              <span>DOC-ID: SADHGURU-SRS-1.2</span>
              <span>ISO/IEC/IEEE 29148 Aligned</span>
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              1. Scope & System Purpose
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Sadhguru is a unified multi-provider AI inference engine and OpenAI-compatible gateway supporting{' '}
              {PROVIDER_CATALOG.length} cloud, gateway, and local backends, paired with cognitive workflow profiles
              (Inner Engineering, SatyaSandha Wellness, Standard Engine) and the non-diagnostic Emoja reflection layer.
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                2. Functional Requirements Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">ID</th>
                    <th className="py-3 px-4 font-medium">Subsystem</th>
                    <th className="py-3 px-4 font-medium">Requirement</th>
                    <th className="py-3 px-4 font-medium">Priority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {FR_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        {row.id}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.module}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                        {row.req}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {row.priority}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                3. Non-Functional & Safety Requirements
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {NFR_ROWS.map((nfr) => (
                <div key={nfr.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
                  <div className="sm:w-44 shrink-0 flex items-center gap-2">
                    <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                      {nfr.id}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {nfr.category}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{nfr.spec}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. UML PAGE */}
      {subTab === 'uml' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'architecture', label: '01. Component Architecture' },
                { id: 'inference-seq', label: '02. Inference & Failover Sequence' },
                { id: 'emoja-seq', label: '03. Emoja Trust Boundary Sequence' },
                { id: 'oauth-seq', label: '04. OAuth PKCE Sequence' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setUmlDiagram(d.id)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  umlDiagram === d.id
                    ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-4 space-y-4">
            <UmlDiagramCanvas active={umlDiagram} />
            <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-3">
              {umlDiagram === 'architecture' &&
                'Component UML: Browser React SPA communicates over HTTPS with Express (:3000) for Gemini SDK, SSRF-guarded hosted providers, and OAuth PKCE exchanges, while reaching localhost FreeLLMAPI and Ollama directly.'}
              {umlDiagram === 'inference-seq' &&
                'Inference Sequence UML: Prompts undergo local crisis inspection and <user_message> fencing before traversing the deterministic failover chain and logging per-hop latency + x-routed-via headers.'}
              {umlDiagram === 'emoja-seq' &&
                'Emoja Sequence UML: Only SUNO parses raw text. DRISHTI enforces crisis, consent, pause, and acute distress (>= 0.75) vetoes before MUDRA, RANG, or BINDU can run.'}
              {umlDiagram === 'oauth-seq' &&
                'OAuth PKCE Sequence UML: Popup opens provider authorization directly with S256 challenge; /auth/callback posts code to opener via postMessage and exchanges verifier for an encrypted API key or Bearer token.'}
            </div>
          </div>
        </div>
      )}

      {/* 3. INSTALLATION & CONFIGURATION PAGE */}
      {subTab === 'setup' && (
        <div className="space-y-6">
          {/* Live Environment Diagnostics */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Built-in Gemini SDK</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  geminiConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {geminiConfigured ? 'CONFIGURED (Server)' : 'MISSING GEMINI_API_KEY'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">WebCrypto AES-256-GCM</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                {isWebCryptoAvailable() ? 'ACTIVE' : 'FALLBACK'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">OAuth Callback Endpoint</span>
              <span className="font-mono-tabular text-slate-900 dark:text-slate-100 break-all">
                {origin}/auth/callback
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Step 1 · Clone, Configure Environment & Start Server
            </h2>
            <CopyCodeBlock
              title="Install dependencies & start Sadhguru (port 3000)"
              code={`npm install
cp .env.example .env
# Set GEMINI_API_KEY="your_server_key" and APP_URL="${origin}"
npm run dev

# Production build & start:
npm run build
npm start`}
              onCopy={(l) => onNotify(`Copied: ${l}`)}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Step 2 · FreeLLMAPI Local Gateway
              </h2>
              <CopyCodeBlock
                title="Run FreeLLMAPI unified router on port 3001"
                code={`docker run -d -p 3001:3001 \\
  -e GROQ_API_KEY="gsk_..." \\
  -e OPENROUTER_API_KEY="sk-or-..." \\
  freellmapi/gateway:latest

# Verify usage & active route:
curl http://localhost:3001/v1/usage`}
                onCopy={(l) => onNotify(`Copied: ${l}`)}
              />
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Step 3 · Ollama Local Browser Access
              </h2>
              <CopyCodeBlock
                title="Enable browser-direct CORS for Ollama (:11434)"
                code={`OLLAMA_ORIGINS="*" ollama serve
ollama pull llama3.2

# In Sadhguru -> Providers -> Ollama (Local):
# Endpoint: http://localhost:11434/v1`}
                onCopy={(l) => onNotify(`Copied: ${l}`)}
              />
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Step 4 · Provider API OAuth Login
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Connect OpenRouter via zero-secret OAuth PKCE or configure any OAuth 2.0 PKCE AI provider on the OAuth Login screen.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenOAuthLogin}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Open OAuth Login Screen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
