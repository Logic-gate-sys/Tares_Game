import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { usePrefersReducedMotion } from "../../animation";

type FeedItem = {
  id?: number;
  user: string;
  word: string;
  score: number;
};
type LivePlayer = {
  id: number;
  name: string;
  scramble?: string;
  cumlativeScore: number;
};

export const LiveFeed = ({ feed, players }: { feed: FeedItem[]; players: LivePlayer[] }) => {
  const feedRef = useRef<HTMLDivElement>(null);
  const previousFeedLength = useRef(feed.length);
  const activeFeedTweens = useRef(new Map<HTMLElement, gsap.core.Tween>());
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => () => {
    activeFeedTweens.current.forEach((tween) => tween.kill());
    activeFeedTweens.current.clear();
  }, []);

  useEffect(() => {
    if (!prefersReducedMotion) return;
    activeFeedTweens.current.forEach((tween, element) => {
      tween.kill();
      gsap.set(element, { clearProps: "opacity,transform" });
    });
    activeFeedTweens.current.clear();
  }, [prefersReducedMotion]);

  // Animate only the newly appended submission; rapid events never restart
  // older entries and the active tween is cancelled if the component unmounts.
  useEffect(() => {
    const isNewEntry = feed.length > previousFeedLength.current;
    previousFeedLength.current = feed.length;
    if (!isNewEntry || prefersReducedMotion) return;

    const latestEntry = feedRef.current?.querySelector<HTMLElement>(
      `[data-feed-index="${feed.length - 1}"]`
    );
    if (!latestEntry) return;

    const tween = gsap.fromTo(
      latestEntry,
      { opacity: 0, y: 8 },
      {
        opacity: 1,
        y: 0,
        duration: 0.2,
        ease: "power2.out",
        overwrite: "auto",
        onComplete: () => activeFeedTweens.current.delete(latestEntry),
      }
    );
    activeFeedTweens.current.set(latestEntry, tween);
  }, [feed.length, prefersReducedMotion]);

  return (
    <aside className="md:col-span-3 space-y-md">
      <div className="bg-sky-blue border-4 border-deep-ink neubrutal-shadow p-md">
        <h2 className="font-headline-md text-headline-md border-b-4 border-deep-ink -mx-md -mt-md p-md mb-md bg-deep-ink text-paper-white">
          LIVE FEED
        </h2>
        <div ref={feedRef} className="space-y-sm max-h-100 overflow-y-auto pr-2 custom-scrollbar" aria-live="polite">
          {feed.length === 0 ? (
            <p className="bg-paper-white p-sm border-2 border-deep-ink font-label-bold text-deep-ink">
              No words submitted yet
            </p>
          ) : feed.map((item, idx) => (
            <div
              key={`${item.id ?? item.user}-${item.word}-${idx}`}
              data-feed-index={idx}
              className="flex items-center gap-sm bg-paper-white p-sm border-2 border-deep-ink"
            >
              <span className="material-symbols-outlined text-action-red" style={{ fontVariationSettings: "'FILL' 1" }}>
                bolt
              </span>
              <p className="text-label-bold font-label-bold text-deep-ink">
                {item.user} unscrambled <span className="text-primary">{item.word.toUpperCase()}</span>
                <span className="ml-1 text-xs">+{item.score}</span>
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-paper-white border-4 border-deep-ink neubrutal-shadow">
        <div className="bg-red-500 p-sm text-paper-white flex justify-between items-center">
          <span className="font-label-bold text-label-bold">LIVE STATS</span>
          <span className="material-symbols-outlined text-[18px]">person</span>
        </div>
        <div className="p-md space-y-sm" aria-live="polite">
          {players.map((player) => (
            <PlayerScoreRow key={player.id} player={player} prefersReducedMotion={prefersReducedMotion} />
          ))}
        </div>
      </div>
    </aside>
  );
};

function PlayerScoreRow({
  player,
  prefersReducedMotion,
}: {
  player: LivePlayer;
  prefersReducedMotion: boolean;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const previousScore = useRef(player.cumlativeScore);

  useEffect(() => {
    if (!rowRef.current || prefersReducedMotion) return;
    const tween = gsap.fromTo(
      rowRef.current,
      { opacity: 0, x: 8 },
      { opacity: 1, x: 0, duration: 0.2, ease: "power2.out", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [prefersReducedMotion]);

  useEffect(() => {
    const changed = previousScore.current !== player.cumlativeScore;
    previousScore.current = player.cumlativeScore;
    if (!changed || !scoreRef.current || prefersReducedMotion) return;

    const tween = gsap.fromTo(
      scoreRef.current,
      { y: 5, opacity: 0.55 },
      { y: 0, opacity: 1, duration: 0.22, ease: "power2.out", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [player.cumlativeScore, prefersReducedMotion]);

  return (
    <div ref={rowRef} className="flex justify-between border-b-2 border-deep-ink/10 pb-xs last:border-0">
      <span className="text-label-mono font-label-mono uppercase opacity-60">{player.name}</span>
      <span ref={scoreRef} className="font-headline-md text-xl tabular-nums">{player.cumlativeScore}</span>
    </div>
  );
}
