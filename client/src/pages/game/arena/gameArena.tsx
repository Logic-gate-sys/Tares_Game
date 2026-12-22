import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import type { RootState } from "#store/store";
import { pushToGameRoom } from "#store/slices/arena";
import { MatchResults } from "#components/game/arena/matchResults";
import { usePrefersReducedMotion } from "#components/animation";
import { rankPlayers } from "#components/game/arena/ranking";
import { disableArcadeAudio, enableArcadeAudio, playArcadeSound, setArcadeMusicScene, type ArcadeMusicScene } from "#components/game/arena/audio";

const TOTAL_ROUNDS = 3;
const ROUND_LENGTH_SECONDS = 60;

type Player = { id: number; name: string; cumlativeScore: number };

const avatarPalettes = [
  "from-pink-300 to-rose-500",
  "from-cyan-300 to-blue-500",
  "from-amber-200 to-orange-400",
  "from-violet-300 to-fuchsia-500",
  "from-emerald-200 to-teal-500",
  "from-orange-200 to-red-400",
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function formatTime(value: number) {
  const safe = Math.max(0, value);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    WAITING: "Waiting for players",
    COUNTDOWN: "Get ready!",
    PLAYING: "Round in progress",
    ROUND_OVER: "Round complete",
    PAUSED: "Game paused",
    FINISHED: "Match complete",
  };
  return labels[status] ?? "Connecting to arena";
}

export function Arena() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    room,
    gameState,
    timer = 0,
    round,
    scramble,
    wordCounts = {},
    liveFeed,
    playersStats,
    activeUserStats,
    chatMessages,
    reactions,
    readyPlayers,
    interactionNotice,
  } = useSelector((state: RootState) => state.arena);
  const { user } = useSelector((state: RootState) => state.auth);
  const playerId = user?.id;
  const isOwner = room?.ownerId !== undefined && playerId !== undefined && String(room.ownerId) === String(playerId);
  const status = gameState ?? "WAITING";
  const currentRound = Math.min(TOTAL_ROUNDS, Math.max(1, round?.roundNo ?? 1));
  const reducedMotion = usePrefersReducedMotion();
  const [word, setWord] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [socialTab, setSocialTab] = useState<"chat" | "words">("chat");
  const [chatDraft, setChatDraft] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const previousFeedLength = useRef(liveFeed.length);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrambleRef = useRef<HTMLDivElement>(null);
  const previousScramble = useRef(scramble);
  const previousPhase = useRef({ status, round: currentRound });
  const shareTimer = useRef<number | null>(null);
  const previousAudioScene = useRef<ArcadeMusicScene | null>(null);
  const previousAudioPhase = useRef({ status, round: currentRound });

  const rankedPlayers = useMemo(() => rankPlayers(playersStats), [playersStats]);
  const ownRank = playerId === undefined ? 0 : rankedPlayers.findIndex((player) => player.id === playerId) + 1;
  const ownPlayer = rankedPlayers.find((player) => player.id === playerId);
  const ownScore = ownPlayer?.cumlativeScore ?? activeUserStats?.score ?? 0;
  const ownWords = wordCounts[String(playerId ?? "")] ?? 0;
  const totalWords = Object.values(wordCounts).reduce((sum, count) => sum + count, 0);
  const timerProgress = Math.max(0, Math.min(100, (timer / ROUND_LENGTH_SECONDS) * 100));
  const latestActivity = liveFeed.slice(-8).reverse();
  const isReady = readyPlayers[String(playerId ?? "")] ?? false;
  const readyCount = Object.values(readyPlayers).filter(Boolean).length;

  useEffect(() => {
    if (reducedMotion || !scramble || scramble === previousScramble.current) {
      previousScramble.current = scramble;
      return;
    }
    previousScramble.current = scramble;
    const tiles = scrambleRef.current?.querySelectorAll<HTMLElement>("[data-letter-tile]");
    if (!tiles?.length) return;
    const tween = gsap.fromTo(
      tiles,
      { y: 18, scale: 0.82, rotate: -7, opacity: 0 },
      { y: 0, scale: 1, rotate: 0, opacity: 1, duration: 0.36, stagger: 0.045, ease: "back.out(1.7)", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [scramble, reducedMotion]);

  useEffect(() => {
    const changed = previousPhase.current.status !== status || previousPhase.current.round !== currentRound;
    previousPhase.current = { status, round: currentRound };
    if (!changed || reducedMotion || !scrambleRef.current) return;
    const tween = gsap.fromTo(
      scrambleRef.current,
      { y: 8, opacity: 0.72 },
      { y: 0, opacity: 1, duration: 0.28, ease: "power2.out", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [status, currentRound, reducedMotion]);

  useEffect(() => {
    if (status === "PLAYING") inputRef.current?.focus();
  }, [status, scramble]);

  const audioScene: ArcadeMusicScene = status === "PLAYING"
    ? timer <= 10 ? "low-time" : "playing"
    : status === "COUNTDOWN" ? "countdown"
    : status === "PAUSED" ? "paused"
    : status === "ROUND_OVER" ? "round-over"
    : status === "FINISHED" ? "results"
    : "waiting";

  useEffect(() => {
    if (!soundEnabled) return;
    if (previousAudioScene.current !== audioScene) {
      previousAudioScene.current = audioScene;
      setArcadeMusicScene(audioScene);
    }
  }, [audioScene, soundEnabled]);

  useEffect(() => {
    const previous = previousAudioPhase.current;
    const phaseChanged = previous.status !== status || previous.round !== currentRound;
    previousAudioPhase.current = { status, round: currentRound };
    if (!soundEnabled || !phaseChanged) return;

    if (status === "COUNTDOWN") playArcadeSound("countdown");
    else if (status === "PLAYING" && (previous.status !== "PLAYING" || previous.round !== currentRound)) playArcadeSound("round-start");
    else if (status === "PAUSED") playArcadeSound("pause");
    else if (status === "ROUND_OVER") playArcadeSound("round-end");
    else if (status === "FINISHED") playArcadeSound(ownRank === 1 ? "victory" : "finish");
  }, [status, currentRound, soundEnabled, ownRank]);

  useEffect(() => {
    const hasNewSubmission = liveFeed.length > previousFeedLength.current;
    previousFeedLength.current = liveFeed.length;
    if (!hasNewSubmission || !soundEnabled) return;

    const latest = liveFeed[liveFeed.length - 1];
    if (latest && playerId !== undefined && String(latest.id) === String(playerId)) {
      playArcadeSound("success");
    }
  }, [liveFeed, playerId, soundEnabled]);

  useEffect(() => () => {
    if (shareTimer.current !== null) window.clearTimeout(shareTimer.current);
    disableArcadeAudio();
  }, []);

  const send = () => {
    const answer = word.trim();
    if (!answer || status !== "PLAYING") return;
    dispatch(pushToGameRoom({
      type: "in:game",
      payload: { action: "SEND_WORD", value: { word: answer } },
    }));
    setWord("");
    inputRef.current?.focus();
  };

  const leave = () => {
    dispatch(pushToGameRoom({
      type: "in:game",
      payload: { action: "LEAVE_GAME", value: { userId: playerId ?? 0 } },
    }));
    navigate("/game/lobby");
  };

  const togglePause = () => {
    dispatch(pushToGameRoom({
      type: "in:game",
      payload: {
        action: status === "PAUSED" ? "RESUME_GAME" : "PAUSE_GAME",
        value: { userId: playerId ?? 0 },
      },
    }));
  };

  const start = () => {
    if (!user) return;
    dispatch(pushToGameRoom({
      type: "in:game",
      payload: { action: "START_GAME", value: { userId: user.id } },
    }));
  };

  const restart = () => dispatch(pushToGameRoom({
    type: "in:game",
    payload: { action: "RESTART_GAME", value: { userId: playerId ?? 0 } },
  }));

  const toggleSound = () => {
    setSoundEnabled((enabled) => {
      const nextEnabled = !enabled;
      if (nextEnabled) {
        enableArcadeAudio();
        playArcadeSound("toggle");
        previousAudioScene.current = audioScene;
        setArcadeMusicScene(audioScene);
      } else {
        disableArcadeAudio();
        previousAudioScene.current = null;
      }
      return nextEnabled;
    });
  };

  const toggleReady = () => dispatch(pushToGameRoom({
    type: "in:game",
    payload: { action: "SET_READY", value: { ready: !isReady } },
  }));

  const sendChat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = chatDraft.trim();
    if (!message) return;
    dispatch(pushToGameRoom({
      type: "in:game",
      payload: { action: "SEND_CHAT", value: { message } },
    }));
    setChatDraft("");
  };

  const sendReaction = (reaction: string) => dispatch(pushToGameRoom({
    type: "in:game",
    payload: { action: "SEND_REACTION", value: { reaction } },
  }));

  const shareRoom = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMessage("ROOM LINK COPIED");
    } catch {
      setShareMessage("COPY NOT AVAILABLE IN THIS BROWSER");
    }
    if (shareTimer.current !== null) window.clearTimeout(shareTimer.current);
    shareTimer.current = window.setTimeout(() => {
      setShareMessage("");
      shareTimer.current = null;
    }, 2200);
  };

  return (
    <main className="arcade-backdrop min-h-screen overflow-x-hidden text-[#171b57]">
      <div className="arcade-shell mx-auto max-w-[1600px]">
        <header className="arcade-header">
          <div className="flex min-w-0 items-center gap-3">
            <div className="arcade-wordmark">Tares<span>!</span></div>
            <div className="hidden h-10 w-px bg-[#343c9b]/30 sm:block" />
            <div className="hidden sm:block">
              <p className="font-label-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#313b9a]/70">Multiplayer arena</p>
              <p className="max-w-48 truncate font-headline-md text-lg">{room?.name ?? "Game room"}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="arcade-round-pill">
              <span>ROUND</span>
              <strong>{currentRound}<i>/{TOTAL_ROUNDS}</i></strong>
            </div>
            <div className="arcade-trophy hidden sm:flex" aria-hidden="true">
              <span className="material-symbols-outlined">emoji_events</span>
            </div>
            <button type="button" onClick={() => setShowRules((open) => !open)} aria-expanded={showRules} aria-label="Game rules" className="arcade-icon-button">
              <span className="material-symbols-outlined">info</span>
            </button>
            <button type="button" onClick={toggleSound} aria-pressed={soundEnabled} aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"} className="arcade-icon-button">
              <span className="material-symbols-outlined">{soundEnabled ? "volume_up" : "volume_off"}</span>
            </button>
            <button type="button" onClick={shareRoom} aria-label="Copy room link" className="arcade-icon-button">
              <span className="material-symbols-outlined">share</span>
            </button>
            <button type="button" onClick={leave} className="arcade-exit-button">
              <span className="hidden sm:inline">EXIT</span>
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </header>

        {showRules && (
          <section className="mx-4 mt-3 rounded-2xl border-2 border-[#24296f] bg-[#fff2a9] p-4 shadow-[0_5px_0_#24296f] sm:mx-7" aria-label="Game rules">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-headline-md text-lg">HOW TO PLAY</h2>
                <p className="mt-1 text-sm">Unscramble the letters and submit a valid word before the round timer ends. Accepted words add points to your score and update the live rankings.</p>
              </div>
              <button type="button" onClick={() => setShowRules(false)} aria-label="Close rules" className="rounded-lg p-1 hover:bg-black/10"><span className="material-symbols-outlined">close</span></button>
            </div>
          </section>
        )}

        {shareMessage && <p role="status" className="mx-4 mt-3 text-right font-label-mono text-xs font-bold sm:mx-7">{shareMessage}</p>}

        <div className="arcade-layout grid grid-cols-1 gap-4 p-3 sm:gap-5 sm:p-5 lg:grid-cols-[minmax(220px,0.82fr)_minmax(420px,1.8fr)_minmax(230px,0.86fr)] lg:p-7">
          <aside className="arcade-panel arcade-roster order-2 min-w-0 lg:order-1">
            <div className="arcade-panel-heading">
              <div>
                <p>THE ROOM</p>
                <h2>PLAYERS <span>{rankedPlayers.length}</span></h2>
              </div>
              <span className="material-symbols-outlined">groups</span>
            </div>
            <div className="space-y-2 p-3">
              {rankedPlayers.length === 0 ? (
                <p className="rounded-xl bg-white/70 p-4 text-sm font-semibold">Waiting for players to join…</p>
              ) : rankedPlayers.map((player, index) => (
                <div key={player.id} className={`arcade-player-row ${player.id === playerId ? "arcade-player-self" : ""}`}>
                  <div className={`arcade-avatar bg-gradient-to-br ${avatarPalettes[index % avatarPalettes.length]}`}>{initials(player.name)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-headline-md text-sm">{player.name}{player.id === playerId ? <span className="ml-1 text-[10px] text-[#5962d8]">YOU</span> : null}</p>
                    <p className="font-label-mono text-[10px] font-bold uppercase text-[#424a9c]/70">
                      {readyPlayers[String(player.id)] ? "READY TO PLAY" : index === 0 ? "TOP PLAYER" : `PLAYER #${index + 1}`}
                    </p>
                  </div>
                  <strong className="arcade-score">{player.cumlativeScore}</strong>
                </div>
              ))}
            </div>
            <div className="arcade-roster-footer">
              <span className="material-symbols-outlined">military_tech</span>
              <span>{readyCount}/{rankedPlayers.length} READY · {room?.capacity ? `${rankedPlayers.length}/${room.capacity} SLOTS` : `${rankedPlayers.length} IN ROOM`}</span>
            </div>
          </aside>

          <section className="arcade-center order-1 min-w-0 lg:order-2">
            <div className="arcade-ranking-panel">
              <div className="arcade-ranking-heading">
                <div>
                  <p>LIVE LEADERBOARD</p>
                  <h1>{status === "FINISHED" ? "FINAL RANKING" : `ROUND RANKING ${currentRound}/${TOTAL_ROUNDS}`}</h1>
                </div>
                <span className="material-symbols-outlined">leaderboard</span>
              </div>

              {rankedPlayers.length === 0 ? (
                <div className="arcade-empty-ranking">The leaderboard will appear when players join.</div>
              ) : (
                <ol className="space-y-1.5">
                  {rankedPlayers.map((player, index) => (
                    <li key={player.id} className={`arcade-rank-row ${player.id === playerId ? "arcade-rank-self" : ""}`}>
                      <span className={`arcade-rank-number rank-${index + 1}`}>{index < 3 ? ["🥇", "🥈", "🥉"][index] : index + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-headline-md">{player.name}</span>
                      {player.id === playerId && <span className="hidden rounded-full bg-[#d8fff5] px-2 py-1 text-[9px] font-black text-[#166d66] sm:inline">YOU</span>}
                      <span className="arcade-rank-score"><span className="material-symbols-outlined">stars</span>{player.cumlativeScore}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {status === "FINISHED" ? (
              <div className="mt-4"><MatchResults players={rankedPlayers} /></div>
            ) : (
              <div className="arcade-play-panel mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-label-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#c9d0ff]/70">Word scramble</p>
                    <h2 className="font-headline-md text-xl text-white sm:text-2xl">{status === "PLAYING" ? "Find the hidden word!" : statusLabel(status)}</h2>
                  </div>
                  <div className={`arcade-timer ${timer <= 10 && status === "PLAYING" ? "arcade-timer-danger" : ""}`}>
                    <span className="material-symbols-outlined">schedule</span>
                    {formatTime(timer)}
                  </div>
                </div>

                <div ref={scrambleRef} className="arcade-letters" aria-label={`Scrambled letters: ${scramble || "not available"}`}>
                  {(scramble || "••••••").split("").map((letter, index) => (
                    <span data-letter-tile key={`${letter}-${index}`} className="arcade-letter">{letter}</span>
                  ))}
                </div>

                <form className="arcade-answer-form" onSubmit={(event) => { event.preventDefault(); send(); }}>
                  <label htmlFor="arcade-answer" className="sr-only">Your word</label>
                  <input
                    ref={inputRef}
                    id="arcade-answer"
                    value={word}
                    onChange={(event) => setWord(event.target.value.replace(/[^a-z]/gi, "").toUpperCase())}
                    disabled={status !== "PLAYING"}
                    maxLength={scramble?.length || 24}
                    autoComplete="off"
                    autoCapitalize="characters"
                    placeholder={status === "PLAYING" ? "TYPE YOUR ANSWER…" : "WAITING FOR THE ROUND…"}
                    className="arcade-answer-input"
                  />
                  <button type="submit" disabled={status !== "PLAYING" || !word.trim()} className="arcade-submit-button">
                    SUBMIT <span className="material-symbols-outlined">send</span>
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-wider text-[#d5d9ff]/70">
                  <span>{status === "PLAYING" ? "Every valid word earns points" : status === "PAUSED" ? "The host paused this match" : "Get ready for the next round"}</span>
                  <span>{ownWords} WORDS · {ownScore} PTS</span>
                </div>
              </div>
            )}

            <div className="arcade-progress-row">
              <div className="arcade-clock-icon"><span className="material-symbols-outlined">timer</span></div>
              <div className="arcade-progress-track"><div className={`arcade-progress-fill ${timer <= 10 && status === "PLAYING" ? "is-low" : ""}`} style={{ width: `${timerProgress}%` }} /></div>
              <span className="font-label-mono text-[10px] font-bold text-white">{Math.ceil(timerProgress)}%</span>
            </div>

            <div className="arcade-primary-actions">
              {status === "WAITING" ? (
                <>
                  <button type="button" onClick={toggleReady} className={`arcade-ready-toggle ${isReady ? "is-ready" : ""}`}>
                    <span className="material-symbols-outlined">{isReady ? "check_circle" : "radio_button_unchecked"}</span>
                    {isReady ? "I'M READY!" : "I'M READY"}
                  </button>
                  {isOwner ? (
                    <button type="button" onClick={start} className="arcade-ready-button"><span className="material-symbols-outlined">play_arrow</span> START MATCH</button>
                  ) : (
                    <div className="arcade-waiting-button"><span className="material-symbols-outlined">hourglass_top</span> WAITING FOR THE HOST</div>
                  )}
                </>
              ) : status === "PAUSED" && isOwner ? (
                <button type="button" onClick={togglePause} className="arcade-ready-button"><span className="material-symbols-outlined">play_arrow</span> RESUME MATCH</button>
              ) : status === "PLAYING" && isOwner ? (
                <button type="button" onClick={togglePause} className="arcade-secondary-button"><span className="material-symbols-outlined">pause</span> PAUSE MATCH</button>
              ) : status === "FINISHED" && isOwner ? (
                <button type="button" onClick={restart} className="arcade-ready-button"><span className="material-symbols-outlined">replay</span> PLAY AGAIN</button>
              ) : (
                <div className="arcade-waiting-button"><span className="material-symbols-outlined">{status === "FINISHED" ? "emoji_events" : "bolt"}</span> {statusLabel(status).toUpperCase()}</div>
              )}
              <button type="button" onClick={leave} className="arcade-leave-link">LEAVE ROOM</button>
            </div>
          </section>

          <aside className="arcade-panel arcade-activity order-3 min-w-0">
            <div className="arcade-panel-heading">
              <div>
                <p>HAPPENING NOW</p>
                <h2>ROOM SOCIAL</h2>
              </div>
              <span className="arcade-live-dot" aria-label="Live" />
            </div>
            <div className="arcade-social-tabs" role="tablist" aria-label="Room activity">
              <button type="button" role="tab" aria-selected={socialTab === "chat"} onClick={() => setSocialTab("chat")}>CHAT <span>{chatMessages.length}</span></button>
              <button type="button" role="tab" aria-selected={socialTab === "words"} onClick={() => setSocialTab("words")}>WORD FEED</button>
            </div>

            {socialTab === "chat" ? (
              <>
                <div className="arcade-chat-list" aria-live="polite">
                  {chatMessages.length === 0 ? (
                    <div className="arcade-activity-empty">
                      <span className="material-symbols-outlined">forum</span>
                      <p>Say hello to the room. Keep it friendly and hype each other up!</p>
                    </div>
                  ) : chatMessages.slice(-30).map((message) => (
                    <div key={`${message.id}-${message.createdAt}`} className={`arcade-chat-message ${message.id === playerId ? "is-mine" : ""}`}>
                      <div className="arcade-activity-avatar">{initials(message.name)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-headline-md text-xs">{message.id === playerId ? "YOU" : message.name}</p>
                          <time className="shrink-0 text-[9px] text-[#6c70aa]">{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                        </div>
                        <p className="mt-1 break-words text-xs leading-relaxed">{message.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {interactionNotice && <p role="alert" className="mx-3 mb-2 rounded-lg bg-[#ffe0e0] px-3 py-2 text-xs font-semibold text-[#8b253b]">{interactionNotice}</p>}
                <form onSubmit={sendChat} className="arcade-chat-form">
                  <label htmlFor="room-chat-message" className="sr-only">Message the room</label>
                  <input id="room-chat-message" value={chatDraft} onChange={(event) => setChatDraft(event.target.value.slice(0, 180))} maxLength={180} placeholder="Chat with the room…" />
                  <button type="submit" disabled={!chatDraft.trim()} aria-label="Send message"><span className="material-symbols-outlined">send</span></button>
                </form>
              </>
            ) : (
              <div className="arcade-activity-list" aria-live="polite">
                {latestActivity.length === 0 ? (
                  <div className="arcade-activity-empty">
                    <span className="material-symbols-outlined">bolt</span>
                    <p>Accepted words will show up here as the round heats up.</p>
                  </div>
                ) : latestActivity.map((item, index) => (
                  <div className="arcade-activity-item" key={`${item.id ?? item.user}-${item.word}-${liveFeed.length - index}`}>
                    <div className="arcade-activity-avatar">{initials(item.user)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-headline-md text-sm">{item.user}</p>
                      <p className="text-xs text-[#4d5498]">found <strong className="text-[#252b86]">{item.word.toUpperCase()}</strong></p>
                    </div>
                    <span className="arcade-activity-points">+{item.score}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="arcade-reaction-tray" aria-label="Quick reactions">
              {["🔥", "👏", "😂", "❤️", "😮", "🎉"].map((reaction) => (
                <button key={reaction} type="button" onClick={() => sendReaction(reaction)} aria-label={`Send ${reaction} reaction`}>{reaction}</button>
              ))}
            </div>
            {reactions.length > 0 && (
              <div className="arcade-reaction-bursts" aria-live="polite">
                {reactions.slice(-4).map((reaction) => (
                  <span key={reaction.eventId} title={`${reaction.name} reacted`}>{reaction.reaction}</span>
                ))}
              </div>
            )}
            <div className="arcade-personal-card">
              <div className="flex items-center justify-between">
                <span className="font-label-mono text-[10px] font-bold uppercase tracking-widest text-[#4c529a]">YOUR PERFORMANCE</span>
                <span className="material-symbols-outlined text-[#565ee0]">military_tech</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><p className="text-[10px] font-bold uppercase text-[#6269a6]">Your rank</p><p className="font-headline-md text-2xl">{ownRank > 0 ? `#${ownRank}` : "—"}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-[#6269a6]">Your score</p><p className="font-headline-md text-2xl">{ownScore}</p></div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#d9dcff]"><div className="h-full rounded-full bg-[#555fe2]" style={{ width: `${rankedPlayers.length ? Math.max(4, (ownWords / Math.max(1, totalWords)) * 100) : 0}%` }} /></div>
              <p className="mt-2 font-label-mono text-[10px] font-bold uppercase text-[#555b9e]">{ownWords} WORDS ACCEPTED</p>
            </div>
          </aside>
        </div>

        <footer className="arcade-footer flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-7">
          <span>TAres ARENA <i>•</i> PLAY FAIR. PLAY FAST.</span>
          <span>{room?.id ? `ROOM ${room.id.slice(0, 8).toUpperCase()}` : "LIVE MULTIPLAYER"}</span>
        </footer>
      </div>
    </main>
  );
}
