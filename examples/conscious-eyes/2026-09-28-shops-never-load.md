# The trip plan now finishes looking up shops instead of spinning

- Report: screenshot feedback (Apple report ID removed)
- Sent: 2026-09-28, build 2, iPhone18_1, iOS 26.7

## What the tester wrote

> It doesn’t work

## How it was read

- Screen: Your trip — Where to go
- Trying to: See which nearby shops to visit for a three-item shopping list (yogurt, milk, eggs).
- What went wrong: Under "Shops near you" there is only a spinner and "Looking up shops around you..."; no shop is listed, and the status bar shows no location arrow.
- Expected: A list of nearby shops with distance and opening hours.
- Kind: bug · evidence: screenshot shows it · confidence: medium

## Where it is in the code

Screen file: `app/shop-plan.tsx`

- "Where to go" → `app/shop-plan.tsx:182`
- "YOUR TRIP" → `app/shop-plan.tsx:180`
- "YOUR LIST" → `app/shop-plan.tsx:194`
- "SHOPS NEAR YOU" → `app/shop-plan.tsx:224`
- "Looking up shops around you..." → `app/shop-plan.tsx:65`

## Decision

**Fix automatically** — bug, medium confidence, screen found in the code.

## Outcome

- Cause: The shop lookup could hang forever: the map server had started answering 406 to anonymous requests, and a stalled request never timed out.
- Fix: commit `f2ae822`, first shipped in build 3
- Kept fixed by: a 9-second deadline per server, tested in src/services/__tests__/stores.test.ts, plus a guard in verify.sh
