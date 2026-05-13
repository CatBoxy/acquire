"use client";

import { use } from "react";
import { useRoomState } from "@/lib/hooks/useRoomState";
import { es } from "@/lib/i18n/es";
import Lobby from "./lobby";
import Game from "./game";
import Results from "./results";

export default function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const room = useRoomState(code);

  if (room.loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="text-muted-foreground">{es.common.loading}</p>
      </main>
    );
  }

  if (!room.session || !room.state) {
    // No session — redirect handled by hook, show nothing
    return null;
  }

  switch (room.state.phase) {
    case "lobby":
      return <Lobby code={code} room={room} />;
    case "playing":
      return <Game room={room} />;
    case "ended":
      return <Results code={code} room={room} />;
    default:
      return null;
  }
}
