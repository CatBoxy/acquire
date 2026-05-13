"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { es } from "@/lib/i18n/es";
import { isValidTile } from "@/lib/engine/board";
import { HAND_SIZE } from "@/lib/engine/constants";

export default function DrawTilePrompt({
  handSize,
  onDraw,
  onEndTurn,
}: {
  handSize: number;
  onDraw: (tile: string) => Promise<string | null>;
  onEndTurn: () => void;
}) {
  const [tile, setTile] = useState("");
  const [drawing, setDrawing] = useState(false);
  const needsMore = handSize < HAND_SIZE;

  async function handleDraw() {
    const code = tile.trim().toUpperCase();
    if (!isValidTile(code)) {
      toast.error(es.errors.invalidTile);
      return;
    }
    setDrawing(true);
    const error = await onDraw(code);
    setDrawing(false);
    if (error) {
      toast.error(error);
    } else {
      setTile("");
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <h3 className="text-base font-semibold">{es.decisions.drawTile.prompt}</h3>

      {needsMore ? (
        <>
          <div className="flex gap-2">
            <Input
              placeholder={es.decisions.drawTile.enterTile}
              value={tile}
              onChange={(e) => setTile(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && handleDraw()}
              maxLength={3}
              className="uppercase tracking-widest text-center font-mono"
              autoFocus
            />
            <Button
              size="lg"
              className="min-h-[44px]"
              onClick={handleDraw}
              disabled={drawing || !tile.trim()}
            >
              {es.decisions.drawTile.confirm}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {es.game.bagRemaining(0)} — {handSize}/{HAND_SIZE}
          </p>
        </>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Mano completa ({HAND_SIZE}/{HAND_SIZE})
          </p>
          <Button size="lg" className="w-full min-h-[44px]" onClick={onEndTurn}>
            {es.game.endTurn}
          </Button>
        </div>
      )}
    </Card>
  );
}
