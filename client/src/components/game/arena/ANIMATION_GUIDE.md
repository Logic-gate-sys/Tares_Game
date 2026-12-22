# Arena animation guide

The arena uses the existing GSAP dependency for short, event-driven feedback. Animation is presentation only; the Go service remains authoritative for game state, scores, and timing.

## Motion triggers

| UI element | Trigger | Motion |
| --- | --- | --- |
| Phase/round clock | Server changes game status or round | Brief vertical settle |
| Scrambled letters | A new server-provided scramble arrives | Staggered tile entrance |
| Typed character | A printable key is pressed in the answer field | Decorative character travels toward the input |
| Live submission | A new accepted word is appended | One-time feed row entrance |
| Player score | Server-provided score changes | Brief score emphasis |
| Player row | A player appears or leaves the current roster | Short entrance or exit |
| Accepted-word toast | Current player's accepted submission arrives | Short entrance and auto-dismiss |
| Match results | Server status becomes FINISHED | Results panel entrance |

The live feed no longer uses an infinite bounce. The timer does not animate on every one-second tick. GSAP tweens use overwrite behavior where updates can arrive rapidly, and component effects kill their active tween during cleanup.

## Accessibility

The `usePrefersReducedMotion` hook follows the operating-system preference and listens for changes. GSAP effects are skipped when reduced motion is requested, and the global CSS media query reduces CSS animation and transition durations. Information remains visible without motion.

## Manual verification

1. Start a match and confirm the clock responds to the countdown/playing and round transitions, but does not move on every timer tick.
2. Wait for the next round and confirm the new scramble tiles enter once.
3. Submit a valid word as the current player and confirm the live-feed entry and accepted-word toast show the actual word and score.
4. Submit several valid words quickly and confirm older feed entries do not restart or overlap.
5. Observe the live score list and confirm only the score that changed receives emphasis. Join and leave with another player and confirm the roster row enters/exits without lingering.
6. Finish a match and confirm the results panel ranks players by descending cumulative score and names the leader.
7. Enable the operating-system reduced-motion setting, reload the arena, and repeat the checks. All information should remain available without decorative movement.
8. Navigate away during an animation and confirm no detached animation elements remain.

## Implementation note

Do not use animation completion to advance game state, accept submissions, or calculate scores. Those decisions belong to the server and must remain independent of animation timing.
