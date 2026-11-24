import { memo } from "react";
import type { Player } from "@/lib/players";
import type { FormationSlot } from "@/lib/team-formations";
import { chemistryFit } from "@/lib/team-chemistry";

type Props = {
  slots: FormationSlot[];
  lineup: Array<Player | null>;
};

export const ChemistryLinks = memo(function ChemistryLinks({ slots, lineup }: Props) {
  const rows = [...new Set(slots.map((slot) => slot.y))].sort((a, b) => b - a);
  const links: Array<{ x1: number; y1: number; x2: number; y2: number; color: string }> = [];

  for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
    const upper = slots.filter((slot) => slot.y === rows[rowIndex]);
    const lower = slots.filter((slot) => slot.y === rows[rowIndex + 1]);
    for (const upperSlot of upper) {
      const upperIndex = slots.indexOf(upperSlot);
      const closest = lower.reduce(
        (best, slot) =>
          Math.abs(slot.x - upperSlot.x) < Math.abs(best.x - upperSlot.x) ? slot : best,
        lower[0]!,
      );
      const lowerIndex = slots.indexOf(closest);
      const upperFit = chemistryFit(lineup[upperIndex] ?? null, upperSlot);
      const lowerFit = chemistryFit(lineup[lowerIndex] ?? null, closest);
      const color =
        upperFit === "out" || lowerFit === "out"
          ? "#ef4444"
          : upperFit === "adjacent" || lowerFit === "adjacent"
            ? "#fbbf24"
            : "#22c55e";
      links.push({
        x1: upperSlot.x,
        y1: upperSlot.y,
        x2: closest.x,
        y2: closest.y,
        color,
      });
    }
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {links.map((link, index) => (
        <line
          key={index}
          x1={link.x1}
          y1={(link.y1 / 100) * 140}
          x2={link.x2}
          y2={(link.y2 / 100) * 140}
          stroke={link.color}
          strokeWidth="0.7"
          strokeOpacity="0.8"
        />
      ))}
    </svg>
  );
});
