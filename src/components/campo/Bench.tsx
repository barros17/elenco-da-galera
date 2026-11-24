import { memo } from "react";
import { UserRound } from "lucide-react";
import { PlayerPhoto } from "@/components/PlayerPhoto";
import type { Player } from "@/lib/players";
import { tierFor } from "@/lib/players";
import { Button } from "@/components/ui/button";

type Props = {
  reserves: Player[];
  selectedReserveIndex: number | null;
  onReserveClick: (index: number) => void;
  onReserveDragStart: (index: number, event: React.DragEvent<HTMLButtonElement>) => void;
  onReserveDragEnd?: () => void;
  onSendSelectedToReserves: () => void;
  canSendSelected: boolean;
  onDropToReserves?: (event: React.DragEvent<HTMLElement>) => void;
};

export const Bench = memo(function Bench({
  reserves,
  selectedReserveIndex,
  onReserveClick,
  onReserveDragStart,
  onReserveDragEnd,
  onSendSelectedToReserves,
  canSendSelected,
  onDropToReserves,
}: Props) {
  return (
    <section
      className="rounded-xl border border-dashed border-border bg-card/60 p-3"
      aria-label="Reservas"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDropToReserves}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-bold uppercase text-muted-foreground">
            Reservas
          </h3>
          <p className="text-xs text-muted-foreground">
            Toque em uma reserva e depois em uma posição.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!canSendSelected}
          onClick={onSendSelectedToReserves}
        >
          Mandar selecionado para reservas
        </Button>
      </div>
      {reserves.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Não há reservas. Você também pode enviar um jogador do campo para abrir uma posição.
        </p>
      ) : (
        <div className="flex snap-x gap-3 overflow-x-auto pb-2">
          {reserves.map((player, index) => {
            const tier = tierFor(player.overall);
            return (
              <button
                key={player.id}
                type="button"
                draggable
                onClick={() => onReserveClick(index)}
                onDragStart={(event) => onReserveDragStart(index, event)}
                onDragEnd={onReserveDragEnd}
                aria-pressed={selectedReserveIndex === index}
                aria-label={`Reserva: ${player.name}, ${player.position}, overall ${player.overall}`}
                className={`player-card-${tier === "prata" ? "silver" : tier === "ouro" ? "gold" : tier === "diamante" ? "diamond" : "bronze"} flex w-32 shrink-0 snap-start items-center gap-2 rounded-xl border px-2 py-2 text-left ${
                  selectedReserveIndex === index ? "ring-2 ring-primary" : "border-white/20"
                }`}
              >
                <PlayerPhoto
                  photoUrl={player.photo_url}
                  alt=""
                  ariaHidden
                  className="h-10 w-10 rounded-md object-cover"
                  fallback={
                    <span className="grid h-10 w-10 place-items-center rounded-md bg-black/20">
                      <UserRound className="h-5 w-5" />
                    </span>
                  }
                />
                <span className="min-w-0">
                  <strong className="block truncate text-xs">{player.name}</strong>
                  <span className="text-xs opacity-75">
                    {player.position} · {player.overall}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
});
