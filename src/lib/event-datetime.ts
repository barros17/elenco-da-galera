// Data e horários do formulário de jogo em valores "datetime-local" (AAAA-MM-DDTHH:mm, hora local).
// O término fica no dia do jogo, ou no dia seguinte quando não for depois do início.

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

export function scheduleFrom(
  date: string,
  startTime: string,
  endTime: string,
): { startsAt: string; endsAt: string; endsNextDay: boolean } {
  const endsNextDay = endTime <= startTime;
  return {
    startsAt: `${date}T${startTime}`,
    endsAt: `${endsNextDay ? nextDay(date) : date}T${endTime}`,
    endsNextDay,
  };
}

export function splitSchedule(
  startsAt: string,
  endsAt: string,
): { date: string; startTime: string; endTime: string } {
  return {
    date: startsAt.slice(0, 10),
    startTime: startsAt.slice(11, 16),
    endTime: endsAt.slice(11, 16),
  };
}
