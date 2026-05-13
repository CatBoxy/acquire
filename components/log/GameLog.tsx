"use client";

import { es } from "@/lib/i18n/es";
import type { LogEntry } from "@/lib/engine/types";

export default function GameLog({ log }: { log: LogEntry[] }) {
  const reversed = [...log].reverse();

  return (
    <div className="flex flex-col h-full">
      <h2 className="text-base font-semibold px-3 py-2 border-b border-border shrink-0">
        {es.game.log}
      </h2>
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {reversed.map((entry, i) => (
          <div
            key={`${entry.ts}-${i}`}
            className="px-3 py-1.5 text-sm border-b border-border/50 last:border-b-0"
          >
            <span className="text-muted-foreground">{entry.summary}</span>
          </div>
        ))}
        {log.length === 0 && (
          <p className="px-3 py-4 text-sm text-muted-foreground text-center">
            —
          </p>
        )}
      </div>
    </div>
  );
}
