// Runs one advisory audit per game and keeps the games it could not inspect apart from the games with nothing to report.
export interface AdvisoryScan {
  flagged: string[];
  uninspected: string[];
}

export const scanGames = (games: string[], count: (id: string) => number): AdvisoryScan => {
  const flagged: string[] = [];
  const uninspected: string[] = [];
  for (const id of games) {
    try {
      const n = count(id);
      if (n) flagged.push(`${id} ${n}`);
    } catch (e) {
      uninspected.push(`${id} (${e instanceof Error ? e.message : String(e)})`);
    }
  }
  return { flagged, uninspected };
};

export const summarizeScan = (scan: AdvisoryScan, flaggedText: (list: string) => string): string => {
  const parts = [scan.flagged.length ? flaggedText(scan.flagged.join(', ')) : scan.uninspected.length ? '' : 'none'];
  if (scan.uninspected.length) parts.push(`not inspected: ${scan.uninspected.join('; ')}`);
  return parts.filter(Boolean).join('; ');
};
