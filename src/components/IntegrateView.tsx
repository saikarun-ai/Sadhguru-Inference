import { useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import type { ProviderId, ProviderSettings } from '../types/inference';

interface IntegrateViewProps {
  activeProvider: ProviderId;
  settingsMap: Record<ProviderId, ProviderSettings>;
  onNotify: (msg: string) => void;
}

type LangTab = 'curl' | 'typescript' | 'python' | 'fetch';

export function IntegrateView({ activeProvider, settingsMap, onNotify }: IntegrateViewProps) {
  const [lang, setLang] = useState<LangTab>('typescript');
  const [copied, setCopied] = useState(false);
  const [probeResult, setProbeResult] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-sadhguru-host';
  const activeModel =
    activeProvider === 'gemini'
      ? 'sadhguru/auto'
      : activeProvider === 'freellmapi-local'
        ? 'freellmapi:auto'
        : `${activeProvider}:${settingsMap[activeProvider]?.selectedModel || 'auto'}`;

  const snippets: Record<LangTab, string> = {
    curl: `curl ${origin}/api/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_PROVIDER_KEY_IF_EXTERNAL" \\
  -d '{
    "model": "${activeModel}",
    "messages": [
      {"role": "system", "content": "You are Sadhguru."},
      {"role": "user", "content": "Explain why stimulus and response are separate."}
    ]
  }'`,
    typescript: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${origin}/api/v1",
  apiKey: process.env.PROVIDER_API_KEY || "server-managed-for-gemini",
});

const completion = await client.chat.completions.create({
  model: "${activeModel}",
  messages: [
    { role: "user", content: "Guide me through a 30-second grounding reset." }
  ],
});

console.log(completion.choices[0].message.content);`,
    python: `from openai import OpenAI

client = OpenAI(
    base_url="${origin}/api/v1",
    api_key="server-managed-for-gemini",  # or your provider key
)

response = client.chat.completions.create(
    model="${activeModel}",
    messages=[
        {"role": "user", "content": "Summarize how FreeLLMAPI routes free models."}
    ],
)

print(response.choices[0].message.content)`,
    fetch: `const res = await fetch("${origin}/api/v1/chat/completions", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    // Omit Authorization when using built-in server Gemini ("sadhguru/auto")
  },
  body: JSON.stringify({
    model: "${activeModel}",
    messages: [{ role: "user", content: "Hello Sadhguru" }],
  }),
});

const data = await res.json();
console.log(data.choices[0].message.content, data.sadhguru_meta);`,
  };

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippets[lang]);
      setCopied(true);
      onNotify('Snippet copied to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Could not copy automatically.');
    }
  }

  async function handleLiveProbe() {
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await fetch('/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'sadhguru/auto',
          messages: [{ role: 'user', content: 'Respond with one calm sentence confirming the Sadhguru gateway is online.' }],
        }),
      });
      const json = await res.json();
      setProbeResult(JSON.stringify(json, null, 2));
    } catch (err) {
      setProbeResult(err instanceof Error ? err.message : 'Probe failed.');
    } finally {
      setProbing(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Integrate Sadhguru Unified API
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Sadhguru exposes an OpenAI-compatible gateway at <code className="font-mono-tabular text-xs text-amber-700 dark:text-amber-400">/api/v1/chat/completions</code> and <code className="font-mono-tabular text-xs text-amber-700 dark:text-amber-400">/api/v1/models</code> so any SDK can route through it.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">Chat Completions</div>
          <div className="font-mono-tabular text-xs font-medium text-slate-900 dark:text-slate-100 mt-1 break-all">
            POST /api/v1/chat/completions
          </div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">Model Directory</div>
          <div className="font-mono-tabular text-xs font-medium text-slate-900 dark:text-slate-100 mt-1 break-all">
            GET /api/v1/models
          </div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">Model Addressing</div>
          <div className="font-mono-tabular text-xs font-medium text-slate-900 dark:text-slate-100 mt-1 break-all">
            sadhguru/auto · provider:model
          </div>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
            {(['typescript', 'python', 'curl', 'fetch'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setLang(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === t
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t === 'typescript' ? 'TypeScript' : t === 'python' ? 'Python' : t === 'curl' ? 'cURL' : 'Fetch'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLiveProbe}
              disabled={probing}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {probing ? 'Probing...' : 'Test Live Endpoint'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono-tabular overflow-x-auto leading-relaxed">
          {snippets[lang]}
        </pre>
      </div>

      {probeResult && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
            Live Gateway Response (/api/v1/chat/completions)
          </div>
          <pre className="p-4 bg-slate-950 text-emerald-300 text-xs font-mono-tabular overflow-x-auto">
            {probeResult}
          </pre>
        </div>
      )}
    </div>
  );
}
