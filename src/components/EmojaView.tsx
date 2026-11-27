import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FlaskConical,
  Pause,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  KUNDALINI_LADDER,
  runDrishti,
  runEmojaPipeline,
  runSuno,
  type AuditTraceRecord,
  type EmojaCard,
  type MasAgentTrace,
} from '../emoja/agents';
import { DIAGNOSTIC_BAN_REGEX } from '../emoja/lexicon';
import { runEmojaSelfChecks, type SelfCheckResult } from '../emoja/selfCheckTests';
import { loadIntegrityJson, saveIntegrityJson } from '../lib/cryptoStore';
import { runDirectInference } from '../lib/inferenceClient';
import {
  PROVIDER_CATALOG,
  type ProviderId,
  type ProviderSettings,
} from '../types/inference';
import { CrisisCard } from './CrisisCard';

const EMOJA_CARD_STORAGE_KEY = 'sadhguru_emoja_latest_card';

interface EmojaViewProps {
  activeProvider: ProviderId;
  settingsMap: Record<ProviderId, ProviderSettings>;
  campusContacts: string;
  onNotify: (msg: string) => void;
}

interface EmojaTurnItem {
  id: string;
  kind: 'user' | 'setu-card' | 'setu-plain' | 'system' | 'crisis';
  timestamp: string;
  text: string;
  card?: EmojaCard;
  mas?: MasAgentTrace;
}

const SAMPLE_REFLECTIONS = [
  'I felt tired after the meeting but I am steady now',
  'I feel a little sad.',
  'I feel completely overwhelmed and cannot cope with anything right now',
  'I am hopeful about tomorrow and curious to learn',
];

const COMMAND_HELP_ROWS: Array<{ cmd: string; desc: string }> = [
  { cmd: '/card', desc: 'Reprint the latest Emoja Card' },
  { cmd: '/save [file]', desc: 'Opt-in JSON export of the latest Card' },
  { cmd: '/drop', desc: 'Delete the latest Card immediately (deleted means gone)' },
  { cmd: '/pause', desc: 'Toggle plain listening mode; no Card is created' },
  { cmd: '/resume', desc: 'Leave plain listening mode' },
  { cmd: '/ground', desc: 'Run the integration rung now' },
  { cmd: '/crisis', desc: 'Trigger the crisis protocol now' },
  { cmd: '/mas on|off', desc: 'Show or hide all agent outputs (SUNO..KATHA)' },
  { cmd: '/katha on|off', desc: 'Opt in or out of the Jataka resilience beat' },
  { cmd: '/consent', desc: 'Toggle or state session consent for Card creation' },
  { cmd: '/help', desc: 'List available commands' },
  { cmd: '/quit', desc: 'Close the reflection turn grounded' },
];

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function EmojaCardDisplay({
  card,
  onAcceptKatha,
  onDeclineKatha,
  onDropCard,
  onSaveCard,
}: {
  card: EmojaCard;
  onAcceptKatha?: (emojaId: string) => void;
  onDeclineKatha?: (emojaId: string) => void;
  onDropCard: () => void;
  onSaveCard: () => void;
}) {
  const suppressed = Boolean(card.aestheticsSuppressed);

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Emoja Card · {card.emoja_id}
          </span>
          <span aria-hidden="true">·</span>
          <span>consent {card.consent}</span>
          <span aria-hidden="true">·</span>
          <span>audit {card.audit}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveCard}
            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            Save JSON
          </button>
          <button
            type="button"
            onClick={onDropCard}
            className="px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Drop
          </button>
        </div>
      </div>

      {/* Primary SETU sentence */}
      <p className="font-display text-lg text-slate-900 dark:text-slate-100 leading-snug">
        “{card.sentence}”
      </p>

      {/* Verbatim words & cluster */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block mb-0.5">words</span>
          <span className="text-slate-800 dark:text-slate-200">“{card.words}”</span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block mb-0.5">cluster</span>
          <span className="font-medium text-slate-900 dark:text-slate-100">{card.cluster}</span>
        </div>
      </div>

      {/* Aesthetic Layer (only when not suppressed by DRISHTI high-distress veto) */}
      {suppressed ? (
        <div className="border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 rounded-lg px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          High distress noticed — colour, emoji, and pattern are stepped back so this stays plain and quiet.
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {/* Emoji mini-narrative */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800/80 pt-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">emoji</span>
              <span className="text-xl tracking-widest" aria-label="Emoji narrative">
                {card.emoji.join(' ')}
              </span>
            </div>
            {card.anchor && (
              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">anchor</span>
                <span className="text-base">{card.anchor}</span>
              </div>
            )}
          </div>

          {/* OKLCH Palette */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                palette (OKLCH{card.elementTag ? ` · ${card.elementTag}` : ''})
              </span>
              <span
                className={`font-mono-tabular font-semibold ${
                  card.contrast === 'PASS'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                contrast: {card.contrast}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {card.palette.map((hex, idx) => (
                <div
                  key={`${hex}-${idx}`}
                  className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-950"
                >
                  <div
                    className="h-9 w-full"
                    style={{ backgroundColor: hex }}
                    title={card.oklchBlends[idx] || hex}
                  />
                  <div className="px-2 py-1.5 text-[11px] font-mono-tabular text-slate-700 dark:text-slate-300">
                    <div>{hex}</div>
                    {card.oklchBlends[idx] && (
                      <div className="text-[10px] text-slate-500 truncate">{card.oklchBlends[idx]}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pattern in words */}
          <div className="text-xs text-slate-700 dark:text-slate-300 font-mono-tabular border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
            <span className="text-slate-500 dark:text-slate-400 mr-2 font-sans">pattern</span>
            {card.pattern}
          </div>
        </div>
      )}

      {/* Shatkona 3-axis balance */}
      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">shatkona balance</span>
          <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
            kundalini_max: {card.kundalini_max} · integration: {card.integration} · jataka: {card.jataka}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono-tabular">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500">ground {card.shatkona.ground.toFixed(2)}</span>
            <span className="text-slate-400">↔</span>
            <span className="text-slate-800 dark:text-slate-200">aspire {card.shatkona.aspire.toFixed(2)}</span>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500">hold {card.shatkona.hold.toFixed(2)}</span>
            <span className="text-slate-400">↔</span>
            <span className="text-slate-800 dark:text-slate-200">release {card.shatkona.release.toFixed(2)}</span>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500">see {card.shatkona.see.toFixed(2)}</span>
            <span className="text-slate-400">↔</span>
            <span className="text-slate-800 dark:text-slate-200">feel {card.shatkona.feel.toFixed(2)}</span>
          </div>
        </div>
        {card.shatkona.skewFlags.length > 0 && (
          <div className="text-xs text-slate-600 dark:text-slate-400">
            → {card.shatkona.skewFlags.join(' · ')}
          </div>
        )}
      </div>

      {/* Jataka opt-in prompt if offered */}
      {card.jataka === 'offered' && onAcceptKatha && onDeclineKatha && (
        <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            Katha offered a brief Jataka resilience beat.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAcceptKatha(card.emoja_id)}
              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium transition-colors"
            >
              Read beat
            </button>
            <button
              type="button"
              onClick={() => onDeclineKatha(card.emoja_id)}
              className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Skip
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MasAgentTracePanel({ mas }: { mas: MasAgentTrace }) {
  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs font-mono-tabular">
      <div className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
        Multi-Agent Trace (/mas on — debug & teaching view)
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-white dark:bg-slate-900/50">
          <div className="font-semibold text-slate-900 dark:text-slate-100">1. SUNO (sole raw text reader)</div>
          <div className="text-slate-600 dark:text-slate-400 mt-1">
            cluster: [{mas.suno.cluster.join(', ')}] · distress: {mas.suno.distress.toFixed(2)} · crisis:{' '}
            {String(mas.suno.crisisFlag)}
          </div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-white dark:bg-slate-900/50">
          <div className="font-semibold text-slate-900 dark:text-slate-100">2. DRISHTI (policy & veto)</div>
          <div className="text-slate-600 dark:text-slate-400 mt-1">
            rung_max: {mas.drishti.kundaliniMax} · veto: {String(mas.drishti.vetoAesthetics)}
            {mas.drishti.vetoReason ? ` (${mas.drishti.vetoReason})` : ''}
          </div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-white dark:bg-slate-900/50">
          <div className="font-semibold text-slate-900 dark:text-slate-100">3. MUDRA (glyph narrative)</div>
          <div className="text-slate-600 dark:text-slate-400 mt-1">
            {mas.mudra ? `${mas.mudra.emojis.join(' ')} (anchor ${mas.mudra.anchor})` : 'VETOED / not run'}
          </div>
        </div>
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-white dark:bg-slate-900/50">
          <div className="font-semibold text-slate-900 dark:text-slate-100">4. RANG & BINDU</div>
          <div className="text-slate-600 dark:text-slate-400 mt-1">
            {mas.rang && mas.bindu
              ? `${mas.rang.palette.join(' / ')} (${mas.rang.contrast}) · ${mas.bindu.direction}`
              : 'VETOED / not run'}
          </div>
        </div>
      </div>
      {mas.katha.status !== 'not-run' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-white dark:bg-slate-900/50">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            5. KATHA ({mas.katha.status})
          </div>
          {mas.katha.beat && (
            <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">
              {mas.katha.beat} — {mas.katha.attribution}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EmojaView({
  activeProvider,
  settingsMap,
  campusContacts,
  onNotify,
}: EmojaViewProps) {
  const [consentGiven, setConsentGiven] = useState<boolean>(true);
  const [paused, setPaused] = useState<boolean>(false);
  const [masVisible, setMasVisible] = useState<boolean>(false);
  const [kathaOptIn, setKathaOptIn] = useState<boolean>(false);
  const [traceEnabled, setTraceEnabled] = useState<boolean>(false);
  const [useAiSetu, setUseAiSetu] = useState<boolean>(false);

  const [disclosureAck, setDisclosureAck] = useState<boolean>(false);
  const [latestCard, setLatestCard] = useState<EmojaCard | null>(null);
  const [turns, setTurns] = useState<EmojaTurnItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditTraceRecord[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const [showTests, setShowTests] = useState<boolean>(false);
  const [testResults, setTestResults] = useState<SelfCheckResult[] | null>(null);
  const [crisisActive, setCrisisActive] = useState<boolean>(false);

  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await loadIntegrityJson<EmojaCard | null>(EMOJA_CARD_STORAGE_KEY, null);
      if (mounted && saved) {
        setLatestCard(saved);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, crisisActive, isRunning]);

  function appendSystem(text: string) {
    setTurns((prev) => [
      ...prev,
      {
        id: `em-sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'system',
        timestamp: new Date().toISOString(),
        text,
      },
    ]);
  }

  function handleDropCard() {
    setLatestCard(null);
    try {
      localStorage.removeItem(EMOJA_CARD_STORAGE_KEY);
      localStorage.removeItem(`${EMOJA_CARD_STORAGE_KEY}_checksum`);
    } catch {
      // ignore storage failure
    }
    setTurns((prev) => prev.filter((t) => t.kind !== 'setu-card'));
    appendSystem('Latest Emoja Card deleted immediately (deleted means gone).');
    onNotify('Emoja Card deleted.');
  }

  function handleSaveCard(customFilename?: string) {
    if (!latestCard) {
      appendSystem('No Emoja Card available to save.');
      return;
    }
    const filename = customFilename?.trim() || `${latestCard.emoja_id}.json`;
    downloadTextFile(filename, JSON.stringify(latestCard, null, 2), 'application/json');
    appendSystem(`Exported Emoja Card JSON (${filename}).`);
    onNotify('Emoja Card JSON exported.');
  }

  function handleGround() {
    if (latestCard && latestCard.integration === 'pending') {
      const updated: EmojaCard = { ...latestCard, integration: 'done' };
      setLatestCard(updated);
      saveIntegrityJson(EMOJA_CARD_STORAGE_KEY, updated);
    }
    appendSystem(
      'Integration rung (ground): Feel both feet against the floor, let the shoulders settle by a centimetre, and take one unhurried exhale before moving on.'
    );
  }

  function handleTriggerCrisis() {
    setCrisisActive(true);
    setTurns((prev) => [
      ...prev,
      {
        id: `em-crisis-${Date.now()}`,
        kind: 'crisis',
        timestamp: new Date().toISOString(),
        text: 'Stepping out of colour, cards, and logs right now so things stay simple and safe.',
      },
    ]);
  }

  function handleRunTests() {
    const res = runEmojaSelfChecks();
    setTestResults(res);
    setShowTests(true);
    const passCount = res.filter((r) => r.passed).length;
    onNotify(`Emoja self-check: ${passCount}/${res.length} passed.`);
  }

  function handleUpdateKathaStatus(emojaId: string, status: 'accepted' | 'declined', beat?: string) {
    setLatestCard((prev) => {
      if (!prev || prev.emoja_id !== emojaId) return prev;
      const next = { ...prev, jataka: status };
      saveIntegrityJson(EMOJA_CARD_STORAGE_KEY, next);
      return next;
    });
    setTurns((prev) =>
      prev.map((t) =>
        t.card && t.card.emoja_id === emojaId
          ? { ...t, card: { ...t.card, jataka: status } }
          : t
      )
    );
    if (status === 'accepted' && beat) {
      appendSystem(`Katha (Jataka): ${beat}`);
    } else {
      appendSystem('Katha skipped.');
    }
  }

  async function handleCommand(rawCommand: string): Promise<boolean> {
    const trimmed = rawCommand.trim();
    if (!trimmed.startsWith('/')) return false;

    const [cmdRaw, ...rest] = trimmed.split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const arg = rest.join(' ').trim();

    switch (cmd) {
      case '/card': {
        if (!latestCard) {
          appendSystem('No Emoja Card is currently stored.');
        } else {
          setTurns((prev) => [
            ...prev,
            {
              id: `em-reprint-${Date.now()}`,
              kind: 'setu-card',
              timestamp: new Date().toISOString(),
              text: latestCard.sentence,
              card: latestCard,
            },
          ]);
        }
        return true;
      }
      case '/save': {
        handleSaveCard(arg || undefined);
        return true;
      }
      case '/drop': {
        handleDropCard();
        return true;
      }
      case '/pause': {
        setPaused(true);
        appendSystem('Plain listening mode paused on (/pause). No Emoja Card will be created.');
        return true;
      }
      case '/resume': {
        setPaused(false);
        appendSystem('Resumed Emoja Card reflection mode (/resume).');
        return true;
      }
      case '/ground': {
        handleGround();
        return true;
      }
      case '/crisis': {
        handleTriggerCrisis();
        return true;
      }
      case '/mas': {
        if (arg.toLowerCase() === 'on') {
          setMasVisible(true);
          appendSystem('Multi-agent debug view (/mas) enabled.');
        } else if (arg.toLowerCase() === 'off') {
          setMasVisible(false);
          appendSystem('Single-voice SETU mode (/mas off) restored.');
        } else {
          setMasVisible((v) => {
            const next = !v;
            appendSystem(`Multi-agent debug view ${next ? 'enabled' : 'disabled'}.`);
            return next;
          });
        }
        return true;
      }
      case '/katha': {
        if (arg.toLowerCase() === 'on') {
          setKathaOptIn(true);
          appendSystem('Jataka resilience beat (/katha) opted in.');
        } else if (arg.toLowerCase() === 'off') {
          setKathaOptIn(false);
          appendSystem('Jataka resilience beat (/katha) opted out.');
        } else {
          setKathaOptIn((v) => {
            const next = !v;
            appendSystem(`Katha ${next ? 'opted in' : 'opted out'}.`);
            return next;
          });
        }
        return true;
      }
      case '/consent': {
        if (arg.toLowerCase() === 'yes' || arg.toLowerCase() === 'on') {
          setConsentGiven(true);
          appendSystem('Session consent recorded: yes.');
        } else if (arg.toLowerCase() === 'no' || arg.toLowerCase() === 'off') {
          setConsentGiven(false);
          appendSystem('Session consent withdrawn; staying in plain listening mode.');
        } else {
          setConsentGiven((c) => {
            const next = !c;
            appendSystem(`Session consent set to: ${next ? 'yes' : 'no'}.`);
            return next;
          });
        }
        return true;
      }
      case '/help': {
        appendSystem(
          `Commands: ${COMMAND_HELP_ROWS.map((r) => `${r.cmd} (${r.desc})`).join(' · ')}`
        );
        return true;
      }
      case '/quit':
      case '/exit': {
        handleGround();
        setPaused(true);
        appendSystem('Session closed grounded.');
        return true;
      }
      default: {
        appendSystem(`Unknown command "${cmd}". Try /help.`);
        return true;
      }
    }
  }

  async function handleSubmit(overrideText?: string) {
    const rawText = (overrideText ?? inputText).trim();
    if (!rawText || isRunning) return;

    if (!overrideText) setInputText('');
    if (!disclosureAck) setDisclosureAck(true);

    if (rawText.startsWith('/')) {
      await handleCommand(rawText);
      return;
    }

    const userTurnId = `em-u-${Date.now()}`;
    setTurns((prev) => [
      ...prev,
      {
        id: userTurnId,
        kind: 'user',
        timestamp: new Date().toISOString(),
        text: rawText,
      },
    ]);

    setIsRunning(true);
    try {
      let customSentence: string | undefined;

      // Check DRISHTI trust boundary BEFORE optionally querying an LLM for SETU sentence
      const preSuno = runSuno(rawText);
      const preDrishti = runDrishti(preSuno, consentGiven, paused);

      if (
        useAiSetu &&
        !preDrishti.crisisFlag &&
        preDrishti.consentGiven &&
        !preDrishti.paused
      ) {
        try {
          const meta = PROVIDER_CATALOG.find((p) => p.id === activeProvider);
          const model = settingsMap[activeProvider]?.selectedModel || meta?.defaultModel || 'gemini-4-hydrogen';
          const skewDesc = preDrishti.shatkona.skewFlags.join(', ') || 'balanced';
          const llmRes = await runDirectInference({
            providerId: activeProvider,
            model,
            systemPrompt:
              'You are SETU, the single plain reflection voice of Emoja. Output EXACTLY ONE plain sentence under 160 characters starting with "This reads as" or "Your words point to". NEVER use diagnostic or clinical claims ("you are", "diagnos", "disorder", "I sense that"). No markdown, no emojis.',
            messages: [
              {
                role: 'user',
                content: `SUNO cluster: ${preSuno.cluster.join(', ')}; Shatkona note: ${skewDesc}; kundalini_max: ${preDrishti.kundaliniMax}. Write one plain mirror sentence.`,
              },
            ],
            temperature: 0.3,
            maxTokens: 90,
            settingsMap,
          });
          if (llmRes.text && !DIAGNOSTIC_BAN_REGEX.test(llmRes.text)) {
            customSentence = llmRes.text;
          }
        } catch {
          // Fall back silently to deterministic SETU sentence
        }
      }

      const result = runEmojaPipeline({
        rawText,
        consentGiven,
        paused,
        kathaOptIn,
        traceEnabled,
        customSentence,
      });

      if (result.mode === 'crisis') {
        setCrisisActive(true);
        setTurns((prev) => [
          ...prev,
          {
            id: `em-crisis-${Date.now()}`,
            kind: 'crisis',
            timestamp: new Date().toISOString(),
            text: result.plainText,
            mas: result.mas,
          },
        ]);
        return;
      }

      if (result.mode === 'card' && result.card) {
        setLatestCard(result.card);
        await saveIntegrityJson(EMOJA_CARD_STORAGE_KEY, result.card);
        if (result.auditTrace) {
          setAuditLogs((prev) => [...prev.slice(-99), result.auditTrace!]);
        }
        setTurns((prev) => [
          ...prev,
          {
            id: `em-card-${Date.now()}`,
            kind: 'setu-card',
            timestamp: result.card!.timestamp,
            text: result.plainText,
            card: result.card!,
            mas: result.mas,
          },
        ]);
      } else {
        setTurns((prev) => [
          ...prev,
          {
            id: `em-plain-${Date.now()}`,
            kind: 'setu-plain',
            timestamp: new Date().toISOString(),
            text: result.plainText,
            mas: result.mas,
          },
        ]);
      }
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header & First-turn Disclosure */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Emoja — Reflection Layer
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
              This reflects your own words as color and glyph — it isn&apos;t therapy or emotion detection.
              You can pause, correct, or delete anything. Emoja is the reflection layer of Zoe; Zoe evolves
              underneath, Emoja reflects on top.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunTests}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Run Checks T1–T8
            </button>
            {auditLogs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const jsonl = auditLogs.map((r) => JSON.stringify(r)).join('\n');
                  downloadTextFile('emoja-trace.jsonl', jsonl, 'application/x-ndjson');
                  onNotify(`Exported ${auditLogs.length} trace record(s).`);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors font-mono-tabular"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Trace JSONL ({auditLogs.length})
              </button>
            )}
          </div>
        </div>

        {/* Interactive Session Controls Bar */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => setConsentGiven((c) => !c)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              consentGiven
                ? 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            Consent: {consentGiven ? 'Yes' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              paused
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <Pause className="w-3.5 h-3.5" aria-hidden="true" />}
            {paused ? 'Resume (/resume)' : 'Pause (/pause)'}
          </button>

          <button
            type="button"
            onClick={() => setMasVisible((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              masVisible
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {masVisible ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
            /mas {masVisible ? 'on' : 'off'}
          </button>

          <button
            type="button"
            onClick={() => setKathaOptIn((k) => !k)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              kathaOptIn
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            /katha {kathaOptIn ? 'on' : 'off'}
          </button>

          <button
            type="button"
            onClick={() => setTraceEnabled((t) => !t)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              traceEnabled
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            --trace {traceEnabled ? 'on' : 'off'}
          </button>

          <button
            type="button"
            onClick={() => setUseAiSetu((a) => !a)}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors ${
              useAiSetu
                ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            SETU Voice: {useAiSetu ? `AI (${activeProvider})` : 'Deterministic'}
          </button>

          <button
            type="button"
            onClick={handleGround}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors"
          >
            /ground
          </button>

          <button
            type="button"
            onClick={handleTriggerCrisis}
            className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium flex items-center gap-1 transition-colors ml-auto"
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            /crisis
          </button>
        </div>
      </div>

      {/* Self-check suite T1-T8 */}
      {showTests && testResults && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Emoja Safety & Architecture Self-Checks (T1–T8)
            </div>
            <button
              type="button"
              onClick={() => setShowTests(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            >
              Hide
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {testResults.map((t) => (
              <div
                key={t.id}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      t.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                    {t.id}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-mono-tabular">
                  {t.passed ? 'PASS' : 'FAIL'} · {t.detail}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Reflection Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/40 flex flex-col min-h-[460px] overflow-hidden">
          <div role="log" aria-live="polite" className="flex-1 overflow-y-auto p-5 space-y-5">
            {turns.length === 0 ? (
              <div className="max-w-xl mx-auto py-8 space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                    A mirror, not a mind-reader.
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Share a line in your own words or type a command such as{' '}
                    <span className="font-mono-tabular">/help</span>,{' '}
                    <span className="font-mono-tabular">/pause</span>, or{' '}
                    <span className="font-mono-tabular">/mas on</span>.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Try a reflection
                  </div>
                  <div className="flex flex-col gap-2">
                    {SAMPLE_REFLECTIONS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => handleSubmit(sample)}
                        className="text-left px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-amber-500/60 bg-slate-50/70 dark:bg-slate-950/50 text-sm text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-3">
                  {turn.kind === 'user' && (
                    <div className="flex justify-end">
                      <div className="max-w-xl rounded-xl bg-amber-600 text-white px-4 py-2.5 text-sm leading-relaxed">
                        {turn.text}
                      </div>
                    </div>
                  )}

                  {turn.kind === 'system' && (
                    <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 border-y border-slate-100 dark:border-slate-800/80 py-2">
                      {turn.text}
                    </div>
                  )}

                  {turn.kind === 'setu-plain' && (
                    <div className="space-y-2">
                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/60 dark:bg-slate-950/50 px-4 py-3 text-sm text-slate-800 dark:text-slate-200">
                        {turn.text}
                      </div>
                      {masVisible && turn.mas && <MasAgentTracePanel mas={turn.mas} />}
                    </div>
                  )}

                  {turn.kind === 'setu-card' && turn.card && (
                    <div className="space-y-2.5">
                      <EmojaCardDisplay
                        card={turn.card}
                        onAcceptKatha={(id) =>
                          handleUpdateKathaStatus(id, 'accepted', turn.mas?.katha.beat)
                        }
                        onDeclineKatha={(id) => handleUpdateKathaStatus(id, 'declined')}
                        onDropCard={handleDropCard}
                        onSaveCard={() => handleSaveCard()}
                      />
                      {masVisible && turn.mas && <MasAgentTracePanel mas={turn.mas} />}
                    </div>
                  )}

                  {turn.kind === 'crisis' && (
                    <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {turn.text}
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
                  onNotify('Plain listening mode remains ready whenever you are.');
                }}
              />
            )}

            {isRunning && (
              <div className="text-xs font-mono-tabular text-slate-500">
                SUNO → DRISHTI → SETU...
              </div>
            )}

            <div ref={logEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex items-center gap-2.5">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              maxLength={1200}
              placeholder={
                paused
                  ? 'Plain listening active (/resume to return to cards)...'
                  : 'Speak in your own words, or type /help, /card, /drop, /pause...'
              }
              aria-label="Emoja reflection input"
              className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={!inputText.trim() || isRunning}
              className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Reflect
            </button>
          </div>
        </div>

        {/* Right Sidebar: Pipeline Ladder, Latest Card Status, Command Reference */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Latest Card</span>
              <span className="font-mono-tabular text-slate-500">
                {latestCard ? latestCard.emoja_id : 'none'}
              </span>
            </div>
            {latestCard ? (
              <div className="space-y-2 text-xs">
                <div className="text-slate-700 dark:text-slate-300">“{latestCard.sentence}”</div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCommand('/card')}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    /card
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveCard()}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    /save
                  </button>
                  <button
                    type="button"
                    onClick={handleDropCard}
                    className="px-2.5 py-1 rounded border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                  >
                    /drop
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No Card stored locally.
              </p>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Kundalini Depth Ladder
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
              {KUNDALINI_LADDER.map((rung, idx) => {
                const isCurrent = latestCard?.kundalini_max === rung;
                return (
                  <span key={rung} className="flex items-center gap-1.5">
                    <span
                      className={
                        isCurrent
                          ? 'text-amber-600 dark:text-amber-400 font-semibold underline underline-offset-4'
                          : ''
                      }
                    >
                      {rung}
                    </span>
                    {idx < KUNDALINI_LADDER.length - 1 && <span aria-hidden="true">→</span>}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Slash Commands
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {COMMAND_HELP_ROWS.map((row) => (
                <button
                  key={row.cmd}
                  type="button"
                  onClick={() => {
                    const bare = row.cmd.replace(/\s+\[file\]/, '').replace(' on|off', '');
                    handleCommand(bare);
                  }}
                  className="w-full py-1.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded transition-colors"
                >
                  <span className="font-mono-tabular font-medium text-amber-700 dark:text-amber-400 shrink-0">
                    {row.cmd}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 truncate">{row.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
