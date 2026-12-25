export interface ScoreRow {
  name: string;
  score: number;
}

const KEY = 'pantheon-pinball:scores';
const KEEP = 8;

const isRow = (value: unknown): value is ScoreRow => {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.name === 'string' && typeof row.score === 'number';
};

/** Real scores from this device only. An empty table stays empty. */
export function loadScores(): ScoreRow[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isRow).slice(0, KEEP) : [];
  } catch {
    return [];
  }
}

export const isHighScore = (rows: ScoreRow[], score: number): boolean => score > 0 && (rows.length < KEEP || score > rows[rows.length - 1]!.score);

export function insertScore(rows: ScoreRow[], row: ScoreRow): ScoreRow[] {
  return [...rows, row].sort((a, b) => b.score - a.score).slice(0, KEEP);
}

export function saveScores(rows: ScoreRow[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // Storage can be full or blocked. The score still shows for this visit.
  }
}
