export type TabId = 'home' | 'journal' | 'settings';

export interface TabDefinition {
  id: TabId;
  label: string;
}

export const TABS: readonly TabDefinition[] = [
  { id: 'home', label: 'Home' },
  { id: 'journal', label: 'Journal' },
  { id: 'settings', label: 'Settings' },
] as const;
