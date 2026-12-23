/**
 * Calm, zero-pressure opening whispers that rotate daily so a blank page
 * never feels like an intimidating exam.
 */
export const WHISPER_PLACEHOLDERS: readonly string[] = [
  "What's still echoing from today?",
  'One small good moment today?',
  'No need to make sense.',
  'Just one sentence counts.',
  'What feels heavy right now?',
  'What surprised you today?',
  'Write like nobody is reading.',
  'What are you carrying into tomorrow?',
  'Where did your energy go today?',
  'What felt quiet today?',
] as const;

export function getDailyWhisper(dateKey: string): string {
  // Deterministic hash from YYYY-MM-DD so it stays calm and steady all day.
  let sum = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    sum = (sum * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const index = sum % WHISPER_PLACEHOLDERS.length;
  return WHISPER_PLACEHOLDERS[index] ?? WHISPER_PLACEHOLDERS[0]!;
}
