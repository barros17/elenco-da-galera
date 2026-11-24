import { memo, useMemo, useState } from "react";
import type { Player } from "@/lib/players";
import type { FormationSlot } from "@/lib/team-formations";
import { maxPlayersInRow, pitchDensity, slotWidthCqw } from "@/lib/pitch-layout";
import { chemistryFit } from "@/lib/team-chemistry";
import { ChemistryLinks } from "./ChemistryLinks";
import { PitchSurface } from "./PitchSurface";
import { PitchSlotCard } from "./PitchSlotCard";

type Props = {
  teamIndex: number;
  slots: FormationSlot[];
  lineup: Array<Player | null>;
  selectedSlot: number | null;
  onSlotClick: (teamIndex: number, slotIndex: number) => void;
  onSlotDragStart: (teamIndex: number, slotIndex: number) => void;
  onSlotDrop: (teamIndex: number, slotIndex: number) => void;
  onDragEnd?: () => void;
  exportMode?: boolean;
};

export const FifaPitch = memo(function FifaPitch({
  teamIndex,
  slots,
  lineup,
  selectedSlot,
  onSlotClick,
  onSlotDragStart,
  onSlotDrop,
  onDragEnd,
  exportMode = false,
}: Props) {
  const [showChemistry, setShowChemistry] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia("(min-width: 768px)").matches,
  );
  const maxPerRow = useMemo(() => maxPlayersInRow(slots), [slots]);
  const density = pitchDensity(maxPerRow);
  const slotWidth = slotWidthCqw(maxPerRow);

  return (
    <div className="space-y-2">
      {!exportMode && (
        <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={showChemistry}
            onChange={(event) => setShowChemistry(event.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          Mostrar entrosamento
        </label>
      )}
      <div className="relative mx-auto aspect-[0.72] w-full max-w-[25rem] overflow-hidden rounded-b-xl border border-white/20 bg-[#17603a] shadow-card-deep [container-type:inline-size]">
        <PitchSurface />
        {showChemistry && <ChemistryLinks slots={slots} lineup={lineup} />}
        {slots.map((slot, slotIndex) => {
          const player = lineup[slotIndex] ?? null;
          const slotPosition =
            slot.positions[0] === "GOL"
              ? "GOL"
              : slot.positions[0] === "ZAG"
                ? "ZAG"
                : slot.positions[0] === "LAT"
                  ? "LAT"
                  : slot.positions[0] === "VOL"
                    ? "VOL"
                    : slot.positions[0] === "MEI"
                      ? "MEI"
                      : "ATA";
          return (
            <div
              key={slot.id}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${Math.min(88, Math.max(12, slot.x))}%`,
                top: `${Math.min(92, Math.max(8, slot.y))}%`,
                width: `${slotWidth}cqw`,
                aspectRatio: "0.72",
              }}
            >
              <PitchSlotCard
                player={player}
                slotLabel={slot.label}
                slotPosition={slotPosition}
                density={density}
                selected={selectedSlot === slotIndex}
                fit={chemistryFit(player, slot)}
                onClick={() => onSlotClick(teamIndex, slotIndex)}
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", `${teamIndex}:${slotIndex}`);
                  event.dataTransfer.effectAllowed = "move";
                  onSlotDragStart(teamIndex, slotIndex);
                }}
                onDragEnd={onDragEnd}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  onSlotDrop(teamIndex, slotIndex);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
