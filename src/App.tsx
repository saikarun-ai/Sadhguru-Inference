import { useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  LogOut,
  Mic,
  MicOff,
  Moon,
  Presentation,
  RotateCcw,
  Send,
  Square,
  Sun,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  PROVIDER_CATALOG,
  DEFAULT_INNER_ENGINEERING_KB,
  DEFAULT_SATYASANDHA_KB,
  buildSystemPrompt,
  detectCrisis,
  fenceUserMessage,
  type ChatMessage,
  type InferenceTelemetryLog,
  type IntensitySession,
  type ModelOption,
  type ProviderId,
  type ProviderSettings,
  type RoutingMode,
  type WorkflowProfileId,
} from './types/inference';
import {
  decryptSecret,
  encryptSecret,
  loadIntegrityJson,
  saveIntegrityJson,
} from './lib/cryptoStore';
import { runDirectInference, runFailoverInference } from './lib/inferenceClient';
import { logoutAppSession, type AppAuthUser } from './lib/oauthClient';
import { CrisisCard } from './components/CrisisCard';
import { ProvidersView } from './components/ProvidersView';
import { IntegrateView } from './components/IntegrateView';
import { SessionsView } from './components/SessionsView';
import { EmojaView } from './components/EmojaView';
import { IndexView, type NavTargetTab } from './components/IndexView';
import { DocsView, type DocsSubTab } from './components/DocsView';
import { OAuthLoginView } from './components/OAuthLoginView';
import { PresentationView } from './components/PresentationView';

type AppTab = NavTargetTab;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

function buildDefaultSettings(): Record<ProviderId, ProviderSettings> {
  const map = {} as Record<ProviderId, ProviderSettings>;
  for (const p of PROVIDER_CATALOG) {
    map[p.id] = {
      apiKey: '',
      baseUrl: p.defaultBaseUrl,
      selectedModel: p.defaultModel,
      enabledInChain: p.id === 'gemini' || p.id === 'freellmapi-local',
    };
  }
  return map;
}

const SAMPLE_PROMPTS: Record<WorkflowProfileId, string[]> = {
  'inner-engineering': [
    'My teammate rejected my architecture proposal and I feel like walking away.',
    'We have four hours left before submission and nothing is compiling.',
  ],
  satyasandha: [
    'I feel completely overwhelmed by exam pressure and like I am falling behind everyone.',
    'I lost someone close recently and cannot focus on my coursework.',
  ],
  standard: [
    'Compare deterministic routing vs failover chains for low-latency LLM inference.',
    'Explain how FreeLLMAPI routes free-tier providers behind one unified endpoint.',
  ],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('index');
  const [docsSubTab, setDocsSubTab] = useState<DocsSubTab>('srs');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AppAuthUser | null>(null);

  function handleNavigate(tab: NavTargetTab, sub?: DocsSubTab) {
    if (sub) setDocsSubTab(sub);
    setActiveTab(tab);
  }

  function handleAuthLogin(token: string, user: AppAuthUser) {
    setSessionToken(token);
    setAuthUser(user);
  }

  async function handleAuthLogout(clearVaultTokens = false) {
    await logoutAppSession(sessionToken);
    setSessionToken(null);
    setAuthUser(null);
    if (clearVaultTokens) {
      handleUpdateSettings('openrouter', { apiKey: '' });
      handleUpdateSettings('custom', { apiKey: '' });
      if (activeProvider === 'openrouter' || activeProvider === 'custom') {
        setActiveProvider('gemini');
      }
      notify('Logged out and cleared OAuth vault tokens.');
    } else {
      notify('Logged out of Sadhguru session.');
    }
    setActiveTab('oauth');
  }

  const [profile, setProfile] = useState<WorkflowProfileId>('inner-engineering');
  const [routingMode, setRoutingMode] = useState<RoutingMode>('direct');
  const [activeProvider, setActiveProvider] = useState<ProviderId>('gemini');
  const [compareProviders, setCompareProviders] = useState<ProviderId[]>(['gemini', 'freellmapi-local']);
  const [failoverChain, setFailoverChain] = useState<ProviderId[]>(['freellmapi-local', 'gemini', 'openrouter']);

  const [settingsMap, setSettingsMap] = useState<Record<ProviderId, ProviderSettings>>(buildDefaultSettings);
  const [modelsMap, setModelsMap] = useState<Record<ProviderId, ModelOption[]>>({} as Record<ProviderId, ModelOption[]>);

  const [customSystemPrompt, setCustomSystemPrompt] = useState<string>(
    'You are Sadhguru, a precise, multi-provider AI inference engine.'
  );
  const [kbByProfile, setKbByProfile] = useState<Record<WorkflowProfileId, string>>({
    'inner-engineering': DEFAULT_INNER_ENGINEERING_KB,
    satyasandha: DEFAULT_SATYASANDHA_KB,
    standard: '',
  });
  const [campusContacts, setCampusContacts] = useState<string>('');
  const [temperature, setTemperature] = useState<number>(0.6);
  const [maxTokens, setMaxTokens] = useState<number>(900);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isInferring, setIsInferring] = useState<boolean>(false);
  const [crisisActive, setCrisisActive] = useState<boolean>(false);
  const [crisisAcknowledged, setCrisisAcknowledged] = useState<boolean>(false);

  const [beforeScore, setBeforeScore] = useState<string>('');
  const [afterScore, setAfterScore] = useState<string>('');
  const [sessions, setSessions] = useState<IntensitySession[]>([]);
  const [telemetryLogs, setTelemetryLogs] = useState<InferenceTelemetryLog[]>([]);

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceLockRef = useRef<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  function notify(msg: string) {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }

  // Sync HTML .dark class
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    saveIntegrityJson('sadhguru_theme_dark', darkMode);
  }, [darkMode]);

  // Initial state hydration & server health probe
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const health = await fetch('/api/health').then((r) => r.json());
        if (mounted && typeof health.geminiConfigured === 'boolean') {
          setGeminiConfigured(health.geminiConfigured);
        }
      } catch {
        // ignore if offline
      }

      const savedTheme = await loadIntegrityJson<boolean>('sadhguru_theme_dark', true);
      const savedProvider = await loadIntegrityJson<ProviderId>('sadhguru_active_provider', 'gemini');
      const savedProfile = await loadIntegrityJson<WorkflowProfileId>('sadhguru_profile', 'inner-engineering');
      const savedRouting = await loadIntegrityJson<RoutingMode>('sadhguru_routing_mode', 'direct');
      const savedChain = await loadIntegrityJson<ProviderId[]>('sadhguru_failover_chain', [
        'freellmapi-local',
        'gemini',
        'openrouter',
      ]);
      const savedKbs = await loadIntegrityJson<Record<WorkflowProfileId, string>>('sadhguru_kb_map', {
        'inner-engineering': DEFAULT_INNER_ENGINEERING_KB,
        satyasandha: DEFAULT_SATYASANDHA_KB,
        standard: '',
      });
      const savedCampus = await loadIntegrityJson<string>('sadhguru_campus_contacts', '');
      const savedSessions = await loadIntegrityJson<IntensitySession[]>('sadhguru_intensity_sessions', []);
      const savedChat = await loadIntegrityJson<ChatMessage[]>('sadhguru_chat_messages', []);
      const savedEncryptedSettings = await loadIntegrityJson<
        Record<string, { apiKeyEnc?: string; baseUrl?: string; selectedModel?: string; enabledInChain?: boolean }>
      >('sadhguru_provider_settings', {});

      const hydratedSettings = buildDefaultSettings();
      for (const p of PROVIDER_CATALOG) {
        const saved = savedEncryptedSettings[p.id];
        if (saved) {
          const decryptedKey = saved.apiKeyEnc && !p.keyManagedByServer ? await decryptSecret(saved.apiKeyEnc) : '';
          hydratedSettings[p.id] = {
            apiKey: decryptedKey,
            baseUrl: saved.baseUrl || p.defaultBaseUrl,
            selectedModel: saved.selectedModel || p.defaultModel,
            enabledInChain: typeof saved.enabledInChain === 'boolean' ? saved.enabledInChain : hydratedSettings[p.id].enabledInChain,
          };
        }
      }

      if (!mounted) return;
      setDarkMode(savedTheme);
      setActiveProvider(savedProvider);
      setProfile(savedProfile);
      setRoutingMode(savedRouting);
      setFailoverChain(savedChain);
      setKbByProfile(savedKbs);
      setCampusContacts(savedCampus);
      setSessions(savedSessions);
      setMessages(savedChat);
      setSettingsMap(hydratedSettings);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Persist provider settings encrypted at rest
  async function handleUpdateSettings(id: ProviderId, patch: Partial<ProviderSettings>) {
    setSettingsMap((prev) => {
      const next = {
        ...prev,
        [id]: { ...prev[id], ...patch },
      };
      (async () => {
        const payload: Record<
          string,
          { apiKeyEnc: string; baseUrl: string; selectedModel: string; enabledInChain: boolean }
        > = {};
        for (const p of PROVIDER_CATALOG) {
          const s = next[p.id];
          payload[p.id] = {
            apiKeyEnc: !p.keyManagedByServer && s.apiKey ? await encryptSecret(s.apiKey) : '',
            baseUrl: s.baseUrl,
            selectedModel: s.selectedModel,
            enabledInChain: s.enabledInChain,
          };
        }
        await saveIntegrityJson('sadhguru_provider_settings', payload);
      })();
      return next;
    });
  }

  // Persist non-secret preferences
  useEffect(() => {
    saveIntegrityJson('sadhguru_active_provider', activeProvider);
  }, [activeProvider]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_profile', profile);
  }, [profile]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_routing_mode', routingMode);
  }, [routingMode]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_failover_chain', failoverChain);
  }, [failoverChain]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_kb_map', kbByProfile);
  }, [kbByProfile]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_campus_contacts', campusContacts);
  }, [campusContacts]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_intensity_sessions', sessions);
  }, [sessions]);

  useEffect(() => {
    saveIntegrityJson('sadhguru_chat_messages', messages.slice(-60));
  }, [messages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isInferring, crisisActive]);

  // Voice output helper
  function speakOutput(text: string) {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.replace(/[*_`#>]/g, '').replace(/\n+/g, '. ').trim().slice(0, 1200);
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(clean);
      utt.rate = 0.94;
      window.speechSynthesis.speak(utt);
    } catch {
      // ignore synthesis errors
    }
  }

  // Speech recognition setup
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;

    const rec = new SR();
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => setIsListening(false);
    rec.onerror = (e) => {
      setIsListening(false);
      notify(e.error === 'not-allowed' ? 'Microphone access denied.' : `Voice error: ${e.error}`);
    };
    rec.onresult = (e) => {
      let finalText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          finalText += e.results[i][0].transcript;
        }
      }
      if (finalText.trim()) {
        setInputText(finalText.trim().slice(0, 1200));
        voiceLockRef.current = true;
        window.setTimeout(() => {
          voiceLockRef.current = false;
        }, 400);
      }
    };
    recognitionRef.current = rec;
  }, []);

  function toggleListening() {
    const rec = recognitionRef.current;
    if (!rec) {
      notify('Voice input is not supported in this browser.');
      return;
    }
    if (isListening) {
      try {
        rec.stop();
      } catch {
        // ignore
      }
      return;
    }
    try {
      rec.start();
    } catch {
      notify('Could not start microphone.');
    }
  }

  // Auto-log intensity session when both Before and After are selected
  useEffect(() => {
    const b = parseInt(beforeScore, 10);
    const a = parseInt(afterScore, 10);
    if (Number.isNaN(b) || Number.isNaN(a)) return;
    const timer = window.setTimeout(() => {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      const entry: IntensitySession = {
        id: `sess-${Date.now()}`,
        ts: new Date().toISOString(),
        before: b,
        after: a,
        delta: b - a,
        profile,
        providerId: activeProvider,
        trigger: lastUser ? lastUser.content.slice(0, 120) : '',
      };
      setSessions((prev) => [...prev.slice(-99), entry]);
      setBeforeScore('');
      setAfterScore('');
      notify(`Session intensity logged (${b} → ${a}).`);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [beforeScore, afterScore, messages, profile, activeProvider]);

  function logTelemetry(entry: Omit<InferenceTelemetryLog, 'id' | 'ts'>) {
    setTelemetryLogs((prev) => [
      {
        id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ts: new Date().toISOString(),
        ...entry,
      },
      ...prev.slice(0, 49),
    ]);
  }

  async function handleSend(overridePrompt?: string) {
    if (voiceLockRef.current || isInferring) return;
    const rawText = (overridePrompt ?? inputText).trim();
    if (!rawText) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: rawText,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overridePrompt) setInputText('');

    // Trauma-informed crisis escalation layer
    if (profile === 'satyasandha' && detectCrisis(rawText) && !crisisAcknowledged) {
      setCrisisActive(true);
      return;
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setIsInferring(true);

    try {
      const systemPrompt = buildSystemPrompt(profile, kbByProfile[profile] || '', customSystemPrompt);
      const shouldFence = profile === 'inner-engineering' || profile === 'satyasandha';
      const historyPayload = [...messages, userMsg]
        .slice(-12)
        .map((m) => ({
          role: m.role,
          content: m.role === 'user' && shouldFence ? fenceUserMessage(m.content) : m.content,
        }));

      if (routingMode === 'compare') {
        const targets = compareProviders.slice(0, 3);
        if (targets.length === 0) {
          throw new Error('Select at least one provider to compare.');
        }

        const results = await Promise.all(
          targets.map(async (pid) => {
            const meta = PROVIDER_CATALOG.find((p) => p.id === pid);
            const model = settingsMap[pid]?.selectedModel || meta?.defaultModel || 'auto';
            const t0 = Date.now();
            try {
              const res = await runDirectInference({
                providerId: pid,
                model,
                messages: historyPayload,
                systemPrompt,
                temperature,
                maxTokens,
                settingsMap,
                signal: controller.signal,
              });
              logTelemetry({
                providerId: res.providerId,
                model: res.model,
                latencyMs: res.latencyMs,
                ok: true,
                routedVia: res.routedVia,
                totalTokens: res.totalTokens,
              });
              return {
                providerId: res.providerId,
                model: res.model,
                latencyMs: res.latencyMs,
                text: res.text,
                routedVia: res.routedVia,
              };
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : 'Failed';
              const lat = Date.now() - t0;
              logTelemetry({
                providerId: pid,
                model,
                latencyMs: lat,
                ok: false,
                error: errMsg,
              });
              return {
                providerId: pid,
                model,
                latencyMs: lat,
                error: errMsg,
              };
            }
          })
        );

        const firstOk = results.find((r) => r.text);
        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: 'assistant',
          content: firstOk?.text || 'All selected comparison providers returned errors.',
          timestamp: new Date().toISOString(),
          comparisons: results,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (firstOk?.text) speakOutput(firstOk.text);
        return;
      }

      if (routingMode === 'failover') {
        const res = await runFailoverInference(failoverChain, {
          messages: historyPayload,
          systemPrompt,
          temperature,
          maxTokens,
          settingsMap,
          signal: controller.signal,
        });

        for (const a of res.attempts) {
          logTelemetry({
            providerId: a.providerId,
            model: a.model,
            latencyMs: a.latencyMs,
            ok: a.ok,
            routedVia: a.routedVia,
            error: a.error,
          });
        }

        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: 'assistant',
          content: res.text,
          timestamp: new Date().toISOString(),
          meta: {
            providerId: res.providerId,
            model: res.model,
            latencyMs: res.latencyMs,
            routedVia: res.routedVia,
            totalTokens: res.totalTokens,
            attempts: res.attempts,
          },
        };
        setMessages((prev) => [...prev, assistantMsg]);
        speakOutput(res.text);
        return;
      }

      // Direct mode
      const activeMeta = PROVIDER_CATALOG.find((p) => p.id === activeProvider);
      const selectedModel = settingsMap[activeProvider]?.selectedModel || activeMeta?.defaultModel || 'gemini-4-hydrogen';
      const res = await runDirectInference({
        providerId: activeProvider,
        model: selectedModel,
        messages: historyPayload,
        systemPrompt,
        temperature,
        maxTokens,
        settingsMap,
        signal: controller.signal,
      });

      logTelemetry({
        providerId: res.providerId,
        model: res.model,
        latencyMs: res.latencyMs,
        ok: true,
        routedVia: res.routedVia,
        totalTokens: res.totalTokens,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: res.text,
        timestamp: new Date().toISOString(),
        meta: {
          providerId: res.providerId,
          model: res.model,
          latencyMs: res.latencyMs,
          routedVia: res.routedVia,
          totalTokens: res.totalTokens,
          attempts: res.attempts,
        },
      };
      setMessages((prev) => [...prev, assistantMsg]);
      speakOutput(res.text);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const errMsg = err instanceof Error ? err.message : 'Inference error.';
      logTelemetry({
        providerId: activeProvider,
        model: settingsMap[activeProvider]?.selectedModel || '',
        latencyMs: 0,
        ok: false,
        error: errMsg,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-err`,
          role: 'assistant',
          content: `Inference halted: ${errMsg}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      abortRef.current = null;
      setIsInferring(false);
    }
  }

  function handleStopInference() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsInferring(false);
      notify('Inference stopped.');
    }
  }

  function handleClearConversation() {
    setMessages([]);
    setCrisisActive(false);
    setCrisisAcknowledged(false);
    notify('Conversation cleared.');
  }

  function toggleCompareProvider(pid: ProviderId) {
    setCompareProviders((prev) => {
      if (prev.includes(pid)) {
        return prev.length > 1 ? prev.filter((id) => id !== pid) : prev;
      }
      return prev.length >= 3 ? [...prev.slice(1), pid] : [...prev, pid];
    });
  }

  const activeMeta = PROVIDER_CATALOG.find((p) => p.id === activeProvider) || PROVIDER_CATALOG[0];
  const activeModels =
    modelsMap[activeProvider] || activeMeta.presetModels.map((m) => ({ id: m.id, label: m.label }));
  const currentModelId = settingsMap[activeProvider]?.selectedModel || activeMeta.defaultModel;

  const computedDelta =
    beforeScore && afterScore ? parseInt(beforeScore, 10) - parseInt(afterScore, 10) : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0c0f14] text-slate-900 dark:text-slate-100">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0c0f14]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('index')}
            className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sadhguru
          </button>

          {/* Zone 2: Primary Navigation */}
          <nav aria-label="Primary" className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'index', label: 'Index' },
                { id: 'playground', label: 'Playground' },
                { id: 'emoja', label: 'Emoja' },
                { id: 'providers', label: 'Providers' },
                { id: 'docs', label: 'Docs' },
                { id: 'sessions', label: 'Sessions' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  activeTab === item.id
                    ? 'border-amber-600 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('presentation')}
              className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'presentation'
                  ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
              Deck
            </button>
            {authUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('oauth')}
                  title={`Signed in via ${authUser.provider}`}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'oauth'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/20'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="max-w-28 truncate">{authUser.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAuthLogout(false)}
                  aria-label="Log out"
                  title="Log out"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('oauth')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeTab === 'oauth'
                    ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                OAuth Login
              </button>
            )}
            <button
              type="button"
              onClick={handleClearConversation}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New Session
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'index' && (
          <IndexView
            onNavigate={handleNavigate}
            activeProviderName={activeMeta.name}
            sessionCount={sessions.length}
          />
        )}

        {activeTab === 'presentation' && (
          <PresentationView
            onNavigate={handleNavigate}
            activeProviderName={activeMeta.name}
            sessionCount={sessions.length}
          />
        )}

        {activeTab === 'playground' && (
          <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 flex flex-col gap-4">
            {/* Workspace Toolbar */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
              {/* Workflow Profile */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'inner-engineering', label: 'Inner Engineering' },
                    { id: 'satyasandha', label: 'SatyaSandha' },
                    { id: 'standard', label: 'Standard Engine' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProfile(p.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      profile === p.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Routing Mode */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'direct', label: 'Direct' },
                    { id: 'failover', label: 'Failover' },
                    { id: 'compare', label: 'Compare' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRoutingMode(m.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      routingMode === m.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Provider & Model Quick Select */}
              {routingMode === 'direct' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    aria-label="Active API provider"
                    value={activeProvider}
                    onChange={(e) => setActiveProvider(e.target.value as ProviderId)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {PROVIDER_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Active model"
                    value={activeModels.some((m) => m.id === currentModelId) ? currentModelId : ''}
                    onChange={(e) => e.target.value && handleUpdateSettings(activeProvider, { selectedModel: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular text-slate-900 dark:text-slate-100 max-w-52 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {!activeModels.some((m) => m.id === currentModelId) && (
                      <option value={currentModelId}>{currentModelId}</option>
                    )}
                    {activeModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((v) => !v)}
                    aria-label={voiceEnabled ? 'Disable voice output' : 'Enable voice output'}
                    className={`p-2 rounded-lg border transition-colors ${
                      voiceEnabled
                        ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                </div>
              )}

              {routingMode === 'failover' && (
                <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
                  Chain: {failoverChain.join(' → ')}
                </div>
              )}

              {routingMode === 'compare' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['gemini', 'freellmapi-local', 'openrouter', 'groq', 'openai', 'anthropic'] as ProviderId[]).map((pid) => {
                    const meta = PROVIDER_CATALOG.find((p) => p.id === pid);
                    const active = compareProviders.includes(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => toggleCompareProvider(pid)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {meta?.name.replace(' (Local Gateway)', ' Local')}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Standard Engine System Controls */}
            {profile === 'standard' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/40 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-8">
                  <input
                    type="text"
                    aria-label="System instruction"
                    value={customSystemPrompt}
                    onChange={(e) => setCustomSystemPrompt(e.target.value)}
                    placeholder="System instruction..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
                  <span>Temp</span>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value) || 0)}
                    className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
                  <span>Tokens</span>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    step={64}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(parseInt(e.target.value, 10) || 512)}
                    className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {/* Chat / Inference Output Viewport */}
            <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/40 flex flex-col min-h-[420px] overflow-hidden">
              <div
                role="log"
                aria-live="polite"
                className="flex-1 overflow-y-auto p-5 space-y-6"
              >
                {messages.length === 0 ? (
                  <div className="max-w-2xl mx-auto py-10 space-y-6">
                    <div className="space-y-2">
                      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
                        {profile === 'inner-engineering'
                          ? 'Interrupt automatic reactions in 30 seconds.'
                          : profile === 'satyasandha'
                            ? 'A quiet, trauma-informed space for whatever you are carrying.'
                            : 'Unified inference across Gemini, FreeLLMAPI, and every major LLM provider.'}
                      </h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {profile === 'inner-engineering'
                          ? 'Describe a trigger in one sentence. Sadhguru classifies the identification, offers one reframe, and guides a brief grounding practice.'
                          : profile === 'satyasandha'
                            ? 'You can pause, switch topics, or step away anytime. Responses offer one gentle step at a time, with automatic crisis escalation if needed.'
                            : 'Route requests directly, configure automatic provider failover chains, or benchmark multiple APIs side-by-side.'}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Try a prompt
                      </div>
                      <div className="flex flex-col gap-2">
                        {SAMPLE_PROMPTS[profile].map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => handleSend(sample)}
                            className="text-left px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-amber-500/60 bg-slate-50/70 dark:bg-slate-950/50 text-sm text-slate-700 dark:text-slate-300 transition-colors"
                          >
                            {sample}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {msg.role === 'user' ? (
                        <div className="max-w-2xl rounded-xl bg-amber-600 text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      ) : msg.comparisons ? (
                        <div className="w-full space-y-2">
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Multi-Provider Comparison
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {msg.comparisons.map((comp) => (
                              <div
                                key={`${comp.providerId}-${comp.model}`}
                                className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-2">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {comp.providerId}
                                  </span>
                                  <span className="font-mono-tabular text-slate-500 shrink-0">
                                    {comp.latencyMs}ms
                                  </span>
                                </div>
                                <div className="text-xs font-mono-tabular text-slate-500 truncate">
                                  {comp.model}
                                  {comp.routedVia ? ` · ${comp.routedVia}` : ''}
                                </div>
                                {comp.error ? (
                                  <p className="text-xs text-red-600 dark:text-red-400">{comp.error}</p>
                                ) : (
                                  <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                    {comp.text}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="max-w-3xl space-y-1.5">
                          <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                            {msg.content}
                          </div>
                          {msg.meta && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular pt-1">
                              <span>{msg.meta.providerId}</span>
                              <span aria-hidden="true">·</span>
                              <span>{msg.meta.model}</span>
                              <span aria-hidden="true">·</span>
                              <span>{msg.meta.latencyMs}ms</span>
                              {msg.meta.routedVia && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>via {msg.meta.routedVia}</span>
                                </>
                              )}
                              {msg.meta.totalTokens ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{msg.meta.totalTokens} tokens</span>
                                </>
                              ) : null}
                              {msg.meta.attempts && msg.meta.attempts.length > 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-amber-400">
                                    failover ({msg.meta.attempts.length} attempts)
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}

                {crisisActive && (
                  <CrisisCard
                    campusContacts={campusContacts}
                    onAcknowledge={() => {
                      setCrisisActive(false);
                      setCrisisAcknowledged(true);
                      notify('You can continue whenever you feel ready.');
                    }}
                  />
                )}

                {isInferring && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    Routing inference...
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Before/After Intensity Tracker */}
              {(profile === 'inner-engineering' || profile === 'satyasandha') && (
                <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                  <label className="flex items-center gap-2">
                    <span>Intensity before</span>
                    <select
                      aria-label="Emotional intensity before"
                      value={beforeScore}
                      onChange={(e) => setBeforeScore(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
                    >
                      <option value="">-</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2">
                    <span>After</span>
                    <select
                      aria-label="Emotional intensity after"
                      value={afterScore}
                      onChange={(e) => setAfterScore(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
                    >
                      <option value="">-</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>

                  {computedDelta !== null && (
                    <span
                      className={`font-mono-tabular font-semibold ${
                        computedDelta > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : computedDelta < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {computedDelta > 0
                        ? `Eased by ${computedDelta}`
                        : computedDelta < 0
                          ? `Increased by ${Math.abs(computedDelta)}`
                          : 'Unchanged'}
                    </span>
                  )}

                  <span className="ml-auto font-mono-tabular text-slate-500">
                    {sessions.length} logged
                  </span>
                </div>
              )}

              {/* Prompt Input Area */}
              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex items-center gap-2.5">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  maxLength={2000}
                  placeholder={
                    profile === 'inner-engineering'
                      ? 'Describe the trigger in one sentence...'
                      : profile === 'satyasandha'
                        ? 'Share what is on your mind, at your own pace...'
                        : 'Enter prompt for multi-provider inference...'
                  }
                  aria-label="Prompt input"
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />

                <button
                  type="button"
                  onClick={toggleListening}
                  aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    isListening
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                {isInferring ? (
                  <button
                    type="button"
                    onClick={handleStopInference}
                    aria-label="Stop inference"
                    className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={!inputText.trim()}
                    className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Run
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'emoja' && (
          <EmojaView
            activeProvider={activeProvider}
            settingsMap={settingsMap}
            campusContacts={campusContacts}
            onNotify={notify}
          />
        )}

        {activeTab === 'providers' && (
          <ProvidersView
            activeProvider={activeProvider}
            onSelectActiveProvider={setActiveProvider}
            settingsMap={settingsMap}
            onUpdateSettings={handleUpdateSettings}
            modelsMap={modelsMap}
            onUpdateModels={(id, models) => setModelsMap((prev) => ({ ...prev, [id]: models }))}
            failoverChain={failoverChain}
            onUpdateFailoverChain={setFailoverChain}
            geminiConfigured={geminiConfigured}
            onNotify={notify}
          />
        )}

        {activeTab === 'integrate' && (
          <IntegrateView
            activeProvider={activeProvider}
            settingsMap={settingsMap}
            onNotify={notify}
          />
        )}

        {activeTab === 'docs' && (
          <DocsView
            initialTab={docsSubTab}
            geminiConfigured={geminiConfigured}
            onNotify={notify}
            onOpenOAuthLogin={() => setActiveTab('oauth')}
          />
        )}

        {activeTab === 'oauth' && (
          <OAuthLoginView
            authUser={authUser}
            activeProvider={activeProvider}
            settingsMap={settingsMap}
            geminiConfigured={geminiConfigured}
            onAuthLogin={handleAuthLogin}
            onAuthLogout={handleAuthLogout}
            onSelectActiveProvider={setActiveProvider}
            onUpdateSettings={handleUpdateSettings}
            onContinueToPlayground={() => setActiveTab('playground')}
            onNotify={notify}
          />
        )}

        {activeTab === 'sessions' && (
          <SessionsView
            sessions={sessions}
            onClearSessions={() => {
              setSessions([]);
              notify('Session log cleared.');
            }}
            telemetryLogs={telemetryLogs}
            onClearTelemetry={() => {
              setTelemetryLogs([]);
              notify('Telemetry log cleared.');
            }}
            activeProfile={profile}
            knowledgeBase={kbByProfile[profile] || ''}
            onUpdateKnowledgeBase={(kb) => setKbByProfile((prev) => ({ ...prev, [profile]: kb }))}
            onResetKnowledgeBase={() => {
              const def =
                profile === 'inner-engineering'
                  ? DEFAULT_INNER_ENGINEERING_KB
                  : profile === 'satyasandha'
                    ? DEFAULT_SATYASANDHA_KB
                    : '';
              setKbByProfile((prev) => ({ ...prev, [profile]: def }));
              notify('Knowledge base reset to default.');
            }}
            campusContacts={campusContacts}
            onUpdateCampusContacts={setCampusContacts}
            onNotify={notify}
          />
        )}
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
