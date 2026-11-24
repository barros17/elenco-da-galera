import { memo } from "react";
import { Check, TriangleAlert, X } from "lucide-react";
import { PlayerPhoto } from "@/components/PlayerPhoto";
import type { Player } from "@/lib/players";
import { tierFor } from "@/lib/players";
import type { PitchDensity } from "@/lib/pitch-layout";
import type { ChemistryFit } from "@/lib/team-chemistry";
import { slotChemistryLabel } from "@/lib/team-chemistry";

type Props = {
  player: Player | null;
  slotLabel: string;
  slotPosition: string;
  density: PitchDensity;
  selected: boolean;
  fit: ChemistryFit;
  onClick: () => void;
  onDragStart: (event: React.DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: (() => void) | undefined;
  onDragOver: (event: React.DragEvent<HTMLButtonElement>) => void;
  onDrop: (event: React.DragEvent<HTMLButtonElement>) => void;
};

function abbreviatedName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return name;
  return `${parts[0]?.[0] ?? ""}. ${parts.at(-1) ?? name}`;
}

export const PitchSlotCard = memo(function PitchSlotCard({
  player,
  slotLabel,
  slotPosition,
  density,
  selected,
  fit,
  onClick,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: Props) {
  if (!player) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        aria-label={`Posição vazia: ${slotLabel}. Selecione para preencher`}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className="relative flex h-full w-full flex-col items-center justify-center rounded-[12%] border border-dashed border-white/75 bg-black/35 text-white shadow-lg"
      >
        <span className="text-[clamp(11px,4cqw,18px)] font-black">+</span>
        <span className="mt-1 max-w-full truncate text-[clamp(9px,2.5cqw,11px)]">
          {slotPosition}
        </span>
      </button>
    );
  }

  const tier = tierFor(player.overall);
  const tierClass = {
    bronze: "player-card-bronze",
    prata: "player-card-silver",
    ouro: "player-card-gold",
    diamante: "player-card-diamond",
  }[tier];
  const chemistryIcon =
    fit === "natural" ? <Check /> : fit === "adjacent" ? <TriangleAlert /> : <X />;
  const chemistryClass =
    fit === "natural"
      ? "bg-emerald-500 text-white"
      : fit === "adjacent"
        ? "bg-amber-400 text-black"
        : "bg-red-500 text-white";

  return (
    <button
      type="button"
      draggable
      onClick={onClick}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
      aria-pressed={selected}
      aria-label={`${slotLabel}: ${player.name}, overall ${player.overall}, ${slotChemistryLabel(fit)}`}
      className={`football-card relative h-full w-full overflow-hidden border-0 px-[8%] pt-[6%] pb-[8%] text-center transition-[transform,box-shadow] duration-200 ${tierClass} ${
        selected ? "ring-4 ring-primary ring-offset-2 ring-offset-black/80" : ""
      }`}
    >
      <span className="relative z-10 flex h-full flex-col items-center">
        <span className="absolute top-[2%] left-[4%] flex flex-col items-start font-display leading-none">
          <strong className="text-[clamp(11px,5cqw,23px)]">{player.overall}</strong>
          {density !== "xs" && (
            <span className="text-[clamp(9px,2.3cqw,11px)]">{slotPosition}</span>
          )}
        </span>
        <span
          className={`absolute right-[4%] top-[4%] grid h-[18%] min-h-3.5 aspect-square place-items-center rounded-full ${chemistryClass}`}
          aria-label={slotChemistryLabel(fit)}
          title={slotChemistryLabel(fit)}
        >
          <span className="[&>svg]:h-[70%] [&>svg]:w-[70%]">{chemistryIcon}</span>
        </span>
        <PlayerPhoto
          photoUrl={player.photo_url}
          alt=""
          ariaHidden
          className="mt-[13%] h-[50%] w-[72%] rounded-[18%] object-cover"
          fallback={
            <span className="mt-[13%] grid h-[50%] w-[72%] place-items-center rounded-[18%] bg-black/20 text-[clamp(14px,6cqw,28px)]">
              {player.position}
            </span>
          }
        />
        <span className="mt-auto w-full truncate text-[clamp(9px,2.8cqw,12px)] font-black uppercase">
          {density === "xs" ? abbreviatedName(player.name) : player.name}
        </span>
      </span>
    </button>
  );
});
