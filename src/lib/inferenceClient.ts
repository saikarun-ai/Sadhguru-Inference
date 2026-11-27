import {
  PROVIDER_CATALOG,
  sanitizeOutputText,
  type AttemptTrace,
  type ModelOption,
  type ProviderId,
  type ProviderSettings,
} from '../types/inference';

export interface RunInferenceParams {
  providerId: ProviderId;
  model: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  settingsMap: Record<ProviderId, ProviderSettings>;
  signal?: AbortSignal;
}

export interface RunInferenceOutput {
  text: string;
  providerId: string;
  model: string;
  latencyMs: number;
  routedVia?: string;
  totalTokens?: number;
  attempts: AttemptTrace[];
}

function getProviderMeta(id: ProviderId) {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}

async function runBrowserLocalInference(
  providerId: ProviderId,
  model: string,
  baseUrl: string,
  apiKey: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  systemPrompt: string,
  temperature: number,
  maxTokens: number,
  signal?: AbortSignal
): Promise<RunInferenceOutput> {
  const started = Date.now();
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const openAiMessages: Array<{ role: string; content: string }> = [];
  if (systemPrompt.trim()) {
    openAiMessages.push({ role: 'system', content: systemPrompt.trim() });
  }
  for (const m of messages) {
    openAiMessages.push({ role: m.role, content: m.content });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }

  const resp = await fetch(`${cleanBase}/chat/completions`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model: model || (providerId === 'freellmapi-local' ? 'auto' : 'llama3.2'),
      messages: openAiMessages,
      temperature,
      max_tokens: maxTokens,
    }),
  });

  const routedVia = resp.headers.get('x-routed-via') || undefined;
  const payload = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const errObj = payload.error as Record<string, unknown> | undefined;
    throw new Error(String(errObj?.message || `${providerId} HTTP ${resp.status}`));
  }

  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const first = choices[0] as Record<string, unknown> | undefined;
  const msg = first?.message as Record<string, unknown> | undefined;
  const rawText = typeof msg?.content === 'string' ? msg.content : '';
  const text = sanitizeOutputText(rawText);
  if (!text) {
    throw new Error(`${providerId} returned an empty response.`);
  }

  const usageObj = payload.usage as Record<string, number> | undefined;
  const latencyMs = Date.now() - started;

  return {
    text,
    providerId,
    model: String(payload.model || model),
    latencyMs,
    routedVia,
    totalTokens: usageObj?.total_tokens,
    attempts: [
      {
        providerId,
        model: String(payload.model || model),
        ok: true,
        latencyMs,
        routedVia,
      },
    ],
  };
}

export async function runDirectInference(params: RunInferenceParams): Promise<RunInferenceOutput> {
  const meta = getProviderMeta(params.providerId);
  const cfg = params.settingsMap[params.providerId];
  const baseUrl = cfg?.baseUrl || meta?.defaultBaseUrl || '';
  const apiKey = cfg?.apiKey || '';

  if (meta?.transport === 'browser-local') {
    return runBrowserLocalInference(
      params.providerId,
      params.model,
      baseUrl,
      apiKey,
      params.messages,
      params.systemPrompt,
      params.temperature,
      params.maxTokens,
      params.signal
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers['x-provider-key'] = apiKey.trim();
  }

  const resp = await fetch('/api/infer', {
    method: 'POST',
    signal: params.signal,
    headers,
    body: JSON.stringify({
      providerId: params.providerId,
      model: params.model,
      baseUrl,
      messages: params.messages,
      systemPrompt: params.systemPrompt,
      temperature: params.temperature,
      maxTokens: params.maxTokens,
    }),
  });

  const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(String(json.error || `Inference failed (HTTP ${resp.status})`));
  }

  const usage = json.usage as { totalTokens?: number } | undefined;
  return {
    text: sanitizeOutputText(String(json.text || '')),
    providerId: String(json.providerId || params.providerId),
    model: String(json.model || params.model),
    latencyMs: Number(json.latencyMs || 0),
    routedVia: typeof json.routedVia === 'string' ? json.routedVia : undefined,
    totalTokens: usage?.totalTokens,
    attempts: Array.isArray(json.attempts) ? (json.attempts as AttemptTrace[]) : [],
  };
}

export async function runFailoverInference(
  chain: ProviderId[],
  params: Omit<RunInferenceParams, 'providerId' | 'model'>
): Promise<RunInferenceOutput> {
  const attempts: AttemptTrace[] = [];

  for (const pid of chain) {
    const meta = getProviderMeta(pid);
    const cfg = params.settingsMap[pid];
    const model = cfg?.selectedModel || meta?.defaultModel || 'gemini-4-hydrogen';
    const t0 = Date.now();
    try {
      const res = await runDirectInference({
        ...params,
        providerId: pid,
        model,
      });
      return {
        ...res,
        attempts: [...attempts, ...res.attempts],
      };
    } catch (err) {
      if (params.signal?.aborted) {
        throw err;
      }
      attempts.push({
        providerId: pid,
        model,
        ok: false,
        latencyMs: Date.now() - t0,
        error: err instanceof Error ? err.message : 'Failed',
      });
    }
  }

  throw new Error(
    attempts.length > 0
      ? attempts.map((a) => `${a.providerId}: ${a.error}`).join(' | ')
      : 'No providers enabled in failover chain.'
  );
}

export async function fetchProviderModels(
  providerId: ProviderId,
  settings: ProviderSettings,
  freeOnly = false
): Promise<ModelOption[]> {
  const meta = getProviderMeta(providerId);
  const baseUrl = (settings.baseUrl || meta?.defaultBaseUrl || '').replace(/\/+$/, '');

  if (meta?.transport === 'browser-local') {
    const headers: Record<string, string> = {};
    if (settings.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${settings.apiKey.trim()}`;
    }
    const resp = await fetch(`${baseUrl}/models`, { headers });
    if (!resp.ok) {
      throw new Error(`Local endpoint returned HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as { data?: Array<Record<string, unknown>> };
    const list = (Array.isArray(json.data) ? json.data : []).map((m) => ({
      id: String(m.id || ''),
      label: String(m.name || m.id || ''),
      contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
    }));
    if (providerId === 'freellmapi-local' && !list.some((m) => m.id === 'auto')) {
      list.unshift({ id: 'auto', label: 'auto (FreeLLMAPI Intelligent Router)', contextLength: undefined });
    }
    return list;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers['x-provider-key'] = settings.apiKey.trim();
  }

  const resp = await fetch('/api/providers/models', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      providerId,
      baseUrl,
      freeOnly,
    }),
  });

  const json = (await resp.json().catch(() => ({}))) as { models?: ModelOption[]; error?: string };
  if (!resp.ok) {
    throw new Error(json.error || `HTTP ${resp.status}`);
  }
  return Array.isArray(json.models) ? json.models : [];
}

export async function fetchFreeLlmApiUsage(baseUrl: string, apiKey: string): Promise<Record<string, unknown>> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }
  const resp = await fetch(`${cleanBase}/usage`, { headers });
  if (!resp.ok) {
    throw new Error(`Usage check returned HTTP ${resp.status}`);
  }
  return (await resp.json()) as Record<string, unknown>;
}
