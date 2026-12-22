import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import type { RootState } from '#store/store';
import { pushToGameRoom } from '#store/slices/arena';
import { LiveFeed, GameplayArena, SuccessToast } from '#components/game/arena'
import { PlayerStats } from '#components/player/stats';




export function Arena() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { room, gameState, timer, round, scramble, wordCounts,
    liveFeed, playersStats,activeUserStats } = useSelector((state: RootState) => state.arena);
  const { user } = useSelector((state: RootState) => state.auth);
  const playerId = user?.id !== undefined ? String(user.id) : '';
  const playerWords = wordCounts?.[playerId] ?? 0;
  const totalWords = Object.values(wordCounts ?? {}).reduce((total, count) => total + count, 0);
  const activeStats = activeUserStats ?? {};
  const [successToast, setSuccessToast] = useState<{ word: string; score: number } | null>(null);
  const previousFeedLength = useRef(liveFeed.length);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  // Show feedback only for a newly accepted submission from the current player.
  useEffect(() => {
    const previousLength = previousFeedLength.current;
    previousFeedLength.current = liveFeed.length;
    if (liveFeed.length <= previousLength || user?.id === undefined) return;

    const ownSubmission = [...liveFeed.slice(previousLength)]
      .reverse()
      .find((item) => String(item.id) === String(user.id));
    if (!ownSubmission) return;

    setSuccessToast({ word: ownSubmission.word, score: ownSubmission.score });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setSuccessToast(null);
      toastTimer.current = null;
    }, 1400);
  }, [liveFeed, user?.id]);

  // Apply body classes on mount if not handled globally in index.html
  useEffect(() => {
    document.documentElement.classList.add('light');
    document.body.className = "bg-surface text-deep-ink font-body-md overflow-x-hidden min-h-screen bg-grid";
  }, []);

  const sortedPlayers = useMemo(() => [...playersStats].sort((a, b) => b.cumlativeScore - a.cumlativeScore),
    [playersStats]
  );
  return (
    <>
      <main className="max-h-screen max-w-screen mx-fit px-margin-mobile md:px-margin-desktop py-4 md:py-4 relative">
        <div className="relative grid grid-cols-1 md:grid-cols-13 gap-6 items-start">
          <LiveFeed feed={liveFeed} players={sortedPlayers} />
          <GameplayArena
            isOwner={room?.ownerId !== undefined && user?.id !== undefined && String(room.ownerId) === String(user.id)}
            status={gameState ?? 'WAITING'}
            timeLeft={timer}
            round={round?.roundNo}
            scramble={scramble}
            players={sortedPlayers}
            onStart={() => {
              if (user) dispatch(pushToGameRoom({ type: 'in:game', payload: { action: 'START_GAME', value: { userId: user.id } } }));
            }}
            onPause={() => {
              dispatch(pushToGameRoom({
                type: 'in:game',
                payload: {
                  action: gameState === 'PAUSED' ? 'RESUME_GAME' : 'PAUSE_GAME',
                  value: { userId: user?.id ?? 0 },
                },
              }));
            }}
            onRestart={() => {
              dispatch(pushToGameRoom({
                type: 'in:game',
                payload: { action: 'RESTART_GAME', value: { userId: user?.id ?? 0 } },
              }));
            }}
            onLeave={() => {
              dispatch(pushToGameRoom({
                type: 'in:game',
                payload: { action: 'LEAVE_GAME', value: { userId: user?.id ?? 0 } },
              }));
              navigate('/game/lobby');
            }}
            onSubmit={(word) => dispatch(pushToGameRoom({
              type: 'in:game', payload: { action: 'SEND_WORD', value: { word } }
            }))}
          />
          <PlayerStats score={activeStats.score ?? 0} rank={Number(activeStats.rank) || 0} words={playerWords} totalWords={totalWords} />
        </div>
        <SuccessToast
          isVisible={successToast !== null}
          word={successToast?.word ?? ""}
          score={successToast?.score ?? 0}
        />
      </main>
    </>
  );
}
