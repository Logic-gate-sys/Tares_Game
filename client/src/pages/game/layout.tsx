import { Outlet, useLocation } from "react-router-dom";
import { Header } from "#components/game/arena";
import { AccessDenied } from "#pages/notAuthorised";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "src/store/store";
import { changeShowMsgStatus } from "#store/slices/lobby";
import { PetitionCard } from "#components/ui/petition";
import { pushToLobby, updateRequests } from "#store/slices/lobby";

export function GameLobbyGate() {
  const location = useLocation();
  const isArenaRoute = location.pathname.startsWith("/game/arena");
  const { socketStatus, inComingRequests = [], showMessages } = useSelector((state: RootState) => state.lobby);
  const { status, round } = useSelector((state: RootState) => state.arena);
  const dispatch = useDispatch();

  const handlePetitionAction = (id: string, actionType: "resolved" | "rejected") => {
    const request = inComingRequests.find((item) => item.id === id);
    if (request) {
      dispatch(pushToLobby({
        type: "in:lobby",
        payload: {
          action: "room:join:resolve",
          value: { requestId: id, accepted: actionType === "resolved" },
        },
      }));
    }
    dispatch(updateRequests({ id }));
  };

  if (socketStatus === "connected") {
    const roundNo = round?.roundNo ?? 0;
    const totalRound = round?.totalRound ?? 1;
    const progress = (roundNo / totalRound) * 100;

    return (
      <div className={isArenaRoute ? "min-h-screen w-full min-w-0" : "min-h-screen w-full"}>
        {!isArenaRoute && (
          <Header
            messages={inComingRequests.length}
            arenaDetail={{ isIn: status !== "idle", name: "", progress }}
            onShowMsg={() => dispatch(changeShowMsgStatus(!showMessages))}
          />
        )}
        <div className={isArenaRoute ? "w-full min-w-0" : "mb-24 px-xl p-fit flex flex-col items-start"}>
          <Outlet />
        </div>
        {inComingRequests.length > 0 && showMessages && (
          <div className="fixed inset-0 z-[99] flex items-center justify-center bg-deep-ink/40 p-4 backdrop-blur-md">
            <div className="relative flex min-h-75 w-full max-w-2xl items-center justify-center">
              {inComingRequests.map((request, index) => {
                if (index > 3) return null;
                const isFront = index === 0;
                return (
                  <div
                    key={request.id}
                    className="absolute w-full shadow-2xl transition-all duration-300 ease-out"
                    style={{
                      zIndex: 50 - index,
                      transform: `translateY(${index * 16}px) scale(${1 - index * 0.05})`,
                      opacity: index === 0 ? 1 : 1 - index * 0.2,
                      transformOrigin: "top",
                      pointerEvents: isFront ? "auto" : "none",
                    }}
                  >
                    <div className="animate-in fade-in zoom-in duration-200">
                      <PetitionCard
                        {...request}
                        onReject={() => request.id && handlePetitionAction(request.id, "rejected")}
                        onResolve={() => request.id && handlePetitionAction(request.id, "resolved")}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return <AccessDenied />;
}
