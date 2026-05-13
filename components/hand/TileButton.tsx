"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export default function TileButton({
  tile,
  disabled,
  unplayable,
  onPlace,
}: {
  tile: string;
  disabled: boolean;
  unplayable?: boolean;
  onPlace: (tile: string) => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(
        "font-mono text-sm min-h-[48px] min-w-[48px] px-3",
        unplayable && "opacity-30 line-through",
      )}
      disabled={disabled}
      onClick={() => onPlace(tile)}
      title={unplayable ? "Ficha imposible" : undefined}
    >
      {tile}
    </Button>
  );
}
