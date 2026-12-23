export interface JournalPrompt {
  id: string;
  text: string;
}

export const JOURNAL_PROMPTS: readonly JournalPrompt[] = [
  { id: 'how-was-my-day', text: 'How was my day?' },
  { id: 'made-me-happy', text: 'What made me happy today?' },
  { id: 'on-my-mind', text: 'What is on my mind?' },
  { id: 'learned-today', text: 'What did I learn today?' },
  { id: 'grateful-for', text: 'What am I grateful for?' },
  { id: 'done-differently', text: 'What could I have done differently?' },
] as const;

export function getPromptById(id: string | undefined): JournalPrompt | undefined {
  if (!id) return undefined;
  return JOURNAL_PROMPTS.find((prompt) => prompt.id === id);
}

export function getDailyPrompt(dayOfMonth: number = new Date().getDate()): JournalPrompt {
  const index = Math.abs(dayOfMonth) % JOURNAL_PROMPTS.length;
  return JOURNAL_PROMPTS[index] ?? JOURNAL_PROMPTS[0]!;
}
