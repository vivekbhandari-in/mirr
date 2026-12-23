# Design system
Mood: a quiet paper notebook. Monochrome, soft, spacious.

## Colour tokens
| Token | Light | Dark |
|---|---|---|
| bg | #F5F5F5 | #101010 |
| card | #FFFFFF | #1B1B1B |
| ink | #202020 | #F1F1F1 |
| muted | #6F6F6F | #A0A0A0 |
| line | #E8E8E8 | #2C2C2C |
Primary button: ink background, bg text.

## Type
Poppins (UI and writing) and Playfair Display italic (tagline and prompts only). Sizes: 13, 16, 26.

## Shape
Cards 24px radius, buttons fully rounded, 8px spacing grid, very soft shadows.
Bottom nav: floating pill, exactly Home, Journal, Settings, each with a Lucide icon and label; ink pill slides to the active tab.

## Motion (answers an action; 150-550ms)
- Open note: editor rises from the bottom; greeting and dates slide up; nav slides down.
- Back: editor slides down; greeting and dates return from the top.
- Buttons press to 0.94 scale. Screens fade and rise slightly.
- Respect prefers-reduced-motion.

## Emotional touches
- Faint mirror reflection under the user's name.
- After closing a saved entry: "Kept. This page is yours."

## UX rules
- Touch targets at least 48px (44px for calendar days), well spaced.
- Back button on every screen except the Home root.
- Empty states give a helpful line and a next action.
- Show loading, saving, saved and failed states.
- Show form errors beside the input.
- Confirm before deleting anything.
- Advanced settings sit in an expandable section.
- One clear primary action per screen. Three colour roles only.
