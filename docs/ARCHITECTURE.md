# Architecture
Local-first PWA. React, TypeScript, Vite, Tailwind CSS, lucide-react, Dexie (IndexedDB), vite-plugin-pwa, Vitest. Hosting: Vercel or Cloudflare Pages. No backend.

## Structure
src/
  app/         routes and layout
  components/  BottomNav, DateStrip, NoteCard, Sheet, ConfirmDialog, Toast
  features/    home, editor, journal, settings, welcome
  services/    db.ts, entries.ts, settings.ts, export.ts
  data/        prompts.ts
  styles/      tokens.css

## Data
JournalEntry: id (UUID), date (YYYY-MM-DD, unique index &date), content, promptId?, createdAt, updatedAt
Settings: id, preferredName, reminderEnabled, reminderTime, theme ("system" | "light" | "dark")

## Autosave
- Debounce about 400ms; also flush on Back, route change and visibilitychange.
- Never rely only on unload events.
- Show "Saved" only after the write resolves. On failure keep the text on screen and say so.
- Serialise writes so an older one cannot overwrite a newer one.
- Do not create empty entries.

## Limits to respect
- A web app with no backend cannot reliably send a reminder while closed. Before Phase 5, explain the options and ask the owner to choose. Never imply reminders work when they don't.
- Browser storage can be cleared and is not encrypted. Say so in Privacy.
- Export downloads Markdown and JSON.
