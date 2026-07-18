export type PerformanceLogLevel = 'debug' | 'info' | 'warn' | 'error';

const ALLOWED_METADATA_KEYS = new Set([
  'language',
  'method',
  'version',
  'durationMs',
  'outcome',
  'resultCount',
  'markerCount',
  'heapMb',
  'sessions',
  'state',
  'reason',
  'attempt',
  'idle',
  'created',
  'closed',
  'errorName',
]);

export function performanceLog(
  level: PerformanceLogLevel,
  event: string,
  metadata: Record<string, unknown> = {},
): void {
  const safeMetadata: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (
      ALLOWED_METADATA_KEYS.has(key) &&
      (typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean')
    ) {
      safeMetadata[key] = value;
    }
  }

  const label = `[LeetSense][perf] ${event}`;
  if (level === 'debug') console.debug(label, safeMetadata);
  else if (level === 'info') console.info(label, safeMetadata);
  else if (level === 'warn') console.warn(label, safeMetadata);
  else console.error(label, safeMetadata);
}
