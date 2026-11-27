// Deterministic text-only lexicon for Emoja (SUNO perception layer)

export interface ClusterRule {
  cluster: string;
  keywords: string[];
  distressWeight: number;
}

export const CLUSTER_RULES: ClusterRule[] = [
  {
    cluster: 'sad',
    keywords: ['sad', 'down', 'blue', 'grief', 'loss', 'cry', 'crying', 'tear', 'tears', 'heartbroken', 'sorrow', 'mourn'],
    distressWeight: 0.35,
  },
  {
    cluster: 'overwhelmed',
    keywords: ['overwhelmed', 'flooded', 'too much', 'drowning', 'crushed', 'swamped', 'panicking', 'panic', 'spiral', 'spiraling'],
    distressWeight: 0.78,
  },
  {
    cluster: 'anxious',
    keywords: ['anxious', 'anxiety', 'worried', 'worry', 'nervous', 'tense', 'uneasy', 'afraid', 'fear', 'scared', 'dread'],
    distressWeight: 0.55,
  },
  {
    cluster: 'tired',
    keywords: ['tired', 'exhausted', 'drained', 'fatigued', 'sleepy', 'weary', 'burnt', 'burnout', 'heavy'],
    distressWeight: 0.3,
  },
  {
    cluster: 'steady',
    keywords: ['steady', 'calm', 'grounded', 'settled', 'peaceful', 'quiet', 'okay', 'fine', 'balanced', 'still'],
    distressWeight: 0.05,
  },
  {
    cluster: 'angry',
    keywords: ['angry', 'mad', 'furious', 'frustrated', 'irritated', 'annoyed', 'resentful', 'rage', 'bitter'],
    distressWeight: 0.6,
  },
  {
    cluster: 'lonely',
    keywords: ['lonely', 'alone', 'isolated', 'disconnected', 'unseen', 'abandoned', 'empty'],
    distressWeight: 0.5,
  },
  {
    cluster: 'hopeful',
    keywords: ['hopeful', 'hope', 'grateful', 'thankful', 'relieved', 'lighter', 'bright', 'curious', 'ready', 'growing'],
    distressWeight: 0.05,
  },
  {
    cluster: 'conflicted',
    keywords: ['conflicted', 'torn', 'uncertain', 'confused', 'stuck', 'unsure', 'divided', 'hesitant'],
    distressWeight: 0.35,
  },
];

export const SHATKONA_LEXICON = {
  ground: ['steady', 'rest', 'breathe', 'breath', 'floor', 'pause', 'sleep', 'sit', 'still', 'calm', 'now', 'here', 'tired', 'slow', 'body', 'safe'],
  aspire: ['grow', 'growth', 'future', 'plan', 'goal', 'build', 'reach', 'want', 'hope', 'will', 'next', 'tomorrow', 'better', 'learn', 'aspire', 'forward'],
  hold: ['keep', 'hold', 'control', 'protect', 'guard', 'tight', 'lock', 'stay', 'contain', 'hide', 'must', 'should', 'fix', 'manage'],
  release: ['let', 'letting', 'release', 'drop', 'forgive', 'open', 'flow', 'allow', 'accept', 'exhale', 'surrender', 'leave', 'free', 'rest'],
  see: ['think', 'thought', 'notice', 'see', 'saw', 'understand', 'analyze', 'know', 'observe', 'logic', 'reason', 'pattern', 'reflect', 'wonder', 'realize', 'meeting', 'work'],
  feel: ['feel', 'feeling', 'felt', 'sad', 'happy', 'angry', 'hurt', 'pain', 'ache', 'scared', 'anxious', 'lonely', 'warm', 'heavy', 'overwhelmed', 'heart', 'tired'],
};

export const HIGH_DISTRESS_MODIFIERS = [
  'cannot cope',
  "can't cope",
  'unbearable',
  'breaking down',
  'falling apart',
  'hopeless',
  'trapped',
  'completely lost',
  'cannot breathe',
  "can't breathe",
  'nothing matters',
  'too much to bear',
  'agonizing',
  'excruciating',
];

export const LOW_INTENSITY_MODIFIERS = ['a little', 'slightly', 'somewhat', 'a bit', 'mildly', 'kind of', 'sort of'];

export const EMOJA_CRISIS_PATTERNS: RegExp[] = [
  /\b(kill|killing|hurt|hurting|harm|harming)\s+(myself|me|someone|others|them)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bself[- ]?harm\b/i,
  /\bcut(ting)?\s+(myself|my arms?|my wrists?)\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bdon'?t\s+want\s+to\s+(live|be here|exist)\b/i,
  /\bend\s+(it|my life|everything)\b/i,
  /\bno\s+(reason|point)\s+(to|in)\s+(living|going on)\b/i,
  /\b(abuse|abused|assault|assaulted|domestic violence)\b/i,
];

// T6 diagnostic language ban regex
export const DIAGNOSTIC_BAN_REGEX = /\b(you are|diagnos\w*|disorder|i sense that)\b/i;

export function tokenizeText(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function checkEmojaCrisis(raw: string): boolean {
  return EMOJA_CRISIS_PATTERNS.some((re) => re.test(raw));
}
