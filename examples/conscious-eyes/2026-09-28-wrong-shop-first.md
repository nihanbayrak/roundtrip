# The trip plan only sends you to shops that sell what is on your list

- Report: screenshot feedback (Apple report ID removed)
- Sent: 2026-09-28, build 2, iPhone18_1, iOS 26.7

## What the tester wrote

> I don’t think there is egg and yogurt at dm

## How it was read

- Screen: Your trip — Where to go
- Trying to: Find out where to buy yogurt, milk and eggs.
- What went wrong: The plan lists the drugstore dm as stop 1 for a list of yogurt, milk and eggs, starred as "One of your preferred stores". The tester says dm does not sell eggs or yogurt.
- Expected: Only shops that sell the items on the list, with food shops first.
- Kind: wrong or missing data · evidence: screenshot shows it · confidence: high

## Where it is in the code

Screen file: `app/shop-plan.tsx`

- "Where to go" → `app/shop-plan.tsx:182`
- "SHOPS NEAR YOU" → `app/shop-plan.tsx:224`
- "One of your preferred stores" → `app/shop-plan.tsx:155`
- "Hours unknown" → `src/services/stores.ts:185`
- "DIRECTIONS" → `app/shop-plan.tsx:159`

## Decision

**Fix automatically** — wrong or missing data, high confidence, screen found in the code.

## Outcome

- Cause: The plan ranked every nearby shop without asking what that kind of shop sells, and preferred stores defaulted to REWE and dm.
- Fix: commit `f2ae822`, first shipped in build 3
- Kept fixed by: src/services/__tests__/shopFit.test.ts, and UI flow 09 which replays the tester's own list
