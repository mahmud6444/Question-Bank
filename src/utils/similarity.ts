import { Question } from '../types';

export interface DuplicateMatch {
  question: Question;
  score: number; // 0 to 1
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'of', 'in', 'on', 'at', 'to',
  'for', 'with', 'by', 'from', 'as', 'that', 'this', 'which', 'following',
  'most', 'likely', 'patient', 'presents', 'history', 'year', 'old', 'man',
  'woman', 'child', 'boy', 'girl', 'and', 'or', 'be', 'has', 'have', 'had',
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

function getBigrams(str: string): Set<string> {
  const clean = str.toLowerCase().replace(/[^a-z0-9]/g, '');
  const bigrams = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    bigrams.add(clean.slice(i, i + 2));
  }
  return bigrams;
}

export function computeStemSimilarity(a: string, b: string): number {
  const trimmedA = a.trim().toLowerCase();
  const trimmedB = b.trim().toLowerCase();
  if (!trimmedA || !trimmedB) return 0;
  if (trimmedA === trimmedB) return 1;

  const tokensA = new Set(normalizeTokens(trimmedA));
  const tokensB = new Set(normalizeTokens(trimmedB));

  let tokenIntersection = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) tokenIntersection++;
  });
  const tokenUnion = tokensA.size + tokensB.size - tokenIntersection;
  const jaccard = tokenUnion > 0 ? tokenIntersection / tokenUnion : 0;

  const biA = getBigrams(trimmedA);
  const biB = getBigrams(trimmedB);
  let biIntersect = 0;
  biA.forEach((bg) => {
    if (biB.has(bg)) biIntersect++;
  });
  const dice = biA.size + biB.size > 0 ? (2 * biIntersect) / (biA.size + biB.size) : 0;

  return Math.min(1, jaccard * 0.65 + dice * 0.35);
}

export function findSimilarQuestions(
  stem: string,
  bank: Question[],
  excludeId?: string,
  threshold = 0.36
): DuplicateMatch[] {
  if (stem.trim().length < 18) return [];
  const matches: DuplicateMatch[] = [];

  for (const q of bank) {
    if (excludeId && q.id === excludeId) continue;
    const score = computeStemSimilarity(stem, q.stem);
    if (score >= threshold) {
      matches.push({ question: q, score });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}
