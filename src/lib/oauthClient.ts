// Third-Party Provider & App OAuth PKCE / Session helper (popup-safe for AI Studio iframe)

export interface AppAuthUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  provider: 'openrouter' | 'github' | 'oauth-pkce';
  connectedAt: string;
}

export interface PkcePair {
  verifier: string;
  challenge: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function generatePkcePair(): Promise<PkcePair> {
  const randomBytes = new Uint8Array(32);
  window.crypto.getRandomValues(randomBytes);
  const verifier = toBase64Url(randomBytes);
  const digest = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier)
  );
  const challenge = toBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

export function getOAuthCallbackUrl(providerTag?: string): string {
  const base = `${window.location.origin}/auth/callback`;
  return providerTag ? `${base}?provider=${encodeURIComponent(providerTag)}` : base;
}

export function openOAuthPopupAndWait(
  providerAuthUrl: string,
  expectedState?: string
): Promise<{ code: string; provider?: string }> {
  return new Promise((resolve, reject) => {
    const popup = window.open(
      providerAuthUrl,
      'sadhguru_provider_oauth',
      'width=600,height=720,resizable=yes,scrollbars=yes'
    );

    if (!popup) {
      reject(new Error('Popup was blocked by the browser. Allow popups for this site to connect via OAuth.'));
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
    };

    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const isTrustedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1');
      if (!isTrustedOrigin) return;

      const data = event.data as Record<string, unknown> | undefined;
      if (!data || data.type !== 'OAUTH_PROVIDER_CODE') return;

      if (expectedState && data.state && data.state !== expectedState) {
        settled = true;
        cleanup();
        reject(new Error('OAuth state mismatch.'));
        return;
      }

      if (typeof data.error === 'string' && data.error) {
        settled = true;
        cleanup();
        reject(new Error(`Provider OAuth error: ${data.error}`));
        return;
      }

      if (typeof data.code === 'string' && data.code) {
        settled = true;
        cleanup();
        resolve({
          code: data.code,
          provider: typeof data.provider === 'string' ? data.provider : undefined,
        });
      }
    };

    window.addEventListener('message', onMessage);

    const pollTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error('OAuth window closed before authorization completed.'));
      }
    }, 500);

    const timeoutTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {
          // ignore
        }
        reject(new Error('OAuth authorization timed out.'));
      }
    }, 180000);
  });
}

export async function loginWithOpenRouterOAuth(): Promise<{
  sessionToken: string;
  user: AppAuthUser;
  key: string;
}> {
  const { verifier, challenge } = await generatePkcePair();
  const callbackUrl = getOAuthCallbackUrl('openrouter');
  const authUrl = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callbackUrl)}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`;

  const { code } = await openOAuthPopupAndWait(authUrl);
  const resp = await fetch('/api/oauth/openrouter/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, codeVerifier: verifier }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    key?: string;
    sessionToken?: string;
    user?: AppAuthUser;
    error?: string;
  };
  if (!resp.ok || !json.key || !json.sessionToken || !json.user) {
    throw new Error(json.error || 'OpenRouter OAuth login failed.');
  }
  return {
    key: json.key,
    sessionToken: json.sessionToken,
    user: json.user,
  };
}

export async function loginWithGitHubOAuth(): Promise<{
  sessionToken: string;
  user: AppAuthUser;
}> {
  const urlResp = await fetch('/api/oauth/github/url');
  const urlJson = (await urlResp.json().catch(() => ({}))) as {
    configured?: boolean;
    url?: string;
    state?: string;
    callbackUrl?: string;
    error?: string;
  };

  if (!urlResp.ok || !urlJson.configured || !urlJson.url) {
    throw new Error(
      urlJson.error || 'GitHub OAuth is not configured on the server.'
    );
  }

  const { code } = await openOAuthPopupAndWait(urlJson.url, urlJson.state);
  const resp = await fetch('/api/oauth/github/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirectUri: urlJson.callbackUrl }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    sessionToken?: string;
    user?: AppAuthUser;
    error?: string;
  };
  if (!resp.ok || !json.sessionToken || !json.user) {
    throw new Error(json.error || 'GitHub OAuth login failed.');
  }
  return { sessionToken: json.sessionToken, user: json.user };
}

export async function loginWithCustomPkceOAuth(params: {
  providerTag: string;
  authUrl: string;
  tokenUrl: string;
  userInfoUrl?: string;
  clientId: string;
  scopes: string;
}): Promise<{
  sessionToken: string;
  user: AppAuthUser;
  accessToken: string;
}> {
  const { verifier, challenge } = await generatePkcePair();
  const state = window.crypto.randomUUID();
  const redirectUri = getOAuthCallbackUrl(params.providerTag);

  const parsedAuth = new URL(params.authUrl.trim());
  if (parsedAuth.protocol !== 'https:') {
    throw new Error('Authorize URL must use HTTPS.');
  }
  parsedAuth.searchParams.set('client_id', params.clientId.trim());
  parsedAuth.searchParams.set('redirect_uri', redirectUri);
  parsedAuth.searchParams.set('response_type', 'code');
  parsedAuth.searchParams.set('code_challenge', challenge);
  parsedAuth.searchParams.set('code_challenge_method', 'S256');
  parsedAuth.searchParams.set('state', state);
  if (params.scopes.trim()) {
    parsedAuth.searchParams.set('scope', params.scopes.trim());
  }

  const { code } = await openOAuthPopupAndWait(parsedAuth.toString(), state);
  const resp = await fetch('/api/oauth/pkce/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tokenUrl: params.tokenUrl.trim(),
      userInfoUrl: params.userInfoUrl?.trim() || undefined,
      code,
      codeVerifier: verifier,
      clientId: params.clientId.trim(),
      redirectUri,
    }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    accessToken?: string;
    sessionToken?: string;
    user?: AppAuthUser;
    error?: string;
  };
  if (!resp.ok || !json.accessToken || !json.sessionToken || !json.user) {
    throw new Error(json.error || 'OAuth 2.0 PKCE login failed.');
  }
  return {
    accessToken: json.accessToken,
    sessionToken: json.sessionToken,
    user: json.user,
  };
}

export async function verifyAppAuthSession(sessionToken: string): Promise<AppAuthUser | null> {
  if (!sessionToken) return null;
  try {
    const resp = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { authenticated?: boolean; user?: AppAuthUser };
    return json.authenticated && json.user ? json.user : null;
  } catch {
    return null;
  }
}

export async function logoutAppSession(sessionToken: string | null): Promise<void> {
  if (!sessionToken) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
  } catch {
    // ignore network failure during sign-out cleanup
  }
}
