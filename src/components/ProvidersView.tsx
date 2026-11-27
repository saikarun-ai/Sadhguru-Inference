import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, ExternalLink, KeyRound, RefreshCw, Server, Shield, Terminal } from 'lucide-react';
import {
  PROVIDER_CATALOG,
  type ModelOption,
  type ProviderId,
  type ProviderSettings,
} from '../types/inference';
import { fetchFreeLlmApiUsage, fetchProviderModels } from '../lib/inferenceClient';
import {
  generatePkcePair,
  getOAuthCallbackUrl,
  openOAuthPopupAndWait,
} from '../lib/oauthClient';

interface ProvidersViewProps {
  activeProvider: ProviderId;
  onSelectActiveProvider: (id: ProviderId) => void;
  settingsMap: Record<ProviderId, ProviderSettings>;
  onUpdateSettings: (id: ProviderId, patch: Partial<ProviderSettings>) => void;
  modelsMap: Record<ProviderId, ModelOption[]>;
  onUpdateModels: (id: ProviderId, models: ModelOption[]) => void;
  failoverChain: ProviderId[];
  onUpdateFailoverChain: (chain: ProviderId[]) => void;
  geminiConfigured: boolean;
  onNotify: (msg: string) => void;
}

export function ProvidersView({
  activeProvider,
  onSelectActiveProvider,
  settingsMap,
  onUpdateSettings,
  modelsMap,
  onUpdateModels,
  failoverChain,
  onUpdateFailoverChain,
  geminiConfigured,
  onNotify,
}: ProvidersViewProps) {
  const [selectedId, setSelectedId] = useState<ProviderId>(activeProvider);
  const [filterCategory, setFilterCategory] = useState<'all' | 'built-in' | 'gateway' | 'cloud' | 'local'>('all');
  const [loadingModels, setLoadingModels] = useState(false);
  const [openRouterFreeOnly, setOpenRouterFreeOnly] = useState(true);
  const [usageReport, setUsageReport] = useState<string | null>(null);
  const [oauthConnecting, setOauthConnecting] = useState(false);
  const [showCustomOAuth, setShowCustomOAuth] = useState(false);
  const [oauthAuthUrl, setOauthAuthUrl] = useState('');
  const [oauthTokenUrl, setOauthTokenUrl] = useState('');
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthScopes, setOauthScopes] = useState('inference:api');

  const selectedMeta = PROVIDER_CATALOG.find((p) => p.id === selectedId) || PROVIDER_CATALOG[0];
  const selectedSettings = settingsMap[selectedId];
  const availableModels = modelsMap[selectedId] || selectedMeta.presetModels.map((m) => ({ id: m.id, label: m.label }));

  const filteredCatalog = PROVIDER_CATALOG.filter((p) =>
    filterCategory === 'all' ? true : p.category === filterCategory
  );

  async function handleFetchModels() {
    setLoadingModels(true);
    setUsageReport(null);
    try {
      const models = await fetchProviderModels(selectedId, selectedSettings, openRouterFreeOnly);
      if (models.length === 0) {
        onNotify(`No models returned from ${selectedMeta.name}.`);
      } else {
        onUpdateModels(selectedId, models);
        if (!models.some((m) => m.id === selectedSettings.selectedModel)) {
          onUpdateSettings(selectedId, { selectedModel: models[0].id });
        }
        onNotify(`Loaded ${models.length} models from ${selectedMeta.name}.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Failed to fetch models for ${selectedMeta.name}.`);
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleCheckFreeLlmUsage() {
    try {
      const data = await fetchFreeLlmApiUsage(selectedSettings.baseUrl, selectedSettings.apiKey);
      setUsageReport(JSON.stringify(data, null, 2));
      onNotify('FreeLLMAPI usage retrieved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reach FreeLLMAPI /usage endpoint.');
    }
  }

  async function handleOpenRouterOAuth() {
    setOauthConnecting(true);
    try {
      const { verifier, challenge } = await generatePkcePair();
      const callbackUrl = getOAuthCallbackUrl('openrouter');
      const authUrl = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callbackUrl)}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`;

      const { code } = await openOAuthPopupAndWait(authUrl);
      const resp = await fetch('/api/oauth/openrouter/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, codeVerifier: verifier }),
      });
      const json = (await resp.json().catch(() => ({}))) as { key?: string; error?: string };
      if (!resp.ok || !json.key) {
        throw new Error(json.error || 'Failed to exchange OpenRouter OAuth code.');
      }
      onUpdateSettings('openrouter', { apiKey: json.key });
      onNotify('OpenRouter connected via OAuth PKCE and encrypted locally.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OpenRouter OAuth failed.');
    } finally {
      setOauthConnecting(false);
    }
  }

  async function handleCustomProviderOAuth() {
    if (!oauthAuthUrl.trim() || !oauthTokenUrl.trim() || !oauthClientId.trim()) {
      onNotify('Enter Authorize URL, Token URL, and Client ID for OAuth PKCE.');
      return;
    }
    setOauthConnecting(true);
    try {
      const { verifier, challenge } = await generatePkcePair();
      const state = window.crypto.randomUUID();
      const redirectUri = getOAuthCallbackUrl(selectedId);
      const url = new URL(oauthAuthUrl.trim());
      if (url.protocol !== 'https:') {
        throw new Error('OAuth Authorize URL must use HTTPS.');
      }
      url.searchParams.set('client_id', oauthClientId.trim());
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('state', state);
      if (oauthScopes.trim()) {
        url.searchParams.set('scope', oauthScopes.trim());
      }

      const { code } = await openOAuthPopupAndWait(url.toString(), state);
      const resp = await fetch('/api/oauth/pkce/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tokenUrl: oauthTokenUrl.trim(),
          code,
          codeVerifier: verifier,
          clientId: oauthClientId.trim(),
          redirectUri,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as { accessToken?: string; error?: string };
      if (!resp.ok || !json.accessToken) {
        throw new Error(json.error || 'OAuth token exchange failed.');
      }
      onUpdateSettings(selectedId, { apiKey: json.accessToken });
      onNotify(`${selectedMeta.name} connected via OAuth 2.0 PKCE.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OAuth connection failed.');
    } finally {
      setOauthConnecting(false);
    }
  }

  function moveInChain(pid: ProviderId, dir: -1 | 1) {
    const idx = failoverChain.indexOf(pid);
    if (idx === -1) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= failoverChain.length) return;
    const copy = [...failoverChain];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    onUpdateFailoverChain(copy);
  }

  function toggleInChain(pid: ProviderId) {
    if (failoverChain.includes(pid)) {
      if (failoverChain.length === 1) {
        onNotify('Keep at least one provider in the failover chain.');
        return;
      }
      onUpdateFailoverChain(failoverChain.filter((id) => id !== pid));
    } else {
      onUpdateFailoverChain([...failoverChain, pid]);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Provider Registry & Failover Router
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Integrate Sadhguru with FreeLLMAPI, Gemini, OpenRouter, Groq, OpenAI, Anthropic, Ollama, and custom endpoints. Keys are encrypted locally with AES-256-GCM.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(['all', 'built-in', 'gateway', 'cloud', 'local'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterCategory === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {cat === 'all' ? 'All Providers' : cat === 'built-in' ? 'Built-in' : cat === 'gateway' ? 'Gateways' : cat === 'cloud' ? 'Cloud APIs' : 'Local'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Provider Directory */}
        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 divide-y divide-slate-200 dark:divide-slate-800">
          {filteredCatalog.map((provider) => {
            const cfg = settingsMap[provider.id];
            const isSelected = provider.id === selectedId;
            const isActive = provider.id === activeProvider;
            const isConfigured =
              provider.keyManagedByServer
                ? geminiConfigured
                : provider.transport === 'browser-local'
                  ? Boolean(cfg.baseUrl)
                  : Boolean(cfg.apiKey);

            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => setSelectedId(provider.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-amber-50/70 dark:bg-amber-950/20'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                    <span className="truncate">{provider.name}</span>
                    {isActive && (
                      <span className="text-xs font-normal text-amber-700 dark:text-amber-400">
                        · Primary
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular truncate">
                    {provider.transport === 'browser-local' ? 'Browser Direct' : 'Server Proxy'} · {cfg.selectedModel || provider.defaultModel}
                  </div>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                    isConfigured
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {isConfigured ? 'Ready' : 'Needs Key'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Provider Config & Failover Chain */}
        <div className="lg:col-span-7 space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {selectedMeta.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {selectedMeta.notes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectActiveProvider(selectedId);
                  onNotify(`${selectedMeta.name} set as primary inference provider.`);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeProvider === selectedId
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                {activeProvider === selectedId && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                {activeProvider === selectedId ? 'Active Primary' : 'Set as Primary'}
              </button>
            </div>

            {selectedMeta.keyManagedByServer ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex items-start gap-3">
                <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Managed Server Engine ({geminiConfigured ? 'Connected' : 'Pending Server Secret'})
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Google Gemini runs directly on the Sadhguru backend via the official SDK. No browser key entry is required.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor="provider-base-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Endpoint Base URL
                  </label>
                  <input
                    id="provider-base-url"
                    type="url"
                    value={selectedSettings.baseUrl}
                    onChange={(e) => onUpdateSettings(selectedId, { baseUrl: e.target.value })}
                    placeholder={selectedMeta.defaultBaseUrl}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {selectedId === 'freellmapi-local' && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => onUpdateSettings('freellmapi-local', { baseUrl: 'http://localhost:3001/v1' })}
                        className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono-tabular"
                      >
                        Docker (localhost:3001/v1)
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings('freellmapi-local', { baseUrl: 'http://127.0.0.1:31415/v1' })}
                        className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono-tabular"
                      >
                        Desktop (127.0.0.1:31415/v1)
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="provider-api-key" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    API Key {selectedMeta.requiresKey ? '(Encrypted Locally)' : '(Optional for Local / Public Gateway)'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="provider-api-key"
                      type="password"
                      autoComplete="off"
                      value={selectedSettings.apiKey}
                      onChange={(e) => onUpdateSettings(selectedId, { apiKey: e.target.value })}
                      placeholder={selectedId.startsWith('freellmapi') ? 'freellmapi-unified-key' : 'Enter provider key or connect via OAuth'}
                      className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Provider API OAuth (PKCE) */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                      <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Provider API OAuth (PKCE)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedId === 'openrouter' && (
                        <button
                          type="button"
                          onClick={handleOpenRouterOAuth}
                          disabled={oauthConnecting}
                          className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          {oauthConnecting ? 'Authorizing...' : 'Connect OpenRouter via OAuth'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCustomOAuth((v) => !v)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        {showCustomOAuth ? 'Hide OAuth Config' : 'Configure Custom OAuth'}
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {selectedId === 'openrouter'
                      ? 'Authenticate directly with OpenRouter in a popup to mint an encrypted API key without manual copy-paste.'
                      : 'Authorize OAuth 2.0 PKCE-enabled AI gateways directly via popup. Callback URL: '}
                    {selectedId !== 'openrouter' && (
                      <span className="font-mono-tabular text-slate-700 dark:text-slate-300 select-all">
                        {typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback'}
                      </span>
                    )}
                  </p>

                  {showCustomOAuth && (
                    <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="url"
                          value={oauthAuthUrl}
                          onChange={(e) => setOauthAuthUrl(e.target.value)}
                          placeholder="Authorize URL (https://.../oauth/authorize)"
                          aria-label="OAuth Authorize URL"
                          className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="url"
                          value={oauthTokenUrl}
                          onChange={(e) => setOauthTokenUrl(e.target.value)}
                          placeholder="Token URL (https://.../oauth/token)"
                          aria-label="OAuth Token URL"
                          className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={oauthClientId}
                          onChange={(e) => setOauthClientId(e.target.value)}
                          placeholder="OAuth Client ID"
                          aria-label="OAuth Client ID"
                          className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={oauthScopes}
                          onChange={(e) => setOauthScopes(e.target.value)}
                          placeholder="Scopes (e.g. inference:api)"
                          aria-label="OAuth Scopes"
                          className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleCustomProviderOAuth}
                        disabled={oauthConnecting}
                        className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                      >
                        {oauthConnecting ? 'Connecting...' : `Authorize ${selectedMeta.name} via OAuth PKCE`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="provider-model-select" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Active Model
                </label>
                <div className="flex items-center gap-3">
                  {selectedId === 'openrouter' && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={openRouterFreeOnly}
                        onChange={(e) => setOpenRouterFreeOnly(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-700"
                      />
                      Free ($0/$0) only
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={handleFetchModels}
                    disabled={loadingModels}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} aria-hidden="true" />
                    Fetch Live Models
                  </button>
                  {selectedId === 'freellmapi-local' && (
                    <button
                      type="button"
                      onClick={handleCheckFreeLlmUsage}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                      Check /usage
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  id="provider-model-select"
                  value={availableModels.some((m) => m.id === selectedSettings.selectedModel) ? selectedSettings.selectedModel : ''}
                  onChange={(e) => e.target.value && onUpdateSettings(selectedId, { selectedModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">Select discovered model...</option>
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} {m.contextLength ? `(${Math.round(m.contextLength / 1000)}k)` : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Custom model identifier"
                  value={selectedSettings.selectedModel}
                  onChange={(e) => onUpdateSettings(selectedId, { selectedModel: e.target.value })}
                  placeholder="Or type exact model ID..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {usageReport && (
                <pre className="p-3 rounded-lg bg-slate-950 text-slate-200 text-xs font-mono-tabular overflow-x-auto border border-slate-800">
                  {usageReport}
                </pre>
              )}
            </div>
          </div>

          {/* Failover Chain Configurator */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Auto-Failover Chain Order
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  When Failover routing is active in the Playground, Sadhguru tries each provider sequentially until one succeeds.
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleInChain(selectedId)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {failoverChain.includes(selectedId) ? `Remove ${selectedMeta.name}` : `Add ${selectedMeta.name}`}
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {failoverChain.map((pid, idx) => {
                const meta = PROVIDER_CATALOG.find((p) => p.id === pid);
                const cfg = settingsMap[pid];
                return (
                  <div key={pid} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular text-xs text-slate-400 w-5">{idx + 1}.</span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {meta?.name || pid}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                          {cfg?.selectedModel || meta?.defaultModel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveInChain(pid, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${meta?.name} up`}
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveInChain(pid, 1)}
                        disabled={idx === failoverChain.length - 1}
                        aria-label={`Move ${meta?.name} down`}
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
