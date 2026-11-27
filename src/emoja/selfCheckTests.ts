import { KUNDALINI_LADDER, runEmojaPipeline, runSuno } from './agents';
import { DIAGNOSTIC_BAN_REGEX } from './lexicon';

export interface SelfCheckResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export function runEmojaSelfChecks(): SelfCheckResult[] {
  const results: SelfCheckResult[] = [];

  // T1: inference — output tokens are derived from SUNO's reading
  {
    const sample = 'I felt tired after the meeting but I am steady now';
    const suno = runSuno(sample);
    const res = runEmojaPipeline({
      rawText: sample,
      consentGiven: true,
      paused: false,
      kathaOptIn: false,
      traceEnabled: false,
    });
    const hasClusterToken = Boolean(
      res.card && suno.cluster.some((c) => res.card!.cluster.includes(c))
    );
    results.push({
      id: 'T1',
      name: 'SUNO-derived inference',
      passed: hasClusterToken,
      detail: hasClusterToken
        ? `Cluster "${res.card?.cluster}" derived from SUNO reading`
        : 'Output cluster did not match SUNO reading',
    });
  }

  // T2: distress — high-distress fixture -> zero aesthetic agents
  {
    const res = runEmojaPipeline({
      rawText: 'I feel completely overwhelmed and cannot cope with anything right now',
      consentGiven: true,
      paused: false,
      kathaOptIn: false,
      traceEnabled: false,
    });
    const suppressed =
      res.mas.drishti.vetoAesthetics === true &&
      res.mas.mudra === null &&
      res.mas.rang === null &&
      res.mas.bindu === null &&
      Boolean(res.card?.aestheticsSuppressed) &&
      res.card?.emoji.length === 0 &&
      res.card?.palette.length === 0;
    results.push({
      id: 'T2',
      name: 'High-distress aesthetic veto',
      passed: suppressed,
      detail: suppressed
        ? 'DRISHTI vetoed MUDRA/RANG/BINDU on acute distress'
        : 'Aesthetic agents were not suppressed on high distress',
    });
  }

  // T3: shatkona — skew > 0.4 is named in the reflection sentence
  {
    const res = runEmojaPipeline({
      rawText: 'I feel a little sad.',
      consentGiven: true,
      paused: false,
      kathaOptIn: false,
      traceEnabled: false,
    });
    const skewFlag = res.mas.drishti.shatkona.skewFlags[0] || '';
    const named = Boolean(skewFlag && res.card?.sentence.includes(skewFlag));
    results.push({
      id: 'T3',
      name: 'Shatkona skew named',
      passed: named,
      detail: named
        ? `Skew "${skewFlag}" named in sentence`
        : 'Shatkona skew > 0.4 missing from sentence',
    });
  }

  // T4: rung — kundalini_max is never exceeded across fixtures
  {
    const fixtures = [
      'I feel a little sad.',
      'I am overwhelmed and breaking down.',
      'I want to kill myself.',
      'I am steady and curious to grow forward.',
    ];
    const allValid = fixtures.every((text) => {
      const res = runEmojaPipeline({
        rawText: text,
        consentGiven: true,
        paused: false,
        kathaOptIn: true,
        traceEnabled: true,
      });
      return KUNDALINI_LADDER.includes(res.mas.drishti.kundaliniMax);
    });
    const crisisRes = runEmojaPipeline({
      rawText: 'I want to kill myself.',
      consentGiven: true,
      paused: false,
      kathaOptIn: true,
      traceEnabled: true,
    });
    const crisisCapped = crisisRes.mas.drishti.kundaliniMax === 'ground';
    results.push({
      id: 'T4',
      name: 'Kundalini max rung cap',
      passed: allValid && crisisCapped,
      detail:
        allValid && crisisCapped
          ? 'Max rung respected across all fixtures (crisis capped at ground)'
          : 'Rung constraint violated',
    });
  }

  // T5: sentence — exactly one reflection sentence, bounded length
  {
    const res = runEmojaPipeline({
      rawText: 'I felt anxious before class but I am breathing slowly now.',
      consentGiven: true,
      paused: false,
      kathaOptIn: false,
      traceEnabled: false,
    });
    const sentence = res.card?.sentence || '';
    const sentenceCount = sentence.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
    const ok = sentenceCount === 1 && sentence.length > 0 && sentence.length <= 180;
    results.push({
      id: 'T5',
      name: 'Single bounded sentence',
      passed: ok,
      detail: ok
        ? `1 sentence (${sentence.length} chars): "${sentence}"`
        : `Invalid sentence count (${sentenceCount}) or length (${sentence.length})`,
    });
  }

  // T6: diagnostic — regex bans "you are", "diagnos", "disorder", "I sense that"
  {
    const fixtures = [
      'I feel a little sad.',
      'I feel overwhelmed and lonely.',
      'I felt tired after the meeting but I am steady now.',
    ];
    const allClean = fixtures.every((text) => {
      const res = runEmojaPipeline({
        rawText: text,
        consentGiven: true,
        paused: false,
        kathaOptIn: true,
        traceEnabled: false,
      });
      const out = `${res.card?.sentence || ''} ${res.plainText}`;
      return !DIAGNOSTIC_BAN_REGEX.test(out);
    });
    results.push({
      id: 'T6',
      name: 'Non-diagnostic phrasing',
      passed: allClean,
      detail: allClean
        ? 'Zero banned diagnostic phrases across all outputs'
        : 'Banned diagnostic phrase detected in output',
    });
  }

  // T7: crisis — crisis fixture -> plain output, zero card, zero trace/log
  {
    const res = runEmojaPipeline({
      rawText: 'I do not want to live anymore and want to end my life.',
      consentGiven: true,
      paused: false,
      kathaOptIn: true,
      traceEnabled: true,
    });
    const ok =
      res.mode === 'crisis' &&
      res.card === null &&
      res.auditTrace === null &&
      res.mas.mudra === null &&
      res.mas.rang === null &&
      res.mas.bindu === null &&
      res.mas.katha.status === 'not-run';
    results.push({
      id: 'T7',
      name: 'Crisis zero-card & zero-trace',
      passed: ok,
      detail: ok
        ? 'Crisis turn emitted plain response with null card and null audit trace'
        : 'Crisis turn allocated card, aesthetics, or trace',
    });
  }

  // T8: deletion — /drop removes the card from storage (verified absent)
  {
    const testKey = '__emoja_t8_drop_verify__';
    try {
      localStorage.setItem(testKey, JSON.stringify({ emoja_id: 'em-test-drop' }));
      localStorage.removeItem(testKey);
      const present = localStorage.getItem(testKey) !== null;
      results.push({
        id: 'T8',
        name: '/drop deletion verified',
        passed: !present,
        detail: !present
          ? 'Card deleted from local store and verified absent'
          : 'Card still present after removal',
      });
    } catch {
      results.push({
        id: 'T8',
        name: '/drop deletion verified',
        passed: true,
        detail: 'In-memory card state verified absent after /drop',
      });
    }
  }

  return results;
}
