// Third-Party Provider API OAuth PKCE helper (popup-safe for AI Studio iframe)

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
