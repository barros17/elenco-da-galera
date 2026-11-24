import type { FootballEvent } from "./events";

/** Janela de jogos anteriores cuja presença o Início carrega (dívidas antigas ficam na aba Pagamentos). */
const RECENT_DAYS = 90;
/** Limite de ids por consulta, para a URL do filtro `in(...)` não crescer sem fim. */
const MAX_IDS = 100;

/** Ids dos jogos cuja presença o Início precisa: futuros e dos últimos 90 dias, no máximo 100. */
export function attendanceEventIds(events: FootballEvent[], now: Date): string[] {
  const cutoff = now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000;
  let recent = events.filter((e) => new Date(e.ends_at).getTime() >= cutoff);
  if (recent.length > MAX_IDS) {
    recent = [...recent]
      .sort((a, b) => new Date(b.ends_at).getTime() - new Date(a.ends_at).getTime())
      .slice(0, MAX_IDS);
  }
  return recent.map((e) => e.id);
}

export type EventDialogState =
  | { mode: "closed" }
  | { mode: "new" }
  | { mode: "edit"; event: FootballEvent }
  | { mode: "loading" }
  | { mode: "missing" };

/** Resolve o diálogo de jogo a partir da URL, sem nunca transformar uma edição em criação. */
export function resolveEventDialog(
  dialogo: string | undefined,
  id: string | undefined,
  events: FootballEvent[],
  eventsLoaded: boolean,
): EventDialogState {
  if (dialogo === "novo-jogo") return { mode: "new" };
  if (dialogo !== "editar-jogo") return { mode: "closed" };
  if (!eventsLoaded) return { mode: "loading" };
  const event = id ? events.find((e) => e.id === id) : undefined;
  return event ? { mode: "edit", event } : { mode: "missing" };
}

/** O rascunho de "Novo jogo" só é gravado enquanto esse formulário está aberto. */
export function shouldSaveNewEventDraft(open: boolean, editingId: string | null): boolean {
  return open && editingId === null;
}
