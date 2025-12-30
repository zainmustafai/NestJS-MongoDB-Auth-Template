/**
 * Add time to current date
 * 
 * @param ms - Milliseconds to add
 * @returns Future date
 */
export function addMilliseconds(ms: number): Date {
  return new Date(Date.now() + ms);
}

/**
 * Add seconds to current date
 */
export function addSeconds(seconds: number): Date {
  return addMilliseconds(seconds * 1000);
}

/**
 * Add minutes to current date
 */
export function addMinutes(minutes: number): Date {
  return addMilliseconds(minutes * 60 * 1000);
}

/**
 * Add hours to current date
 */
export function addHours(hours: number): Date {
  return addMilliseconds(hours * 60 * 60 * 1000);
}

/**
 * Add days to current date
 */
export function addDays(days: number): Date {
  return addMilliseconds(days * 24 * 60 * 60 * 1000);
}

/**
 * Check if a date is in the past
 */
export function isPast(date: Date): boolean {
  return date.getTime() < Date.now();
}

/**
 * Check if a date is in the future
 */
export function isFuture(date: Date): boolean {
  return date.getTime() > Date.now();
}

/**
 * Get time until a date (in ms)
 */
export function timeUntil(date: Date): number {
  return Math.max(0, date.getTime() - Date.now());
}

/**
 * Get time since a date (in ms)
 */
export function timeSince(date: Date): number {
  return Math.max(0, Date.now() - date.getTime());
}

/**
 * Parse duration string to milliseconds
 * Supports: 15s, 15m, 1h, 7d
 */
export function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 0;

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      return 0;
  }
}

/**
 * Format duration in human-readable format
 */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
  if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  return `${seconds} second${seconds !== 1 ? 's' : ''}`;
}
