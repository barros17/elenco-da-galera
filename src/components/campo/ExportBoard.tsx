import { forwardRef } from "react";
import type { FootballEvent } from "@/lib/events";
import type { Player } from "@/lib/players";
import type { FormationSlot } from "@/lib/team-formations";
import type { Team } from "@/lib/team-balancer";
import { TeamHeader } from "./TeamHeader";
import { FifaPitch } from "./FifaPitch";

type ExportBoardProps = {
  event: FootballEvent;
  teams: Array<Team & { name: string }>;
  layouts: Array<Array<Player | null>>;
  reserves: Player[];
  slots: FormationSlot[];
  formation: string;
  originalNames: string[];
};

export const ExportBoard = forwardRef<HTMLDivElement, ExportBoardProps>(
  ({ event, teams, layouts, reserves, slots, formation, originalNames }, ref) => (
    <div ref={ref} className="fixed left-[-2000px] top-0 w-[1080px] bg-[#101010] p-12 text-white">
      <header className="mb-8 text-center">
        <div className="font-display text-5xl font-black uppercase">Elenco da Galera</div>
        <h1 className="mt-2 text-3xl font-bold">{event.title}</h1>
        <p className="mt-2 text-lg text-white/75">
          {new Intl.DateTimeFormat("pt-BR-u-ca-gregory", {
            dateStyle: "short",
            timeStyle: "short",
          }).format(new Date(event.starts_at))}
          {event.location_name ? ` · ${event.location_name}` : ""}
        </p>
      </header>
      <div className="grid grid-cols-2 gap-8">
        {teams.map((team, teamIndex) => (
          <section key={teamIndex} className="overflow-hidden rounded-2xl border border-white/20">
            <TeamHeader
              teamIndex={teamIndex}
              team={team}
              name={team.name}
              originalName={originalNames[teamIndex] ?? team.name}
              formation={formation}
              onNameChange={() => undefined}
            />
            <FifaPitch
              teamIndex={teamIndex}
              slots={slots}
              lineup={layouts[teamIndex] ?? []}
              selectedSlot={null}
              onSlotClick={() => undefined}
              onSlotDragStart={() => undefined}
              onSlotDrop={() => undefined}
              exportMode
            />
          </section>
        ))}
      </div>
      {reserves.length > 0 && (
        <div className="mt-8">
          <strong className="font-display text-2xl uppercase">Reservas</strong>
          <p className="mt-2 text-lg text-white/75">
            {reserves.map((player) => player.name).join(" · ")}
          </p>
        </div>
      )}
      <footer className="mt-10 text-center text-sm text-white/55">Elenco da Galera</footer>
    </div>
  ),
);
ExportBoard.displayName = "ExportBoard";
