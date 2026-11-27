import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface AppAuthUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  provider: 'openrouter' | 'github' | 'oauth-pkce';
  connectedAt: string;
}

interface OAuthSessionRecord {
  sid: string;
  user: AppAuthUser;
  expiresAt: number;
}

const activeSessions = new Map<string, OAuthSessionRecord>();

function signSessionId(sid: string): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(sid)
    .digest('hex');
}

function issueAppSession(user: AppAuthUser): { sessionToken: string; user: AppAuthUser } {
  const sid = crypto.randomUUID();
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  activeSessions.set(sid, { sid, user, expiresAt });
  const sig = signSessionId(sid);
  return { sessionToken: `${sid}.${sig}`, user };
}

function extractSessionFromHeader(authHeader: unknown): OAuthSessionRecord | null {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const sid = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sid || !sig) return null;

  const expected = signSessionId(sid);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  const record = activeSessions.get(sid);
  if (!record || record.expiresAt <= Date.now()) {
    if (record) activeSessions.delete(sid);
    return null;
  }
  return record;
}

function sanitizeAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function assertPublicHttpsUrl(rawUrl: string, label: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid ${label}.`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`${label} must use HTTPS.`);
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error(`Loopback and internal hosts are blocked for ${label}.`);
  }
  if (net.isIP(hostname) && isPrivateOrBlockedIp(hostname)) {
    throw new Error(`Private IP addresses are not permitted for ${label}.`);
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
    throw new Error(`Resolved host for ${label} is not publicly routable.`);
  }
  return parsed;
}

// Server-side Gemini client (never exposed to browser)
const geminiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.1-flash-lite',
]);

const GEMINI_NO_SAMPLING_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

interface ProviderSpec {
  id: string;
  name: string;
  baseUrl: string;
  protocol: 'gemini' | 'anthropic' | 'openai';
  allowedHosts: string[];
}

const HOSTED_PROVIDERS: Record<string, ProviderSpec> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    baseUrl: 'server://gemini',
    protocol: 'gemini',
    allowedHosts: [],
  },
  freellmapi: {
    id: 'freellmapi',
    name: 'FreeLLMAPI Gateway',
    baseUrl: 'https://freellmapi.com/v1',
    protocol: 'openai',
    allowedHosts: ['freellmapi.com', 'api.freellmapi.com'],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    protocol: 'openai',
    allowedHosts: ['openrouter.ai'],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    protocol: 'openai',
    allowedHosts: ['api.openai.com'],
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    protocol: 'anthropic',
    allowedHosts: ['api.anthropic.com'],
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    protocol: 'openai',
    allowedHosts: ['api.groq.com'],
  },
  cerebras: {
    id: 'cerebras',
    name: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    protocol: 'openai',
    allowedHosts: ['api.cerebras.ai'],
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    protocol: 'openai',
    allowedHosts: ['api.mistral.ai'],
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    protocol: 'openai',
    allowedHosts: ['api.deepseek.com'],
  },
  together: {
    id: 'together',
    name: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    protocol: 'openai',
    allowedHosts: ['api.together.xyz'],
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    protocol: 'openai',
    allowedHosts: ['integrate.api.nvidia.com'],
  },
  xai: {
    id: 'xai',
    name: 'xAI (Grok)',
    baseUrl: 'https://api.x.ai/v1',
    protocol: 'openai',
    allowedHosts: ['api.x.ai'],
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
    baseUrl: '',
    protocol: 'openai',
    allowedHosts: [],
  },
};

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

async function resolveSafeBaseUrl(providerId: string, suppliedBaseUrl?: string): Promise<string> {
  const spec = HOSTED_PROVIDERS[providerId];
  if (!spec) {
    throw new Error(`Unsupported hosted provider: ${providerId}`);
  }
  if (spec.protocol === 'gemini') {
    return spec.baseUrl;
  }

  const candidate = suppliedBaseUrl && suppliedBaseUrl.trim().length > 0 ? suppliedBaseUrl.trim() : spec.baseUrl;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid provider base URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Server-proxied external providers must use HTTPS. Use browser-direct local mode for localhost gateways.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Loopback and internal hostnames are blocked on server proxy.');
  }

  if (spec.allowedHosts.length > 0 && !spec.allowedHosts.includes(hostname)) {
    // Allow custom HTTPS override only for freellmapi or custom provider if public
    if (providerId !== 'freellmapi' && providerId !== 'custom') {
      throw new Error(`Host ${hostname} is not in the allowlist for ${spec.name}.`);
    }
  }

  if (net.isIP(hostname) && isPrivateOrBlockedIp(hostname)) {
    throw new Error('Private or reserved IP addresses are not permitted.');
  }

  // DNS check to block private/loopback resolution
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      throw new Error('Resolved endpoint address is not publicly routable.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('publicly routable')) {
      throw err;
    }
    throw new Error(`Could not resolve provider host: ${hostname}`);
  }

  return candidate.replace(/\/+$/, '');
}

interface IncomingMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

function sanitizeMessages(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: IncomingMessage[] = [];
  for (const item of raw.slice(-24)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'system' ? 'system' : 'user';
    const content = typeof rec.content === 'string' ? rec.content.slice(0, 12000) : '';
    if (content.trim().length > 0) {
      out.push({ role, content });
    }
  }
  return out;
}

interface InferTarget {
  providerId: string;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

interface InferResult {
  text: string;
  providerId: string;
  model: string;
  latencyMs: number;
  routedVia?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

async function executeSingleInference(
  target: InferTarget,
  messages: IncomingMessage[],
  systemPrompt: string,
  temperature: number,
  maxTokens: number,
  originHeader: string
): Promise<InferResult> {
  const started = Date.now();
  const providerId = target.providerId;

  if (providerId === 'gemini') {
    if (!geminiClient) {
      throw new Error('Gemini API key is not configured in server secrets (GEMINI_API_KEY).');
    }
    const model = ALLOWED_GEMINI_MODELS.has(target.model) ? target.model : 'gemini-4-hydrogen';
    const geminiContents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    if (geminiContents.length === 0) {
      throw new Error('At least one user message is required.');
    }

    const config: Record<string, unknown> = {};
    if (systemPrompt.trim()) {
      config.systemInstruction = systemPrompt.trim();
    }
    if (!GEMINI_NO_SAMPLING_MODELS.has(model)) {
      config.temperature = temperature;
      config.maxOutputTokens = maxTokens;
    }

    const response = await geminiClient.models.generateContent({
      model,
      contents: geminiContents,
      config,
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const meta = response.usageMetadata;
    return {
      text,
      providerId: 'gemini',
      model,
      latencyMs: Date.now() - started,
      routedVia: 'google-genai-sdk',
      usage: meta
        ? {
            promptTokens: meta.promptTokenCount,
            completionTokens: meta.candidatesTokenCount,
            totalTokens: meta.totalTokenCount,
          }
        : undefined,
    };
  }

  const safeBaseUrl = await resolveSafeBaseUrl(providerId, target.baseUrl);
  const apiKey = (target.apiKey || '').trim();
  if (!apiKey && providerId !== 'custom' && providerId !== 'freellmapi') {
    throw new Error(`API key is required for ${HOSTED_PROVIDERS[providerId]?.name || providerId}.`);
  }

  if (providerId === 'anthropic') {
    const anthropicMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const resp = await fetch(`${safeBaseUrl}/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: target.model || 'claude-3-5-haiku-latest',
          system: systemPrompt.trim() || undefined,
          messages: anthropicMessages,
          max_tokens: maxTokens,
          temperature,
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok) {
        const errObj = payload.error as Record<string, unknown> | undefined;
        throw new Error(String(errObj?.message || `Anthropic HTTP ${resp.status}`));
      }

      const contentArr = Array.isArray(payload.content) ? payload.content : [];
      const firstBlock = contentArr[0] as Record<string, unknown> | undefined;
      const text = typeof firstBlock?.text === 'string' ? firstBlock.text.trim() : '';
      if (!text) {
        throw new Error('Anthropic returned an empty response.');
      }

      const usageObj = payload.usage as Record<string, number> | undefined;
      return {
        text,
        providerId: 'anthropic',
        model: target.model || 'claude-3-5-haiku-latest',
        latencyMs: Date.now() - started,
        routedVia: 'anthropic-messages',
        usage: usageObj
          ? {
              promptTokens: usageObj.input_tokens,
              completionTokens: usageObj.output_tokens,
              totalTokens: (usageObj.input_tokens || 0) + (usageObj.output_tokens || 0),
            }
          : undefined,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // OpenAI-compatible protocol (FreeLLMAPI, OpenRouter, OpenAI, Groq, Cerebras, Mistral, DeepSeek, Together, NVIDIA, xAI, Custom)
  const openAiMessages: Array<{ role: string; content: string }> = [];
  if (systemPrompt.trim()) {
    openAiMessages.push({ role: 'system', content: systemPrompt.trim() });
  }
  for (const m of messages) {
    if (m.role !== 'system') {
      openAiMessages.push({ role: m.role, content: m.content });
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = originHeader || 'https://sadhguru.inference';
    headers['X-Title'] = 'Sadhguru AI Inference Engine';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const resp = await fetch(`${safeBaseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model: target.model || (providerId === 'freellmapi' ? 'auto' : 'gpt-4o-mini'),
        messages: openAiMessages,
        temperature,
        max_tokens: maxTokens,
      }),
    });

    const routedVia = resp.headers.get('x-routed-via') || undefined;
    const payload = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      const errObj = payload.error as Record<string, unknown> | undefined;
      throw new Error(String(errObj?.message || payload.message || `${providerId} HTTP ${resp.status}`));
    }

    const choices = Array.isArray(payload.choices) ? payload.choices : [];
    const first = choices[0] as Record<string, unknown> | undefined;
    const msg = first?.message as Record<string, unknown> | undefined;
    const text = typeof msg?.content === 'string' ? msg.content.trim() : '';
    if (!text) {
      throw new Error(`${providerId} returned an empty response.`);
    }

    const usageObj = payload.usage as Record<string, number> | undefined;
    return {
      text,
      providerId,
      model: String(payload.model || target.model),
      latencyMs: Date.now() - started,
      routedVia,
      usage: usageObj
        ? {
            promptTokens: usageObj.prompt_tokens,
            completionTokens: usageObj.completion_tokens,
            totalTokens: usageObj.total_tokens,
          }
        : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Observatory-aligned defensive headers (frame-safe for preview)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=(), usb=()');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      engine: 'sadhguru',
      geminiConfigured: Boolean(geminiClient),
    });
  });

  // Unified Sadhguru model list (OpenAI-compatible /v1/models shape)
  app.get('/api/v1/models', (_req: Request, res: Response) => {
    const models = [
      { id: 'sadhguru/auto', object: 'model', owned_by: 'sadhguru-router' },
      { id: 'gemini-4-hydrogen', object: 'model', owned_by: 'google-gemini' },
      { id: 'gemini-4-neon', object: 'model', owned_by: 'google-gemini' },
      { id: 'gemini-3.1-flash-lite', object: 'model', owned_by: 'google-gemini' },
      { id: 'freellmapi:auto', object: 'model', owned_by: 'freellmapi-gateway' },
    ];
    res.json({ object: 'list', data: models });
  });

  // Live model discovery for hosted providers
  app.post('/api/providers/models', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const providerId = typeof body.providerId === 'string' ? body.providerId : '';
      const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl : undefined;
      const freeOnly = Boolean(body.freeOnly);
      const apiKey = typeof req.headers['x-provider-key'] === 'string' ? req.headers['x-provider-key'] : '';

      if (providerId === 'gemini') {
        res.json({
          models: [
            { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Fast & Balanced)', contextLength: 1000000 },
            { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Deep Reasoning)', contextLength: 1000000 },
            { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Low Latency)', contextLength: 1000000 },
          ],
        });
        return;
      }

      if (providerId === 'anthropic') {
        res.json({
          models: [
            { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', contextLength: 200000 },
            { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', contextLength: 200000 },
            { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', contextLength: 200000 },
          ],
        });
        return;
      }

      const safeBaseUrl = await resolveSafeBaseUrl(providerId, baseUrl);
      const headers: Record<string, string> = {};
      if (apiKey.trim()) {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }
      if (providerId === 'openrouter') {
        headers['HTTP-Referer'] = String(req.headers.origin || 'https://sadhguru.inference');
        headers['X-Title'] = 'Sadhguru AI Inference Engine';
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const resp = await fetch(`${safeBaseUrl}/models`, { headers, signal: controller.signal });
        if (!resp.ok) {
          throw new Error(`Provider returned HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as { data?: Array<Record<string, unknown>> };
        let list = Array.isArray(json.data) ? json.data : [];

        if (providerId === 'openrouter' && freeOnly) {
          list = list.filter((m) => {
            const pricing = m.pricing as Record<string, string> | undefined;
            if (!pricing) return false;
            return (parseFloat(pricing.prompt) || 0) === 0 && (parseFloat(pricing.completion) || 0) === 0;
          });
        }

        const models = list
          .map((m) => ({
            id: String(m.id || ''),
            label: String(m.name || m.id || ''),
            contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
          }))
          .filter((m) => m.id.length > 0)
          .slice(0, 80);

        if (providerId === 'freellmapi' && !models.some((m) => m.id === 'auto')) {
          models.unshift({ id: 'auto', label: 'auto (FreeLLMAPI Intelligent Router)', contextLength: undefined });
        }

        res.json({ models });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch provider models.';
      res.status(400).json({ error: msg });
    }
  });

  // Main unified inference endpoint with optional failover chain
  app.post('/api/infer', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const providerId = typeof body.providerId === 'string' ? body.providerId : 'gemini';
      const model = typeof body.model === 'string' ? body.model : 'gemini-4-hydrogen';
      const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl : undefined;
      const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt.slice(0, 12000) : '';
      const rawTemp = typeof body.temperature === 'number' ? body.temperature : 0.6;
      const temperature = Math.min(2, Math.max(0, rawTemp));
      const rawMax = typeof body.maxTokens === 'number' ? body.maxTokens : 900;
      const maxTokens = Math.min(4096, Math.max(64, Math.round(rawMax)));
      const messages = sanitizeMessages(body.messages);

      if (messages.length === 0) {
        res.status(400).json({ error: 'Messages array must contain at least one non-empty message.' });
        return;
      }

      const primaryKey = typeof req.headers['x-provider-key'] === 'string' ? req.headers['x-provider-key'] : '';
      let extraKeys: Record<string, string> = {};
      if (typeof req.headers['x-provider-keys'] === 'string') {
        try {
          const parsed = JSON.parse(req.headers['x-provider-keys']) as Record<string, unknown>;
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string') extraKeys[k] = v;
          }
        } catch {
          extraKeys = {};
        }
      }

      const chainInput = Array.isArray(body.failoverChain) ? body.failoverChain : null;
      const targets: InferTarget[] =
        chainInput && chainInput.length > 0
          ? chainInput
              .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
              .slice(0, 6)
              .map((t) => {
                const pid = typeof t.providerId === 'string' ? t.providerId : 'gemini';
                return {
                  providerId: pid,
                  model: typeof t.model === 'string' ? t.model : 'gemini-4-hydrogen',
                  baseUrl: typeof t.baseUrl === 'string' ? t.baseUrl : undefined,
                  apiKey: extraKeys[pid] || (pid === providerId ? primaryKey : ''),
                };
              })
          : [
              {
                providerId,
                model,
                baseUrl,
                apiKey: primaryKey || extraKeys[providerId] || '',
              },
            ];

      const attempts: Array<{
        providerId: string;
        model: string;
        ok: boolean;
        latencyMs: number;
        error?: string;
        routedVia?: string;
      }> = [];

      const originHeader = String(req.headers.origin || '');

      for (const target of targets) {
        const t0 = Date.now();
        try {
          const result = await executeSingleInference(
            target,
            messages,
            systemPrompt,
            temperature,
            maxTokens,
            originHeader
          );
          attempts.push({
            providerId: result.providerId,
            model: result.model,
            ok: true,
            latencyMs: result.latencyMs,
            routedVia: result.routedVia,
          });
          res.json({
            ...result,
            attempts,
          });
          return;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Inference error';
          attempts.push({
            providerId: target.providerId,
            model: target.model,
            ok: false,
            latencyMs: Date.now() - t0,
            error: errMsg,
          });
        }
      }

      res.status(502).json({
        error: attempts.map((a) => `${a.providerId}: ${a.error}`).join(' | '),
        attempts,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal inference error.';
      res.status(500).json({ error: msg });
    }
  });

  // OpenAI-compatible Sadhguru Gateway endpoint for external integrations
  app.post('/api/v1/chat/completions', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawModel = typeof body.model === 'string' ? body.model.trim() : 'sadhguru/auto';
      const messages = sanitizeMessages(body.messages);
      if (messages.length === 0) {
        res.status(400).json({ error: { message: 'messages array is required' } });
        return;
      }

      const systemParts = messages.filter((m) => m.role === 'system').map((m) => m.content);
      const systemPrompt = systemParts.join('\n\n');
      const temperature = typeof body.temperature === 'number' ? Math.min(2, Math.max(0, body.temperature)) : 0.6;
      const maxTokens = typeof body.max_tokens === 'number' ? Math.min(4096, Math.max(64, Math.round(body.max_tokens))) : 900;

      const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
      const bearerKey = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

      let providerId = typeof body.provider === 'string' ? body.provider : 'gemini';
      let model = rawModel;
      if (rawModel === 'sadhguru/auto') {
        providerId = 'gemini';
        model = 'gemini-4-hydrogen';
      } else if (rawModel.includes(':') && !rawModel.startsWith('http')) {
        const [prefix, ...rest] = rawModel.split(':');
        if (HOSTED_PROVIDERS[prefix]) {
          providerId = prefix;
          model = rest.join(':');
        }
      }

      const result = await executeSingleInference(
        {
          providerId,
          model,
          baseUrl: typeof body.base_url === 'string' ? body.base_url : undefined,
          apiKey: bearerKey,
        },
        messages,
        systemPrompt,
        temperature,
        maxTokens,
        String(req.headers.origin || '')
      );

      res.json({
        id: `sadhguru-${Date.now()}`,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: `${result.providerId}:${result.model}`,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: result.text,
            },
            finish_reason: 'stop',
          },
        ],
        usage: result.usage
          ? {
              prompt_tokens: result.usage.promptTokens || 0,
              completion_tokens: result.usage.completionTokens || 0,
              total_tokens: result.usage.totalTokens || 0,
            }
          : undefined,
        sadhguru_meta: {
          provider: result.providerId,
          latency_ms: result.latencyMs,
          routed_via: result.routedVia || null,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Inference gateway error';
      res.status(502).json({ error: { message: msg } });
    }
  });

  // Third-party Provider API OAuth callback (popup postMessage closer for iframe context)
  const oauthCallbackHandler = (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.slice(0, 2048) : '';
    const state = typeof req.query.state === 'string' ? req.query.state.slice(0, 512) : '';
    const error = typeof req.query.error === 'string' ? req.query.error.slice(0, 512) : '';
    const provider = typeof req.query.provider === 'string' ? req.query.provider.slice(0, 64) : '';

    const payloadJson = JSON.stringify({
      type: 'OAUTH_PROVIDER_CODE',
      code,
      state,
      error,
      provider,
    }).replace(/</g, '\\u003c');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Sadhguru OAuth Complete</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #0f172a;">
    <p>Provider authorization complete. Returning to Sadhguru...</p>
    <script>
      (function () {
        var msg = ${payloadJson};
        if (window.opener) {
          window.opener.postMessage(msg, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`);
  };
  app.get(['/auth/callback', '/auth/callback/'], oauthCallbackHandler);

  // Authenticated session inspection & revocation
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const record = extractSessionFromHeader(req.headers.authorization);
    if (!record) {
      res.status(401).json({ authenticated: false, user: null });
      return;
    }
    res.json({ authenticated: true, user: record.user });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const record = extractSessionFromHeader(req.headers.authorization);
    if (record) {
      activeSessions.delete(record.sid);
    }
    res.json({ ok: true, loggedOut: true });
  });

  // GitHub OAuth authorization URL + login exchange (optional server secrets)
  app.get('/api/oauth/github/url', (req: Request, res: Response) => {
    const appBase = (process.env.APP_URL || '').replace(/\/+$/, '');
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    const base = appBase && appBase !== 'MY_APP_URL' ? appBase : reqOrigin;
    const callbackUrl = base ? `${base}/auth/callback?provider=github` : '/auth/callback?provider=github';

    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    if (!clientId) {
      res.json({
        configured: false,
        callbackUrl,
        error: 'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in environment secrets to enable GitHub OAuth login.',
      });
      return;
    }

    const state = crypto.randomUUID();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      scope: 'read:user user:email',
      state,
    });
    res.json({
      configured: true,
      callbackUrl,
      state,
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    });
  });

  app.post('/api/oauth/github/login', async (req: Request, res: Response) => {
    try {
      const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) {
        res.status(400).json({ error: 'GitHub OAuth is not configured on the server.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';
      if (!code) {
        res.status(400).json({ error: 'Authorization code is required.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            ...(redirectUri ? { redirect_uri: redirectUri } : {}),
          }),
        });
        const tokenData = (await tokenResp.json().catch(() => ({}))) as Record<string, unknown>;
        const accessToken = typeof tokenData.access_token === 'string' ? tokenData.access_token : '';
        if (!tokenResp.ok || !accessToken) {
          throw new Error(String(tokenData.error_description || tokenData.error || 'GitHub token exchange failed.'));
        }

        const userResp = await fetch('https://api.github.com/user', {
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'sadhguru-inference-engine',
          },
        });
        const profile = (await userResp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!userResp.ok || !profile.id) {
          throw new Error('Failed to load GitHub user profile.');
        }

        const session = issueAppSession({
          id: `github:${String(profile.id)}`,
          name: String(profile.name || profile.login || 'GitHub User'),
          email: typeof profile.email === 'string' ? profile.email : undefined,
          avatarUrl: sanitizeAvatarUrl(profile.avatar_url),
          provider: 'github',
          connectedAt: new Date().toISOString(),
        });
        res.json(session);
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub login failed.';
      res.status(400).json({ error: msg });
    }
  });

  // OpenRouter OAuth PKCE code -> API key exchange + signed app session
  app.post(['/api/oauth/openrouter/exchange', '/api/oauth/openrouter/login'], async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const codeVerifier = typeof body.codeVerifier === 'string' ? body.codeVerifier.trim() : '';
      if (!code || !codeVerifier) {
        res.status(400).json({ error: 'Authorization code and codeVerifier are required.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const resp = await fetch('https://openrouter.ai/api/v1/auth/keys', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            code_verifier: codeVerifier,
            code_challenge_method: 'S256',
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!resp.ok || typeof data.key !== 'string') {
          throw new Error(String(data.error || `OpenRouter OAuth exchange HTTP ${resp.status}`));
        }

        let keyLabel = 'OpenRouter Member';
        try {
          const infoResp = await fetch('https://openrouter.ai/api/v1/key', {
            signal: controller.signal,
            headers: { Authorization: `Bearer ${data.key}` },
          });
          if (infoResp.ok) {
            const infoJson = (await infoResp.json().catch(() => ({}))) as { data?: { label?: string } };
            if (infoJson.data?.label) {
              keyLabel = String(infoJson.data.label);
            }
          }
        } catch {
          // optional label lookup
        }

        const fingerprint = crypto.createHash('sha256').update(data.key).digest('hex').slice(0, 12);
        const session = issueAppSession({
          id: `openrouter:${fingerprint}`,
          name: keyLabel,
          provider: 'openrouter',
          connectedAt: new Date().toISOString(),
        });

        res.json({
          key: data.key,
          sessionToken: session.sessionToken,
          user: session.user,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OpenRouter OAuth exchange failed.';
      res.status(400).json({ error: msg });
    }
  });

  // Generic 3P OAuth 2.0 PKCE token exchange + optional OIDC userinfo login (SSRF-hardened)
  app.post(['/api/oauth/pkce/exchange', '/api/oauth/pkce/login'], async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const tokenUrl = typeof body.tokenUrl === 'string' ? body.tokenUrl.trim() : '';
      const userInfoUrl = typeof body.userInfoUrl === 'string' ? body.userInfoUrl.trim() : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const codeVerifier = typeof body.codeVerifier === 'string' ? body.codeVerifier.trim() : '';
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
      const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';

      if (!tokenUrl || !code || !codeVerifier || !clientId || !redirectUri) {
        res.status(400).json({ error: 'tokenUrl, code, codeVerifier, clientId, and redirectUri are required.' });
        return;
      }

      const parsedTokenUrl = await assertPublicHttpsUrl(tokenUrl, 'OAuth token URL');
      const parsedUserInfoUrl = userInfoUrl
        ? await assertPublicHttpsUrl(userInfoUrl, 'OAuth userinfo URL')
        : null;

      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        code_verifier: codeVerifier,
        client_id: clientId,
        redirect_uri: redirectUri,
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const resp = await fetch(parsedTokenUrl.toString(), {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: form.toString(),
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        const accessToken = typeof data.access_token === 'string' ? data.access_token : '';
        if (!resp.ok || !accessToken) {
          throw new Error(String(data.error_description || data.error || `OAuth token exchange HTTP ${resp.status}`));
        }

        let displayName = `${parsedTokenUrl.hostname} User`;
        let email: string | undefined;
        let avatarUrl: string | undefined;
        let subId = crypto.createHash('sha256').update(accessToken).digest('hex').slice(0, 12);

        if (parsedUserInfoUrl) {
          try {
            const uiResp = await fetch(parsedUserInfoUrl.toString(), {
              signal: controller.signal,
              headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
              },
            });
            if (uiResp.ok) {
              const ui = (await uiResp.json().catch(() => ({}))) as Record<string, unknown>;
              if (ui.sub || ui.id) subId = String(ui.sub || ui.id);
              if (ui.name || ui.preferred_username || ui.login) {
                displayName = String(ui.name || ui.preferred_username || ui.login);
              }
              if (typeof ui.email === 'string') email = ui.email;
              avatarUrl = sanitizeAvatarUrl(ui.picture || ui.avatar_url);
            }
          } catch {
            // optional profile enrichment
          }
        }

        const session = issueAppSession({
          id: `pkce:${subId}`,
          name: displayName,
          email,
          avatarUrl,
          provider: 'oauth-pkce',
          connectedAt: new Date().toISOString(),
        });

        res.json({
          accessToken,
          sessionToken: session.sessionToken,
          user: session.user,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OAuth PKCE token exchange failed.';
      res.status(400).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sadhguru Inference Engine listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sadhguru server:', err);
  process.exit(1);
});
