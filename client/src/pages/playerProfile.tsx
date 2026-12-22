import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useGetPlayerMatchHistoryQuery,
  useGetPlayerProfileQuery,
} from "#store/services/statsApi";

const PAGE_SIZE = 10;

function formatNumber(value: number) {
  return new Intl.NumberFormat().format(value);
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="border-4 border-deep-ink bg-[#ffdad4] p-5 neubrutal-shadow">
      <p className="font-label-bold">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 border-2 border-deep-ink bg-paper-white px-4 py-2 font-label-bold">
          TRY AGAIN
        </button>
      )}
    </div>
  );
}

export function PlayerProfile() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);
  const validUserId = Number.isSafeInteger(userId) && userId > 0;
  const [page, setPage] = useState(1);

  const profileQuery = useGetPlayerProfileQuery(userId, { skip: !validUserId });
  const historyQuery = useGetPlayerMatchHistoryQuery(
    { userId, page, limit: PAGE_SIZE },
    { skip: !validUserId }
  );

  if (!validUserId) {
    return (
      <main className="tares-page tares-profile-page min-h-screen bg-surface px-4 py-12 text-deep-ink">
        <div className="mx-auto max-w-4xl">
          <ErrorPanel message="That player profile URL is not valid." />
          <Link to="/global-stats" className="mt-6 inline-block font-label-bold underline">BACK TO GLOBAL RANKINGS</Link>
        </div>
      </main>
    );
  }

  if (profileQuery.isLoading) {
    return (
      <main className="tares-page tares-profile-page min-h-screen bg-surface px-4 py-12 text-deep-ink">
        <div className="mx-auto max-w-5xl animate-pulse space-y-4" aria-label="Loading player profile">
          <div className="h-40 border-4 border-deep-ink bg-surface-container" />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-24 border-4 border-deep-ink bg-surface-container" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <main className="tares-page tares-profile-page min-h-screen bg-surface px-4 py-12 text-deep-ink">
        <div className="mx-auto max-w-4xl">
          <ErrorPanel message="Unable to load this player profile." onRetry={() => void profileQuery.refetch()} />
          <Link to="/global-stats" className="mt-6 inline-block font-label-bold underline">BACK TO GLOBAL RANKINGS</Link>
        </div>
      </main>
    );
  }

  const profile = profileQuery.data;
  const matches = historyQuery.data?.matches ?? [];
  const pagination = historyQuery.data?.pagination;

  return (
    <main className="tares-page tares-profile-page min-h-screen overflow-x-hidden bg-surface px-4 py-10 text-deep-ink md:px-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <Link to="/global-stats" className="inline-flex items-center gap-2 font-label-bold text-sm underline decoration-2 underline-offset-4">
          <span aria-hidden="true">←</span> GLOBAL RANKINGS
        </Link>

        <section className="border-4 border-deep-ink bg-paper-white p-6 neubrutal-shadow-lg md:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="h-24 w-24 shrink-0 overflow-hidden border-4 border-deep-ink bg-sky-blue">
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt={`${profile.username} avatar`} className="h-full w-full object-cover" />
              ) : (
                <span className="material-symbols-outlined flex h-full w-full items-center justify-center text-5xl">person</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-label-mono text-xs uppercase tracking-widest text-secondary">Competitive profile</p>
              <h1 className="break-words font-display-lg text-4xl md:text-5xl">{profile.username}</h1>
              <p className="mt-2 max-w-2xl text-sm text-deep-ink/70">
                {profile.bio || "This player has not added a bio yet."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 font-label-mono text-xs uppercase">
                <span className="border-2 border-deep-ink bg-sky-blue px-2 py-1">LEVEL {profile.playerLevel}</span>
                <span className="border-2 border-deep-ink bg-surface-container px-2 py-1">TIER {profile.rank}</span>
                <span className="px-2 py-1 text-deep-ink/60">PLAYER SINCE {new Date(profile.createdAt).getFullYear()}</span>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Competitive statistics" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Total score" value={formatNumber(profile.totalScore)} />
          <StatCard label="Words unscrambled" value={formatNumber(profile.wordsUnscrambled)} />
          <StatCard label="Matches played" value={formatNumber(profile.gamesPlayed)} />
          <StatCard label="Matches won" value={formatNumber(profile.gamesWon)} />
          <StatCard label="Win rate" value={`${profile.winRate.toFixed(1)}%`} />
          <StatCard label="Accuracy" value={`${profile.accuracy}%`} />
        </section>

        <section className="overflow-hidden border-4 border-deep-ink bg-paper-white neubrutal-shadow-lg">
          <div className="flex flex-col justify-between gap-2 border-b-4 border-deep-ink bg-deep-ink p-5 text-paper-white sm:flex-row sm:items-end">
            <div>
              <p className="font-label-mono text-xs uppercase tracking-widest text-sky-blue">Competitive record</p>
              <h2 className="font-headline-md text-headline-md">MATCH HISTORY</h2>
            </div>
            <p className="font-label-mono text-xs uppercase">
              {pagination ? `${formatNumber(pagination.total)} recorded matches` : "Completed matches"}
            </p>
          </div>

          {historyQuery.isError ? (
            <div className="p-5">
              <ErrorPanel message="Match history could not be loaded." onRetry={() => void historyQuery.refetch()} />
            </div>
          ) : historyQuery.isLoading ? (
            <p className="p-6 font-label-mono text-sm uppercase" aria-live="polite">Loading match history...</p>
          ) : matches.length === 0 ? (
            <div className="p-8 text-center">
              <span className="material-symbols-outlined text-4xl text-secondary">sports_esports</span>
              <p className="mt-2 font-headline-md text-xl">No completed matches yet</p>
              <p className="mt-1 text-sm text-deep-ink/60">Completed matches will appear here after they are recorded.</p>
            </div>
          ) : (
            <div className="overflow-x-auto" aria-busy={historyQuery.isFetching}>
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead className="border-b-4 border-deep-ink bg-surface-container font-label-mono text-xs uppercase">
                  <tr>
                    <th className="p-4">Match</th>
                    <th className="p-4">Date</th>
                    <th className="p-4 text-right">Words</th>
                    <th className="p-4 text-right">Score</th>
                    <th className="p-4 text-center">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((match) => (
                    <tr key={match.id} className="border-b-2 border-deep-ink/10 last:border-0">
                      <td className="p-4 font-label-mono text-sm">{match.matchId.slice(0, 12)}</td>
                      <td className="p-4 text-sm">{formatDate(match.recordedAt)}</td>
                      <td className="p-4 text-right font-label-mono tabular-nums">{formatNumber(match.wordsUnscrambled)}</td>
                      <td className="p-4 text-right font-headline-md tabular-nums">{formatNumber(match.score)}</td>
                      <td className="p-4 text-center">
                        <span className={`inline-block border-2 border-deep-ink px-2 py-1 font-label-mono text-xs uppercase ${match.won ? "bg-sky-blue" : "bg-surface-container"}`}>
                          {match.won ? "WIN" : "PLAYED"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col items-center justify-between gap-3 border-t-4 border-deep-ink bg-surface-container p-4 sm:flex-row">
            <p className="font-label-mono text-xs uppercase">
              Page {pagination?.page ?? page} of {Math.max(1, pagination?.totalPages ?? 0)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!pagination?.hasPreviousPage || historyQuery.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="border-2 border-deep-ink bg-paper-white px-4 py-2 font-label-bold disabled:cursor-not-allowed disabled:opacity-40"
              >
                PREVIOUS
              </button>
              <button
                type="button"
                disabled={!pagination?.hasNextPage || historyQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
                className="border-2 border-deep-ink bg-action-red px-4 py-2 font-label-bold text-paper-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                NEXT
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-4 border-deep-ink bg-paper-white p-4 neubrutal-shadow">
      <p className="font-label-mono text-[10px] uppercase tracking-widest text-deep-ink/60">{label}</p>
      <p className="mt-2 break-words font-headline-md text-2xl tabular-nums md:text-3xl">{value}</p>
    </div>
  );
}
