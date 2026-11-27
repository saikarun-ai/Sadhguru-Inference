// Native WebCrypto AES-256-GCM + SHA-256 checksum localStorage helper (zero CDN dependencies)

const ALGO = 'AES-GCM';
const ITERATIONS = 120000;
const PASSPHRASE = 'Sadhguru_Inference_Engine_Local_v1';

const hasWebCrypto =
  typeof window !== 'undefined' &&
  Boolean(window.crypto?.subtle?.digest) &&
  Boolean(window.crypto?.subtle?.importKey);

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function sha256Hex(value: string): Promise<string> {
  if (hasWebCrypto) {
    try {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall through
    }
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return `fnv1a_${h.toString(16).padStart(8, '0')}`;
}

async function deriveKey(salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(PASSPHRASE),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: ALGO, length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  if (!hasWebCrypto) {
    return `plain:${bytesToBase64(new TextEncoder().encode(plaintext))}`;
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(salt);
  const cipher = await window.crypto.subtle.encrypt(
    { name: ALGO, iv },
    key,
    new TextEncoder().encode(plaintext)
  );
  const combined = new Uint8Array(28 + cipher.byteLength);
  combined.set(salt, 0);
  combined.set(iv, 16);
  combined.set(new Uint8Array(cipher), 28);
  return `gcm:${bytesToBase64(combined)}`;
}

export async function decryptSecret(encoded: string): Promise<string> {
  if (!encoded) return '';
  try {
    if (encoded.startsWith('plain:')) {
      return new TextDecoder().decode(base64ToBytes(encoded.slice(6)));
    }
    if (!hasWebCrypto) return '';
    const raw = encoded.startsWith('gcm:') ? encoded.slice(4) : encoded;
    const data = base64ToBytes(raw);
    if (data.length < 29) return '';
    const salt = data.slice(0, 16);
    const iv = data.slice(16, 28);
    const cipher = data.slice(28);
    const key = await deriveKey(salt);
    const plain = await window.crypto.subtle.decrypt({ name: ALGO, iv }, key, cipher);
    return new TextDecoder().decode(plain);
  } catch {
    return '';
  }
}

export async function saveIntegrityJson(key: string, value: unknown): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    const hash = await sha256Hex(serialized);
    localStorage.setItem(`${key}_checksum`, hash);
  } catch {
    // ignore quota errors
  }
}

export async function loadIntegrityJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const storedHash = localStorage.getItem(`${key}_checksum`);
    if (storedHash) {
      const actualHash = await sha256Hex(raw);
      if (actualHash !== storedHash) {
        localStorage.removeItem(key);
        localStorage.removeItem(`${key}_checksum`);
        return fallback;
      }
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isWebCryptoAvailable(): boolean {
  return hasWebCrypto;
}
