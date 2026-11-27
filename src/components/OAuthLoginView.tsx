import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Github,
  KeyRound,
  LogOut,
  Server,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  loginWithCustomPkceOAuth,
  loginWithGitHubOAuth,
  loginWithOpenRouterOAuth,
  type AppAuthUser,
} from '../lib/oauthClient';
import {
  PROVIDER_CATALOG,
  type ProviderId,
  type ProviderSettings,
} from '../types/inference';

interface OAuthLoginViewProps {
  authUser: AppAuthUser | null;
  activeProvider: ProviderId;
  settingsMap: Record<ProviderId, ProviderSettings>;
  geminiConfigured: boolean;
  onAuthLogin: (sessionToken: string, user: AppAuthUser) => void;
  onAuthLogout: (clearVaultTokens?: boolean) => Promise<void>;
  onSelectActiveProvider: (id: ProviderId) => void;
  onUpdateSettings: (id: ProviderId, patch: Partial<ProviderSettings>) => void;
  onContinueToPlayground: () => void;
  onNotify: (msg: string) => void;
}

const OAUTH_PRESETS = [
  {
    id: 'huggingface',
    label: 'Hugging Face OAuth',
    targetProvider: 'custom' as ProviderId,
    baseUrl: 'https://router.huggingface.co/v1',
    authUrl: 'https://huggingface.co/oauth/authorize',
    tokenUrl: 'https://huggingface.co/oauth/token',
    userInfoUrl: 'https://huggingface.co/oauth/userinfo',
    scopes: 'inference-api openid profile',
  },
  {
    id: 'custom-pkce',
    label: 'Custom OIDC / PKCE',
    targetProvider: 'custom' as ProviderId,
    baseUrl: '',
    authUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    scopes: 'openid profile inference:api',
  },
];

export function OAuthLoginView({
  authUser,
  activeProvider,
  settingsMap,
  geminiConfigured,
  onAuthLogin,
  onAuthLogout,
  onSelectActiveProvider,
  onUpdateSettings,
  onContinueToPlayground,
  onNotify,
}: OAuthLoginViewProps) {
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [targetProvider, setTargetProvider] = useState<ProviderId>('custom');
  const [endpointUrl, setEndpointUrl] = useState<string>(
    settingsMap.custom?.baseUrl || 'https://router.huggingface.co/v1'
  );
  const [authUrl, setAuthUrl] = useState<string>('https://huggingface.co/oauth/authorize');
  const [tokenUrl, setTokenUrl] = useState<string>('https://huggingface.co/oauth/token');
  const [userInfoUrl, setUserInfoUrl] = useState<string>('https://huggingface.co/oauth/userinfo');
  const [clientId, setClientId] = useState<string>('');
  const [scopes, setScopes] = useState<string>('inference-api openid profile');
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  const callbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : '/auth/callback';

  const openRouterConnected = Boolean(settingsMap.openrouter?.apiKey);
  const connectedOAuthProviders = PROVIDER_CATALOG.filter(
    (p) => !p.keyManagedByServer && p.transport === 'server' && Boolean(settingsMap[p.id]?.apiKey)
  );

  async function handleOpenRouterLogin() {
    setBusyProvider('openrouter');
    try {
      const { sessionToken, user, key } = await loginWithOpenRouterOAuth();
      onUpdateSettings('openrouter', { apiKey: key });
      onSelectActiveProvider('openrouter');
      onAuthLogin(sessionToken, user);
      onNotify(`Signed in as ${user.name} via OpenRouter OAuth.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OpenRouter sign-in cancelled or failed.');
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleGitHubLogin() {
    setBusyProvider('github');
    try {
      const { sessionToken, user } = await loginWithGitHubOAuth();
      onAuthLogin(sessionToken, user);
      onNotify(`Signed in as ${user.name} via GitHub OAuth.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'GitHub sign-in failed.');
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleCustomPkceLogin() {
    if (!authUrl.trim() || !tokenUrl.trim() || !clientId.trim()) {
      onNotify('Enter Authorize URL, Token URL, and Client ID to sign in.');
      return;
    }

    setBusyProvider('custom-pkce');
    try {
      const { sessionToken, user, accessToken } = await loginWithCustomPkceOAuth({
        providerTag: targetProvider,
        authUrl,
        tokenUrl,
        userInfoUrl: userInfoUrl.trim() || undefined,
        clientId,
        scopes,
      });

      const patch: Partial<ProviderSettings> = { apiKey: accessToken };
      if (targetProvider === 'custom' && endpointUrl.trim()) {
        patch.baseUrl = endpointUrl.trim();
      }
      onUpdateSettings(targetProvider, patch);
      onSelectActiveProvider(targetProvider);
      onAuthLogin(sessionToken, user);
      onNotify(`Signed in as ${user.name} via OAuth 2.0 PKCE.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'OAuth login failed.');
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleLogoutClick(clearVaultTokens = false) {
    setLoggingOut(true);
    try {
      await onAuthLogout(clearVaultTokens);
    } finally {
      setLoggingOut(false);
    }
  }

  function handleDisconnectProviderKey(pid: ProviderId, name: string) {
    onUpdateSettings(pid, { apiKey: '' });
    if (activeProvider === pid) {
      onSelectActiveProvider('gemini');
    }
    onNotify(`Removed ${name} token from local vault.`);
  }

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400 uppercase tracking-wide">
            Application & Provider Authentication
          </div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-100">
            OAuth Login & Session Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Sign into Sadhguru through OpenRouter OAuth PKCE, GitHub OAuth, or any OAuth 2.0 / OIDC
            provider. Sessions are server-signed and can be revoked immediately with one click.
          </p>
        </div>

        {authUser && (
          <button
            type="button"
            onClick={() => handleLogoutClick(false)}
            disabled={loggingOut}
            className="px-4 py-2 rounded-lg border border-red-300 dark:border-red-900/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {loggingOut ? 'Signing Out...' : 'Log Out'}
          </button>
        )}
      </div>

      {/* Authenticated Account Banner */}
      {authUser && (
        <div className="border border-emerald-300 dark:border-emerald-900/60 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {authUser.avatarUrl ? (
              <img
                src={authUser.avatarUrl}
                alt={authUser.name}
                className="w-10 h-10 rounded-full border border-emerald-300 dark:border-emerald-800 object-cover"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-semibold text-sm">
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <span>{authUser.name}</span>
                <span className="text-xs font-mono-tabular font-normal text-emerald-700 dark:text-emerald-400">
                  · signed in via {authUser.provider}
                </span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
                {authUser.email ? `${authUser.email} · ` : ''}
                session active since {new Date(authUser.connectedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onContinueToPlayground}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              Continue to Playground
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleLogoutClick(false)}
              disabled={loggingOut}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
            >
              Log Out
            </button>
            <button
              type="button"
              onClick={() => handleLogoutClick(true)}
              disabled={loggingOut}
              className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              Log Out & Clear OAuth Keys
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: OAuth Sign-in Providers */}
        <div className="lg:col-span-7 space-y-5">
          {/* OpenRouter Zero-Config OAuth PKCE */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60 p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Sign in with OpenRouter (OAuth PKCE)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Authorizes in a popup, creates a signed Sadhguru session, and issues an encrypted API key for 200+ cloud and free-tier models. Zero client secret required.
                </p>
              </div>
              {openRouterConnected && (
                <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Key Linked
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOpenRouterLogin}
                disabled={busyProvider !== null}
                className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                {busyProvider === 'openrouter'
                  ? 'Waiting for OpenRouter...'
                  : 'Sign in with OpenRouter OAuth'}
              </button>

              <button
                type="button"
                onClick={handleGitHubLogin}
                disabled={busyProvider !== null}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-800 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Github className="w-4 h-4" aria-hidden="true" />
                {busyProvider === 'github'
                  ? 'Waiting for GitHub...'
                  : 'Sign in with GitHub OAuth'}
              </button>
            </div>
          </div>

          {/* Custom OAuth 2.0 PKCE AI Provider */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Sign in with OAuth 2.0 / OIDC Gateway
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Authenticate Hugging Face or any OAuth 2.0 PKCE inference provider.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {OAUTH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setTargetProvider(preset.targetProvider);
                      setEndpointUrl(preset.baseUrl);
                      setAuthUrl(preset.authUrl);
                      setTokenUrl(preset.tokenUrl);
                      setUserInfoUrl(preset.userInfoUrl);
                      setScopes(preset.scopes);
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Target Provider</label>
                <select
                  value={targetProvider}
                  onChange={(e) => setTargetProvider(e.target.value as ProviderId)}
                  aria-label="Target OAuth provider"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {PROVIDER_CATALOG.filter((p) => !p.keyManagedByServer && p.transport === 'server').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Client ID</label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="OAuth Client ID"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Authorize URL (HTTPS)</label>
                <input
                  type="url"
                  value={authUrl}
                  onChange={(e) => setAuthUrl(e.target.value)}
                  placeholder="https://.../oauth/authorize"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Token URL (HTTPS)</label>
                <input
                  type="url"
                  value={tokenUrl}
                  onChange={(e) => setTokenUrl(e.target.value)}
                  placeholder="https://.../oauth/token"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">UserInfo URL (Optional)</label>
                <input
                  type="url"
                  value={userInfoUrl}
                  onChange={(e) => setUserInfoUrl(e.target.value)}
                  placeholder="https://.../oauth/userinfo"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Scopes</label>
                <input
                  type="text"
                  value={scopes}
                  onChange={(e) => setScopes(e.target.value)}
                  placeholder="inference-api openid profile"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>

              {targetProvider === 'custom' && (
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">Inference API Base URL</label>
                  <input
                    type="url"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder="https://router.huggingface.co/v1"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Redirect / Callback URI:{' '}
              <span className="font-mono-tabular text-slate-700 dark:text-slate-300 select-all">
                {callbackUrl}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCustomPkceLogin}
              disabled={busyProvider !== null}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 text-white dark:text-slate-900 text-xs font-medium flex items-center gap-2 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              {busyProvider === 'custom-pkce' ? 'Authorizing...' : 'Sign in with OAuth 2.0 PKCE'}
            </button>
          </div>
        </div>

        {/* Right: Active Session & Vault Credentials */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Active Vault Credentials</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">Google Gemini (Server)</div>
                    <div className="text-[11px] text-slate-500">
                      {geminiConfigured ? 'Ready via server secret' : 'Server key missing'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectActiveProvider('gemini');
                    onContinueToPlayground();
                  }}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Use
                </button>
              </div>

              {connectedOAuthProviders.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400 py-2">
                  No third-party provider tokens stored in your encrypted vault yet.
                </p>
              ) : (
                connectedOAuthProviders.map((p) => (
                  <div
                    key={p.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-emerald-600 dark:text-emerald-400">
                        Encrypted token ready
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectActiveProvider(p.id);
                          onContinueToPlayground();
                        }}
                        className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white transition-colors"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDisconnectProviderKey(p.id, p.name)}
                        aria-label={`Remove ${p.name} key`}
                        className="p-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 p-5 space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Session & Logout Safeguards
            </div>
            <p>
              App OAuth session tokens are HMAC-signed on the server, kept solely in React memory (never in localStorage), and revoked server-side on logout.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
