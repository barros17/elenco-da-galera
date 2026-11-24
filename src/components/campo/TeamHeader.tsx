import { memo } from "react";
import { Input } from "@/components/ui/input";
import { isDefender, isMid, isAttacker } from "@/lib/players";
import { teamAvg, teamSum, TEAM_COLORS, DEFAULT_COLOR } from "@/lib/team-balancer";
import type { Team } from "@/lib/team-balancer";

type Props = {
  teamIndex: number;
  team: Team;
  name: string;
  originalName: string;
  formation: string;
  onNameChange: (name: string) => void;
};

export const TeamHeader = memo(function TeamHeader({
  teamIndex,
  team,
  name,
  originalName,
  formation,
  onNameChange,
}: Props) {
  const color = TEAM_COLORS[originalName] ?? DEFAULT_COLOR;
  const defenders = team.players.filter((player) => isDefender(player.position)).length;
  const midfielders = team.players.filter((player) => isMid(player.position)).length;
  const attackers = team.players.filter((player) => isAttacker(player.position)).length;

  return (
    <header
      className="flex min-h-16 flex-wrap items-center gap-2 rounded-t-xl px-3 py-2 text-white"
      style={{ backgroundImage: `linear-gradient(135deg, ${color.from}, ${color.to})` }}
    >
      <div className="min-w-0 flex-1">
        <Input
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          className="h-10 min-w-0 max-w-[18rem] border-0 bg-transparent px-1 font-display text-xl font-black tracking-wide uppercase text-white shadow-none focus-visible:ring-primary"
          aria-label={`Nome do time ${teamIndex + 1}`}
        />
        <div className="flex gap-2 px-1 text-xs text-white/80">
          <span>{formation}</span>
          <span>DEF {defenders}</span>
          <span>MEI {midfielders}</span>
          <span>ATA {attackers}</span>
        </div>
      </div>
      <div className="ml-auto text-right font-display">
        <strong className="block text-3xl leading-none">{teamAvg(team)}</strong>
        <span className="text-xs uppercase text-white/80">Overall · {teamSum(team)} pts</span>
      </div>
    </header>
  );
});
