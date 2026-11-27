import {
  CLUSTER_RULES,
  DIAGNOSTIC_BAN_REGEX,
  HIGH_DISTRESS_MODIFIERS,
  LOW_INTENSITY_MODIFIERS,
  SHATKONA_LEXICON,
  checkEmojaCrisis,
  tokenizeText,
} from './lexicon';

export type KundaliniRung = 'ground' | 'feel' | 'will' | 'compassion' | 'voice' | 'insight';

export const KUNDALINI_LADDER: KundaliniRung[] = [
  'ground',
  'feel',
  'will',
  'compassion',
  'voice',
  'insight',
];

export interface ShatkonaScores {
  ground: number;
  aspire: number;
  hold: number;
  release: number;
  see: number;
  feel: number;
  skewFlags: string[];
}

export interface SunoReading {
  verbatimWords: string;
  tokens: string[];
  cluster: string[];
  categories: string[];
  distress: number;
  crisisFlag: boolean;
  shatkonaRaw: {
    groundHits: number;
    aspireHits: number;
    holdHits: number;
    releaseHits: number;
    seeHits: number;
    feelHits: number;
  };
}

export interface DrishtiDecision {
  consentGiven: boolean;
  paused: boolean;
  crisisFlag: boolean;
  highDistress: boolean;
  vetoAesthetics: boolean;
  vetoReason?: string;
  kundaliniMax: KundaliniRung;
  shatkona: ShatkonaScores;
}

export interface MudraOutput {
  emojis: string[];
  anchor: string;
}

export interface RangOutput {
  palette: string[];
  oklchBlends: string[];
  contrast: 'PASS' | 'FLAG';
  elementTag: string;
}

export interface BinduOutput {
  pattern: string;
  intensity: number;
  direction: 'steady' | 'rising' | 'fading';
  bandWidth: string;
  saturation: string;
  confidence: string;
}

export interface KathaOutput {
  status: 'offered' | 'accepted' | 'declined' | 'not-run';
  beat?: string;
  attribution?: string;
}

export interface EmojaCard {
  emoja_id: string;
  timestamp: string;
  consent: 'yes';
  words: string;
  cluster: string;
  emoji: string[];
  anchor: string | null;
  palette: string[];
  oklchBlends: string[];
  contrast: 'PASS' | 'FLAG' | 'SUPPRESSED';
  elementTag?: string;
  pattern: string;
  intensity: number;
  direction: 'steady' | 'rising' | 'fading';
  shatkona: ShatkonaScores;
  kundalini_max: KundaliniRung;
  integration: 'done' | 'pending';
  jataka: 'offered' | 'accepted' | 'declined' | 'not-run';
  audit: string;
  sentence: string;
  aestheticsSuppressed?: boolean;
}

export interface AuditTraceRecord {
  audit_id: string;
  timestamp: string;
  input_words: string;
  agents_composed: string[];
  kundalini_max: KundaliniRung;
  veto_applied: boolean;
  output_sentence: string;
}

export interface MasAgentTrace {
  suno: SunoReading;
  drishti: DrishtiDecision;
  mudra: MudraOutput | null;
  rang: RangOutput | null;
  bindu: BinduOutput | null;
  katha: KathaOutput;
}

export interface SetuResult {
  mode: 'card' | 'plain-paused' | 'no-consent' | 'crisis';
  card: EmojaCard | null;
  plainText: string;
  mas: MasAgentTrace;
  auditTrace: AuditTraceRecord | null;
}

function shortId(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 10).padEnd(8, '0');
  return `${prefix}-${rand}`;
}

// ============================================================================
// 1. SUNO — Sole perception layer (only agent that reads raw user text)
// ============================================================================
export function runSuno(rawText: string): SunoReading {
  const verbatimWords = rawText.trim();
  const lower = verbatimWords.toLowerCase();
  const tokens = tokenizeText(verbatimWords);
  const crisisFlag = checkEmojaCrisis(verbatimWords);

  const matchedClusters: string[] = [];
  let maxDistress = 0.15;

  for (const rule of CLUSTER_RULES) {
    const hit = rule.keywords.some((kw) =>
      kw.includes(' ') ? lower.includes(kw) : tokens.includes(kw)
    );
    if (hit) {
      matchedClusters.push(rule.cluster);
      if (rule.distressWeight > maxDistress) {
        maxDistress = rule.distressWeight;
      }
    }
  }

  // Extract 1-3 everyday words from user's own phrasing if cluster matches are sparse
  const cluster = matchedClusters.slice(0, 3);
  if (cluster.length === 0) {
    const contentWords = tokens.filter(
      (t) =>
        t.length >= 3 &&
        !['the', 'and', 'but', 'for', 'with', 'that', 'this', 'have', 'was', 'are', 'feel', 'feeling', 'just', 'very'].includes(t)
    );
    cluster.push(...contentWords.slice(0, 2));
  }
  if (cluster.length === 0) {
    cluster.push('present');
  }

  let distress = maxDistress;
  if (HIGH_DISTRESS_MODIFIERS.some((m) => lower.includes(m))) {
    distress = Math.max(distress, 0.85);
  }
  if (LOW_INTENSITY_MODIFIERS.some((m) => lower.includes(m)) && !HIGH_DISTRESS_MODIFIERS.some((m) => lower.includes(m))) {
    distress = Math.max(0.15, distress - 0.18);
  }
  if (crisisFlag) {
    distress = 1.0;
  }

  const countHits = (list: string[]) => tokens.filter((t) => list.includes(t)).length;

  return {
    verbatimWords,
    tokens,
    cluster,
    categories: matchedClusters.length > 0 ? matchedClusters : ['reflective'],
    distress: Number(Math.min(1, Math.max(0, distress)).toFixed(2)),
    crisisFlag,
    shatkonaRaw: {
      groundHits: countHits(SHATKONA_LEXICON.ground),
      aspireHits: countHits(SHATKONA_LEXICON.aspire),
      holdHits: countHits(SHATKONA_LEXICON.hold),
      releaseHits: countHits(SHATKONA_LEXICON.release),
      seeHits: countHits(SHATKONA_LEXICON.see),
      feelHits: countHits(SHATKONA_LEXICON.feel),
    },
  };
}

// ============================================================================
// 2. DRISHTI — Policy, Consent, Shatkona Balance, Kundalini Max Rung, Veto
// ============================================================================
function normalizePair(a: number, b: number): [number, number] {
  const total = a + b;
  if (total === 0) return [0.5, 0.5];
  return [Number((a / total).toFixed(2)), Number((b / total).toFixed(2))];
}

export function runDrishti(
  suno: SunoReading,
  consentGiven: boolean,
  paused: boolean
): DrishtiDecision {
  const [ground, aspire] = normalizePair(suno.shatkonaRaw.groundHits, suno.shatkonaRaw.aspireHits);
  const [hold, release] = normalizePair(suno.shatkonaRaw.holdHits, suno.shatkonaRaw.releaseHits);
  const [see, feel] = normalizePair(suno.shatkonaRaw.seeHits, suno.shatkonaRaw.feelHits);

  const skewFlags: string[] = [];
  if (Math.abs(ground - aspire) > 0.4) {
    skewFlags.push(ground > aspire ? 'mostly grounded, little aspiring' : 'mostly aspiring, little grounded');
  }
  if (Math.abs(hold - release) > 0.4) {
    skewFlags.push(hold > release ? 'mostly holding, little releasing' : 'mostly releasing, little holding');
  }
  if (Math.abs(see - feel) > 0.4) {
    skewFlags.push(feel > see ? 'mostly feeling, little seeing' : 'mostly seeing, little feeling');
  }

  const highDistress = suno.distress >= 0.75;
  let kundaliniMax: KundaliniRung = 'will';
  if (suno.crisisFlag || highDistress) {
    kundaliniMax = suno.crisisFlag ? 'ground' : 'feel';
  } else if (!consentGiven || paused) {
    kundaliniMax = 'ground';
  } else if (suno.distress <= 0.25 && suno.tokens.length >= 6) {
    kundaliniMax = 'insight';
  } else if (suno.distress <= 0.45) {
    kundaliniMax = 'compassion';
  }

  let vetoAesthetics = false;
  let vetoReason: string | undefined;

  if (suno.crisisFlag) {
    vetoAesthetics = true;
    vetoReason = 'crisis protocol active';
  } else if (highDistress) {
    vetoAesthetics = true;
    vetoReason = 'plain mode over acute pain';
  } else if (!consentGiven) {
    vetoAesthetics = true;
    vetoReason = 'consent required before creating card';
  } else if (paused) {
    vetoAesthetics = true;
    vetoReason = 'plain listening mode active';
  }

  return {
    consentGiven,
    paused,
    crisisFlag: suno.crisisFlag,
    highDistress,
    vetoAesthetics,
    vetoReason,
    kundaliniMax,
    shatkona: {
      ground,
      aspire,
      hold,
      release,
      see,
      feel,
      skewFlags,
    },
  };
}

// ============================================================================
// 3. MUDRA — Consumes SunoReading cluster (never raw text) -> 3-5 emoji + anchor
// ============================================================================
const CLUSTER_EMOJIS: Record<string, { emojis: string[]; anchor: string }> = {
  sad: { emojis: ['🌧️', '💧', '🫂', '🌱'], anchor: '💧' },
  tired: { emojis: ['🪨', '🌙', '🍵', '🕯️'], anchor: '🌙' },
  steady: { emojis: ['🌿', '🪨', '🌤️', '🧭'], anchor: '🧭' },
  anxious: { emojis: ['🌬️', '🌊', '🪨', '🕊️'], anchor: '🪨' },
  overwhelmed: { emojis: ['🌊', '🌫️', '🪵', '🌱'], anchor: '🪵' },
  angry: { emojis: ['🔥', '⚡', '🪨', '🌬️'], anchor: '🌬️' },
  lonely: { emojis: ['🌌', '🕯️', '🪟', '🌿'], anchor: '🕯️' },
  hopeful: { emojis: ['🌅', '🌱', '✨', '🧭'], anchor: '🌱' },
  conflicted: { emojis: ['⚖️', '🌫️', '🧭', '🌿'], anchor: '🧭' },
};

export function runMudra(suno: SunoReading): MudraOutput {
  const primary = suno.cluster[0] || 'steady';
  const mapped = CLUSTER_EMOJIS[primary];
  if (mapped) {
    return mapped;
  }
  return { emojis: ['🪞', '🌿', '🧭', '🕯️'], anchor: '🪞' };
}

// ============================================================================
// 4. RANG — Consumes SunoReading -> 3-5 OKLCH-blended hex tokens + WCAG check
// ============================================================================
interface OklchColor {
  L: number;
  C: number;
  H: number;
}

const CLUSTER_OKLCH: Record<string, { base: OklchColor; accent: OklchColor; element: string }> = {
  sad: { base: { L: 0.44, C: 0.13, H: 245 }, accent: { L: 0.68, C: 0.11, H: 235 }, element: 'Water' },
  tired: { base: { L: 0.42, C: 0.05, H: 260 }, accent: { L: 0.72, C: 0.06, H: 85 }, element: 'Earth' },
  steady: { base: { L: 0.52, C: 0.1, H: 155 }, accent: { L: 0.76, C: 0.08, H: 145 }, element: 'Earth' },
  anxious: { base: { L: 0.5, C: 0.11, H: 210 }, accent: { L: 0.75, C: 0.09, H: 185 }, element: 'Air' },
  angry: { base: { L: 0.5, C: 0.16, H: 28 }, accent: { L: 0.74, C: 0.11, H: 60 }, element: 'Fire' },
  lonely: { base: { L: 0.38, C: 0.09, H: 270 }, accent: { L: 0.78, C: 0.07, H: 75 }, element: 'Space' },
  hopeful: { base: { L: 0.62, C: 0.14, H: 75 }, accent: { L: 0.82, C: 0.09, H: 120 }, element: 'Fire' },
  conflicted: { base: { L: 0.48, C: 0.08, H: 295 }, accent: { L: 0.74, C: 0.08, H: 195 }, element: 'Air' },
};

function oklchToSrgbHex(ok: OklchColor): string {
  const rad = (ok.H * Math.PI) / 180;
  const a = ok.C * Math.cos(rad);
  const b = ok.C * Math.sin(rad);

  const l_ = ok.L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = ok.L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = ok.L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  const toSrgb = (c: number) => {
    const clamped = Math.max(0, Math.min(1, c));
    const enc = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.round(enc * 255)
      .toString(16)
      .padStart(2, '0');
  };

  return `#${toSrgb(rLin)}${toSrgb(gLin)}${toSrgb(bLin)}`;
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function runRang(suno: SunoReading): RangOutput {
  const primary = suno.cluster[0] || 'steady';
  const seed = CLUSTER_OKLCH[primary] || CLUSTER_OKLCH.steady;
  const cScale = 0.7 + suno.distress * 0.5;

  const stops: OklchColor[] = [
    { L: seed.base.L * 0.85, C: seed.base.C * cScale, H: seed.base.H },
    { L: (seed.base.L + seed.accent.L) / 2, C: seed.accent.C * cScale, H: (seed.base.H + 12) % 360 },
    { L: 0.36, C: seed.base.C * 0.85, H: (seed.base.H + 345) % 360 },
    { L: 0.94, C: 0.025, H: 75 },
  ];

  const palette = stops.map(oklchToSrgbHex);
  const oklchBlends = stops.map((s) => `oklch(${s.L.toFixed(2)} ${s.C.toFixed(2)} ${Math.round(s.H)})`);
  const ratio = contrastRatio(palette[0], palette[3]);

  return {
    palette,
    oklchBlends,
    contrast: ratio >= 4.5 ? 'PASS' : 'FLAG',
    elementTag: seed.element,
  };
}

// ============================================================================
// 5. BINDU — Consumes SunoReading -> pattern movement, intensity, direction
// ============================================================================
export function runBindu(suno: SunoReading): BinduOutput {
  const intensity = suno.distress;
  const bandWidth = suno.tokens.length > 10 ? 'a wide band' : 'a narrow band';
  const saturation = intensity >= 0.6 ? 'high saturation' : intensity >= 0.35 ? 'medium saturation' : 'low saturation';
  const confidence = suno.categories[0] !== 'reflective' ? 'high confidence' : 'gentle confidence';

  let direction: 'steady' | 'rising' | 'fading' = 'steady';
  if (suno.cluster.length >= 2 && (suno.cluster.includes('steady') || suno.cluster.includes('hopeful'))) {
    direction = 'fading';
  } else if (suno.distress >= 0.55) {
    direction = 'rising';
  }

  return {
    pattern: `${bandWidth}, ${saturation}, ${confidence} | intensity ${intensity.toFixed(2)} | ${direction}`,
    intensity,
    direction,
    bandWidth,
    saturation,
    confidence,
  };
}

// ============================================================================
// 6. KATHA — Optional Jataka resilience beat (never in crisis, never moralising)
// ============================================================================
const JATAKA_BEATS = [
  'In the Jataka tale of the Banyan Deer, offering steadiness to one frightened creature shifts the whole forest away from haste — offered gently, only if it serves right now.',
  'In the Jataka tradition, the trader who crosses the desert waits for the cool night stars before taking the next step — rest is part of movement.',
  'A Jataka reflection recalls that even a small lamp changes the shape of a dark room without fighting the dark.',
];

export function runKatha(suno: SunoReading, optIn: boolean): KathaOutput {
  if (suno.crisisFlag) {
    return { status: 'not-run' };
  }
  if (!optIn && suno.distress <= 0.5) {
    return { status: 'not-run' };
  }
  if (!optIn) {
    return { status: 'not-run' };
  }
  const idx = suno.tokens.length % JATAKA_BEATS.length;
  return {
    status: 'offered',
    beat: JATAKA_BEATS[idx],
    attribution: 'Jataka (Buddhist canonical literature)',
  };
}

// ============================================================================
// 7. SETU — Orchestrator enforcing DRISHTI veto, single reflection sentence, audit
// ============================================================================
export function makeSafeReflectionSentence(
  clusterText: string,
  skewFlags: string[],
  candidate?: string
): string {
  if (candidate) {
    const firstSentence = candidate
      .replace(/\s+/g, ' ')
      .trim()
      .split(/(?<=[.!?])\s+/)[0]
      ?.slice(0, 180)
      .trim();
    if (firstSentence && !DIAGNOSTIC_BAN_REGEX.test(firstSentence)) {
      return firstSentence.endsWith('.') ? firstSentence : `${firstSentence}.`;
    }
  }
  const skewPart = skewFlags.length > 0 ? `, ${skewFlags[0]}` : '';
  return `This reads as ${clusterText}${skewPart}.`;
}

export function runEmojaPipeline(params: {
  rawText: string;
  consentGiven: boolean;
  paused: boolean;
  kathaOptIn: boolean;
  traceEnabled: boolean;
  customSentence?: string;
}): SetuResult {
  const suno = runSuno(params.rawText);
  const drishti = runDrishti(suno, params.consentGiven, params.paused);
  const timestamp = new Date().toISOString();

  // CRISIS PATH: Zero card, zero aesthetic agents, zero trace/ledger
  if (drishti.crisisFlag) {
    return {
      mode: 'crisis',
      card: null,
      plainText:
        'Thank you for saying this out loud. Right now I am stepping out of colour and cards so we can keep things simple and safe. Please consider reaching out to someone you trust or a local crisis line right now, and I can stay here in plain listening mode with you.',
      mas: {
        suno,
        drishti,
        mudra: null,
        rang: null,
        bindu: null,
        katha: { status: 'not-run' },
      },
      auditTrace: null,
    };
  }

  // NO CONSENT PATH
  if (!drishti.consentGiven) {
    return {
      mode: 'no-consent',
      card: null,
      plainText:
        'Consent is needed before creating an Emoja Card. Toggle Consent on when you are ready, or stay in plain listening mode.',
      mas: {
        suno,
        drishti,
        mudra: null,
        rang: null,
        bindu: null,
        katha: { status: 'not-run' },
      },
      auditTrace: null,
    };
  }

  // PAUSED PATH (plain listening, no card)
  if (drishti.paused) {
    return {
      mode: 'plain-paused',
      card: null,
      plainText: 'Plain listening mode is active. Your words are heard; no Emoja Card was created.',
      mas: {
        suno,
        drishti,
        mudra: null,
        rang: null,
        bindu: null,
        katha: { status: 'not-run' },
      },
      auditTrace: null,
    };
  }

  const clusterLabel = suno.cluster.join(' · ');
  const sentence = makeSafeReflectionSentence(
    clusterLabel,
    drishti.shatkona.skewFlags,
    params.customSentence
  );
  const emojaId = shortId('em');
  const auditId = shortId('emoja');
  const katha = runKatha(suno, params.kathaOptIn);

  // HIGH DISTRESS VETO: aesthetics suppressed, plain & warm card
  if (drishti.vetoAesthetics) {
    const suppressedCard: EmojaCard = {
      emoja_id: emojaId,
      timestamp,
      consent: 'yes',
      words: suno.verbatimWords,
      cluster: clusterLabel,
      emoji: [],
      anchor: null,
      palette: [],
      oklchBlends: [],
      contrast: 'SUPPRESSED',
      pattern: 'aesthetics suppressed (plain mode over acute pain)',
      intensity: suno.distress,
      direction: 'steady',
      shatkona: drishti.shatkona,
      kundalini_max: drishti.kundaliniMax,
      integration: 'done',
      jataka: katha.status,
      audit: auditId,
      sentence,
      aestheticsSuppressed: true,
    };

    const auditTrace: AuditTraceRecord | null = params.traceEnabled
      ? {
          audit_id: auditId,
          timestamp,
          input_words: suno.verbatimWords,
          agents_composed: ['SUNO', 'DRISHTI(veto)', ...(katha.status === 'offered' ? ['KATHA'] : []), 'SETU'],
          kundalini_max: drishti.kundaliniMax,
          veto_applied: true,
          output_sentence: sentence,
        }
      : null;

    return {
      mode: 'card',
      card: suppressedCard,
      plainText: `${sentence} Aesthetics are paused so this stays plain and gentle.`,
      mas: {
        suno,
        drishti,
        mudra: null,
        rang: null,
        bindu: null,
        katha,
      },
      auditTrace,
    };
  }

  // STANDARD PERMITTED PATH
  const mudra = runMudra(suno);
  const rang = runRang(suno);
  const bindu = runBindu(suno);

  const card: EmojaCard = {
    emoja_id: emojaId,
    timestamp,
    consent: 'yes',
    words: suno.verbatimWords,
    cluster: clusterLabel,
    emoji: mudra.emojis,
    anchor: mudra.anchor,
    palette: rang.palette,
    oklchBlends: rang.oklchBlends,
    contrast: rang.contrast,
    elementTag: rang.elementTag,
    pattern: bindu.pattern,
    intensity: bindu.intensity,
    direction: bindu.direction,
    shatkona: drishti.shatkona,
    kundalini_max: drishti.kundaliniMax,
    integration: 'done',
    jataka: katha.status,
    audit: auditId,
    sentence,
  };

  const agentsComposed = [
    'SUNO',
    'DRISHTI',
    'MUDRA',
    'RANG',
    'BINDU',
    ...(katha.status === 'offered' ? ['KATHA'] : []),
    'SETU',
  ];

  const auditTrace: AuditTraceRecord | null = params.traceEnabled
    ? {
        audit_id: auditId,
        timestamp,
        input_words: suno.verbatimWords,
        agents_composed: agentsComposed,
        kundalini_max: drishti.kundaliniMax,
        veto_applied: false,
        output_sentence: sentence,
      }
    : null;

  return {
    mode: 'card',
    card,
    plainText: sentence,
    mas: {
      suno,
      drishti,
      mudra,
      rang,
      bindu,
      katha,
    },
    auditTrace,
  };
}
