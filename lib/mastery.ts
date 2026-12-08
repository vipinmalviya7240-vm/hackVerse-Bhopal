import type {
  Concept,
  ConfidenceFlag,
  ConfidenceLevel,
  LanguageMode,
  MasteryLevel,
} from './types';

/**
 * Pure mastery + confidence update rule. Only quiz answers call this—Ask Buddy chat never does.
 * - Wrong + Sure      -> mastery 'weak', confidenceFlag 'misconception' (highest re-test priority)
 * - Wrong + other     -> mastery 'weak'
 * - Right + Guessing  -> NOT counted as strong (caps at 'okay', confidenceFlag 'lucky_guess')
 * - Diagnostic right  -> 'okay' (verified once)
 * - Remediation right -> 1st confident right on weak -> 'okay'; 2nd confident right (or 1 on okay) -> 'strong'
 */
export function updateConceptMastery(
  concept: Concept,
  isCorrect: boolean,
  phase: 'diagnostic' | 'remediation',
  confidence: ConfidenceLevel,
  wrongSummary?: string
): Concept {
  const attempts = concept.attempts + 1;
  const correctCount = concept.correctCount + (isCorrect ? 1 : 0);

  if (!isCorrect) {
    const nextFlag: ConfidenceFlag =
      confidence === 'sure'
        ? 'misconception'
        : concept.confidenceFlag === 'misconception'
          ? 'misconception'
          : null;

    return {
      ...concept,
      attempts,
      correctCount,
      remediationStreak: 0,
      mastery: 'weak',
      confidenceFlag: nextFlag,
      lastWrongSummary: wrongSummary ?? concept.lastWrongSummary,
    };
  }

  // Right + Guessing: never counted as Strong, tagged as lucky guess for re-testing
  if (confidence === 'guessing') {
    const nextMastery: MasteryLevel =
      concept.mastery === 'strong' ? 'okay' : 'okay';
    return {
      ...concept,
      attempts,
      correctCount,
      remediationStreak: Math.min(concept.remediationStreak, 1),
      mastery: nextMastery,
      confidenceFlag: 'lucky_guess',
    };
  }

  // Confident (Sure or Unsure) correct answer clears misconception/lucky_guess flag
  if (phase === 'diagnostic') {
    const nextMastery: MasteryLevel =
      concept.mastery === 'strong' ? 'strong' : 'okay';
    return {
      ...concept,
      attempts,
      correctCount,
      mastery: nextMastery,
      confidenceFlag: null,
    };
  }

  // Remediation drill answer is correct (and not a guess)
  const nextStreak = concept.remediationStreak + 1;
  let nextMastery: MasteryLevel = concept.mastery;

  if (concept.mastery === 'weak') {
    nextMastery = nextStreak >= 2 ? 'strong' : 'okay';
  } else if (concept.mastery === 'okay' || concept.mastery === 'unassessed') {
    nextMastery = 'strong';
  }

  return {
    ...concept,
    attempts,
    correctCount,
    remediationStreak: nextStreak,
    mastery: nextMastery,
    confidenceFlag: null,
  };
}

/**
 * Re-testing priority order (lower number = higher priority):
 * 0. Misconception (Wrong + Sure) — highest priority to fix
 * 1. Weak (other wrong answers)
 * 2. Lucky guess (Right + Guessing — not counted as Strong)
 * 3. Okay (verified once, ready to strengthen)
 * 4. Unassessed
 * 5. Strong
 */
export function getRetestPriority(concept: Concept): number {
  if (concept.mastery === 'weak' && concept.confidenceFlag === 'misconception') {
    return 0;
  }
  if (concept.mastery === 'weak') {
    return 1;
  }
  if (concept.confidenceFlag === 'lucky_guess') {
    return 2;
  }
  if (concept.mastery === 'okay') {
    return 3;
  }
  if (concept.mastery === 'unassessed') {
    return 4;
  }
  return 5;
}

export function sortConceptsForRetesting(concepts: Concept[]): Concept[] {
  return [...concepts].sort(
    (a, b) => getRetestPriority(a) - getRetestPriority(b)
  );
}

export function getWeakestConcept(concepts: Concept[]): Concept | null {
  if (concepts.length === 0) return null;
  const ordered = sortConceptsForRetesting(concepts);
  // If everything is unassessed, return first in study order
  if (ordered.every((c) => c.mastery === 'unassessed')) {
    return concepts[0] ?? null;
  }
  return ordered[0] ?? null;
}

export function countByMastery(concepts: Concept[]) {
  return {
    weak: concepts.filter((c) => c.mastery === 'weak').length,
    okay: concepts.filter((c) => c.mastery === 'okay').length,
    strong: concepts.filter((c) => c.mastery === 'strong').length,
    unassessed: concepts.filter((c) => c.mastery === 'unassessed').length,
    misconceptions: concepts.filter((c) => c.confidenceFlag === 'misconception')
      .length,
    luckyGuesses: concepts.filter((c) => c.confidenceFlag === 'lucky_guess')
      .length,
  };
}

export function buildBuddyOpener(
  concepts: Concept[],
  sourceTitle: string,
  language: LanguageMode
): string {
  const target = getWeakestConcept(concepts);

  if (!target) {
    return language === 'hinglish'
      ? `Hey! Main tumhara study buddy hoon for "${sourceTitle}". Koi bhi concept poochho — hum step-by-step samjhenge.`
      : `Hi! I'm your study buddy for "${sourceTitle}". Ask me about any concept and we'll walk through it step by step.`;
  }

  if (target.confidenceFlag === 'misconception') {
    return language === 'hinglish'
      ? `Maine ek high-priority **Misconception** pakda hai: **"${target.title}"** (tum sure the, par answer galat nikla). Chalo sabse pehle isko chhote steps mein clear karte hain — kya hum basic difference se shuru karein?`
      : `I spotted a high-priority **Misconception** on **"${target.title}"** (you felt sure, but it turned out wrong). Let's clear that up first in small steps—want me to break down why that common trap happens?`;
  }

  if (target.mastery === 'weak') {
    return language === 'hinglish'
      ? `Maine dekha ki **"${target.title}"** abhi tumhara sabse weak spot hai. Chalo isko chhote steps mein clear karte hain — kya hum iske basic idea se shuru karein, ya tum apna doubt batana chahoge?`
      : `I noticed **"${target.title}"** is currently your weakest spot. Want to break it down in small steps together? Tell me what felt tricky, or say "start from basics" and I'll walk you through it.`;
  }

  if (target.confidenceFlag === 'lucky_guess') {
    return language === 'hinglish'
      ? `Tumne **"${target.title}"** sahi guess kiya, par abhi Strong count nahi hua hai. Chalo isko pakka samajh lete hain — ek quick step-by-step intuition check karein?`
      : `You got **"${target.title}"** right by guessing, so it isn't counted as Strong yet. Want a quick step-by-step check to make sure it really sticks?`;
  }

  if (target.mastery === 'unassessed') {
    return language === 'hinglish'
      ? `Ready ho "${sourceTitle}" master karne ke liye? Tum diagnostic quiz try kar sakte ho, ya agar **"${target.title}"** par koi hint chahiye toh yahin poochho (main seedha answer nahi dunga, par sahi direction zaroor dikhaunga!).`
      : `Ready to master "${sourceTitle}"? Go ahead and try the diagnostic quiz—if you get stuck on **"${target.title}"** or any question, ask me here for a step-by-step hint without spoilers.`;
  }

  return language === 'hinglish'
    ? `Badhiya progress! Abhi **"${target.title}"** ko **Strong** banane ka best time hai. Kya is concept ka ek quick intuition check karein?`
    : `Nice progress so far! Want to sharpen **"${target.title}"** from Okay to Strong? Ask me anything about it or say "quiz me" for a quick check-in.`;
}
