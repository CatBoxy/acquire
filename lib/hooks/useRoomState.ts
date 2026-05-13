"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { toast } from "sonner";
import { es } from "@/lib/i18n/es";
import type { GameState } from "@/lib/engine/types";

export type SessionInfo = {
  token: string;
  playerId: string;
  name: string;
};

function getSession(code: string): SessionInfo | null {
  try {
    const raw = localStorage.getItem(`acquire:session:${code}`);
    if (!raw) return null;
    return JSON.parse(raw) as SessionInfo;
  } catch {
    return null;
  }
}

function clearSession(code: string) {
  localStorage.removeItem(`acquire:session:${code}`);
}

export type RoomState = {
  /** The game state (redacted: other players' hands hidden). */
  state: GameState | null;
  /** The current player's session info. */
  session: SessionInfo | null;
  /** True while the initial load / reconnect is in progress. */
  loading: boolean;
  /** Dispatch an action to the server. Returns error string or null. */
  dispatch: (action: Record<string, unknown>) => Promise<string | null>;
};

export function useRoomState(code: string): RoomState {
  const router = useRouter();
  const [state, setState] = useState<GameState | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionRef = useRef<SessionInfo | null>(null);

  // Keep ref in sync for use in callbacks
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // Initial reconnect on mount
  useEffect(() => {
    const stored = getSession(code);
    if (!stored) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function reconnect() {
      try {
        const res = await fetch(`/api/rooms/${code}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${stored!.token}`,
          },
          body: JSON.stringify({ name: stored!.name }),
        });

        if (cancelled) return;

        if (res.status === 404) {
          clearSession(code);
          toast.error(es.errors.roomNotFound);
          router.push("/");
          return;
        }

        if (res.status === 401) {
          clearSession(code);
          toast.error(es.errors.sessionExpired);
          router.push("/");
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          clearSession(code);
          toast.error(data.error ?? es.errors.generic);
          router.push("/");
          return;
        }

        setSession({
          token: data.sessionToken,
          playerId: data.playerId,
          name: stored!.name,
        });
        setState(data.state);
      } catch {
        if (!cancelled) toast.error(es.errors.networkError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    reconnect();
    return () => {
      cancelled = true;
    };
  }, [code, router]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel(`room:${code}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `code=eq.${code}`,
        },
        (payload) => {
          const newState = payload.new.state as GameState;
          if (newState) {
            setState(newState);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [code]);

  const dispatch = useCallback(
    async (action: Record<string, unknown>): Promise<string | null> => {
      const s = sessionRef.current;
      if (!s) return es.errors.sessionExpired;

      try {
        const res = await fetch(`/api/rooms/${code}/action`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${s.token}`,
          },
          body: JSON.stringify(action),
        });
        const data = await res.json();
        if (!res.ok) {
          return data.error ?? es.errors.generic;
        }
        setState(data.state);
        return null;
      } catch {
        return es.errors.networkError;
      }
    },
    [code],
  );

  return { state, session, loading, dispatch };
}
