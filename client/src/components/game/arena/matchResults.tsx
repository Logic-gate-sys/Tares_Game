import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { usePrefersReducedMotion } from "../../animation";

type MatchPlayer = {
  id: number;
  name: string;
  cumlativeScore: number;
};

export function MatchResults({ players }: { players: MatchPlayer[] }) {
  const panelRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const rankedPlayers = useMemo(
    () => [...players].sort((a, b) => (b.cumlativeScore - a.cumlativeScore) || (a.id - b.id)),
    [players]
  );
  const winner = rankedPlayers[0];

  useEffect(() => {
    if (!panelRef.current || prefersReducedMotion) return;
    const tween = gsap.fromTo(
      panelRef.current,
      { opacity: 0, y: 18, scale: 0.985 },
      { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: "power2.out", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [prefersReducedMotion]);

  return (
    <section
      ref={panelRef}
      aria-live="polite"
      aria-label="Match results"
      className="w-full border-4 border-deep-ink bg-paper-white p-md neubrutal-shadow"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b-4 border-deep-ink pb-sm">
        <div>
          <p className="font-label-mono text-xs uppercase tracking-widest text-secondary">Final standings</p>
          <h2 className="font-headline-md text-headline-md">MATCH COMPLETE</h2>
        </div>
        {winner && (
          <p className="bg-sky-blue border-2 border-deep-ink px-sm py-xs font-label-bold text-sm">
            WINNER · {winner.name}
          </p>
        )}
      </div>
      {rankedPlayers.length === 0 ? (
        <p className="pt-sm text-sm">No player results were recorded for this match.</p>
      ) : (
        <ol className="mt-sm space-y-xs">
          {rankedPlayers.map((player, index) => (
            <li
              key={player.id}
              className="flex items-center justify-between gap-3 border-b border-deep-ink/10 py-2 last:border-0"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="font-label-mono text-sm opacity-60">{String(index + 1).padStart(2, "0")}</span>
                <span className="truncate font-label-bold">{player.name}</span>
              </span>
              <strong className="font-headline-md text-lg tabular-nums">{player.cumlativeScore}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
