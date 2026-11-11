type IdPlayer = { id: string };

export type DrawLayout = {
  teams: Array<{ players: IdPlayer[] }>;
  reserves: IdPlayer[];
};

export type EditableLayout = {
  teams: Array<Array<IdPlayer | null>>;
  reserves: IdPlayer[];
};

function sortedIds(players: IdPlayer[]): string[] {
  return players.map((player) => player.id).sort();
}

/** Compares composition only: slot order inside one team is irrelevant. */
export function layoutDiffersFromDraw(draw: DrawLayout, layout: EditableLayout): boolean {
  if (draw.teams.length !== layout.teams.length) return true;
  const drawTeams = draw.teams.map((team) => sortedIds(team.players));
  const layoutTeams = layout.teams.map((team) =>
    sortedIds(team.flatMap((player) => (player ? [player] : []))),
  );
  const teamsDiffer = drawTeams.some(
    (team, index) => team.join(",") !== layoutTeams[index]?.join(","),
  );
  return teamsDiffer || sortedIds(draw.reserves).join(",") !== sortedIds(layout.reserves).join(",");
}
