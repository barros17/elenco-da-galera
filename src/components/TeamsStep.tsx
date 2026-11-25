import { useEffect, useMemo, useRef, useState } from "react";
import { Dices, Download, Shuffle, Users } from "lucide-react";
import { flushSync } from "react-dom";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FifaPitch } from "@/components/campo/FifaPitch";
import { TeamHeader } from "@/components/campo/TeamHeader";
import { Bench } from "@/components/campo/Bench";
import { ExportBoard } from "@/components/campo/ExportBoard";
import { MODALITY_LABELS, type FootballEvent } from "@/lib/events";
import type { Player } from "@/lib/players";
import { buildFormation } from "@/lib/team-formations";
import { missingConfirmedPlayers, shortDrawInfo } from "@/lib/game-style-utils";
import { balanceScore, generateTeams } from "@/lib/team-balancer";
import { createInitialLineup, movePlayerToReserves, movePlayerToSlot } from "@/lib/team-formations";
import { layoutDiffersFromDraw } from "@/lib/team-layout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  confirmedSignature,
  drawStorageKey,
  loadDraw,
  saveDraw,
  shouldPersistDraw,
  type PersistedDraw,
} from "@/lib/draw-storage";

type SelectedLocation =
  | { type: "field"; teamIndex: number; slotIndex: number }
  | { type: "reserve"; reserveIndex: number };

type TeamLayout = {
  teams: Array<Array<Player | null>>;
  reserves: Player[];
};

type Props = {
  event: FootballEvent | null;
  confirmedPlayers: Player[];
  attendanceLoading: boolean;
  attendanceError: boolean;
  /** Confirmados fora do sorteio por falta de pagamento (jogo cobrado). */
  missingPayers?: Player[];
};

export function TeamsStep({
  event,
  confirmedPlayers,
  attendanceLoading,
  attendanceError,
  missingPayers = [],
}: Props) {
  const [drawState, setDrawState] = useState<PersistedDraw<TeamLayout> | null>(null);
  const [selected, setSelected] = useState<SelectedLocation | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [confirmRedraw, setConfirmRedraw] = useState(false);
  const [confirmShortDraw, setConfirmShortDraw] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const formation = event
    ? {
        slots: buildFormation({
          hasGoalkeeper: event.formation.has_goalkeeper,
          defenders: event.formation.defenders,
          midfielders: event.formation.midfielders,
          attackers: event.formation.attackers,
        }),
        teamSize: event.formation.players_per_team,
        label:
          event.modality === "custom" ? MODALITY_LABELS.custom : MODALITY_LABELS[event.modality],
        format: `${event.formation.has_goalkeeper ? "1-" : ""}${event.formation.defenders}-${event.formation.midfielders}-${event.formation.attackers}`,
      }
    : null;
  const signature = confirmedSignature(confirmedPlayers);
  const drawKey = `${event?.id ?? ""}:${signature}`;
  const result = drawState?.result ?? null;
  const names = drawState?.names ?? [];
  const layout = drawState?.layout ?? null;

  useEffect(() => {
    setDrawState(null);
    setSelected(null);
  }, [drawKey]);

  useEffect(() => {
    if (!event || typeof window === "undefined") return;
    const restored = loadDraw<TeamLayout>(event.id, signature);
    if (restored) {
      setDrawState(restored);
      return;
    }
    try {
      const raw = window.localStorage.getItem(drawStorageKey(event.id));
      if (raw && JSON.parse(raw).signature !== signature) {
        toast.info("A lista de confirmados mudou; gere o sorteio de novo.");
      }
    } catch {
      // Best-effort notification only.
    }
  }, [event, signature]);

  useEffect(() => {
    if (event && shouldPersistDraw(drawState, signature)) saveDraw(event.id, drawState);
  }, [drawState, event, signature]);

  const balance = useMemo(() => {
    if (!result || !layout) return 0;
    const teams = result.teams.map((team, index) => ({
      ...team,
      players: layout.teams[index]?.filter((player): player is Player => player !== null) ?? [],
    }));
    return balanceScore(teams);
  }, [layout, result]);

  function draw(withCurrent = false) {
    if (!event || !formation) {
      toast.error("Selecione um jogo na aba Jogos › Presença antes de gerar os times.");
      return;
    }
    if (event.status === "canceled") {
      toast.error("Reative o jogo antes de sortear os times.");
      return;
    }
    if (attendanceLoading) {
      toast.error("Aguarde a lista de presença carregar.");
      return;
    }
    if (attendanceError) {
      toast.error("Não foi possível carregar as presenças. Atualize a aba Jogos › Presença.");
      return;
    }
    const effectiveTeamSize = withCurrent
      ? Math.floor(confirmedPlayers.length / 2)
      : formation.teamSize;
    if (
      effectiveTeamSize < 2 ||
      (!withCurrent && confirmedPlayers.length < formation.teamSize * 2)
    ) {
      toast.error(
        `São necessários ${formation.teamSize * 2} jogadores confirmados para formar dois times de ${formation.teamSize}.`,
      );
      return;
    }

    const nextResult = generateTeams(confirmedPlayers, effectiveTeamSize, {
      teamCount: 2,
      hasGoalkeeper: event.formation.has_goalkeeper,
    });
    if (nextResult.teams.length !== 2) {
      toast.error("Não foi possível formar dois times completos com os confirmados.");
      return;
    }

    setDrawState({
      signature,
      result: nextResult,
      names: nextResult.teams.map((team) => team.name),
      layout: {
        teams: nextResult.teams.map((team) =>
          createInitialLineup(team.players, {
            hasGoalkeeper: event.formation.has_goalkeeper,
            defenders: event.formation.defenders,
            midfielders: event.formation.midfielders,
            attackers: event.formation.attackers,
          }),
        ),
        reserves: nextResult.reserves,
      },
    });
    setSelected(null);
    if (nextResult.reserves.length > 0) {
      toast.info(`${nextResult.reserves.length} confirmado(s) ficaram como reservas.`);
    }
  }

  const shortInfo = formation ? shortDrawInfo(formation.teamSize, confirmedPlayers.length) : null;

  /** "Sortear": com confirmados suficientes sorteia direto; senão pergunta antes. */
  function requestDraw() {
    if (event && shortInfo?.short && !attendanceLoading && !attendanceError) {
      setConfirmShortDraw(true);
      return;
    }
    draw();
  }

  function moveSelectedToSlot(teamIndex: number, slotIndex: number) {
    if (!selected) return;
    if (
      selected.type === "field" &&
      selected.teamIndex === teamIndex &&
      selected.slotIndex === slotIndex
    ) {
      setSelected(null);
      return;
    }
    setDrawState((current) =>
      current
        ? {
            ...current,
            layout: movePlayerToSlot(current.layout.teams, current.layout.reserves, selected, {
              teamIndex,
              slotIndex,
            }),
          }
        : current,
    );
    setSelected(null);
  }

  function handleSlotClick(teamIndex: number, slotIndex: number) {
    if (!layout) return;
    if (!selected) {
      if (layout.teams[teamIndex]?.[slotIndex]) {
        setSelected({ type: "field", teamIndex, slotIndex });
      }
      return;
    }
    moveSelectedToSlot(teamIndex, slotIndex);
  }

  function handleReserveClick(reserveIndex: number) {
    if (!layout) return;
    if (selected?.type === "field") {
      setDrawState((current) =>
        current
          ? {
              ...current,
              layout: movePlayerToSlot(
                current.layout.teams,
                current.layout.reserves,
                {
                  type: "reserve",
                  reserveIndex,
                },
                {
                  teamIndex: selected.teamIndex,
                  slotIndex: selected.slotIndex,
                },
              ),
            }
          : current,
      );
      setSelected(null);
      return;
    }
    setSelected({ type: "reserve", reserveIndex });
  }

  function sendSelectedToReserves() {
    if (!layout || selected?.type !== "field") return;
    setDrawState((current) =>
      current
        ? {
            ...current,
            layout: movePlayerToReserves(current.layout.teams, current.layout.reserves, {
              teamIndex: selected.teamIndex,
              slotIndex: selected.slotIndex,
            }),
          }
        : current,
    );
    setSelected(null);
  }

  async function download() {
    if (!boardRef.current) return;
    setDownloading(true);
    try {
      flushSync(() => setSelected(null));
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      await document.fonts.ready;
      const url = await toPng(boardRef.current, { pixelRatio: 2, backgroundColor: "#141414" });
      const safeTitle = (event?.title ?? "times")
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      const filename = `elenco-da-galera-${safeTitle || "times"}.png`;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: event?.title ?? "Times" });
          toast.success("Imagem dos times pronta para compartilhar!");
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      const link = document.createElement("a");
      link.download = filename;
      link.href = url;
      link.click();
      toast.success("Imagem dos times baixada!");
    } catch (error) {
      console.error("Team image export failed:", error);
      toast.error("Não foi possível gerar a imagem.");
    } finally {
      setDownloading(false);
    }
  }

  const currentTeams =
    result && layout
      ? result.teams.map((team, index) => ({
          ...team,
          name: names[index] ?? team.name,
          players: layout.teams[index]?.filter((player): player is Player => player !== null) ?? [],
        }))
      : [];

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        O sorteio usa apenas quem confirmou presença. Selecione cards e posições para ajustar a
        escalação; também é possível arrastar e soltar.
      </p>
      {event?.is_charged && missingPayers.length > 0 && (
        <p
          role="status"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground"
        >
          <strong>Falta pagar ({missingPayers.length}):</strong>{" "}
          {missingPayers.map((p) => p.name).join(", ")}. Eles só entram no sorteio depois que o
          pagamento for validado.
        </p>
      )}
      <div className="sr-only" aria-live="polite">
        {selected
          ? selected.type === "field"
            ? "Jogador selecionado no campo. Escolha outra posição ou uma reserva."
            : "Reserva selecionada. Escolha uma posição no campo."
          : "Nenhum jogador selecionado."}
      </div>
      {event?.status === "canceled" && (
        <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
          Este jogo está cancelado e não pode receber sorteio.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-card p-5">
        <div className="min-w-[12rem]">
          <div className="flex items-center gap-2 font-semibold">
            <Users className="h-4 w-4 text-primary" />
            {event ? event.title : "Nenhum jogo selecionado"}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {attendanceLoading
              ? "Carregando confirmações..."
              : attendanceError
                ? "Erro ao carregar as confirmações. Atualize a aba Jogos › Presença."
                : event && formation
                  ? `${formation.label} · ${formation.format} · ${formation.teamSize} por time · ${confirmedPlayers.length} confirmados`
                  : "Crie ou selecione um jogo na aba Jogos › Presença."}
          </p>
          {event && formation && confirmedPlayers.length < formation.teamSize * 2 && (
            <p className="mt-2 text-sm font-semibold text-primary">
              Faltam {missingConfirmedPlayers(formation.teamSize, confirmedPlayers.length)}{" "}
              confirmados para sortear (precisa de {formation.teamSize * 2}).
            </p>
          )}
        </div>
        <div className="ml-auto flex gap-2">
          {!result ? (
            /* Primeiro sorteio */
            <Button
              onClick={requestDraw}
              size="lg"
              disabled={!event || attendanceLoading || attendanceError || !formation}
            >
              <Dices className="mr-2 h-4 w-4" />
              Sortear
            </Button>
          ) : (
            /* Após primeiro sorteio */
            <Button
              onClick={() =>
                result && layout && layoutDiffersFromDraw(result, layout)
                  ? setConfirmRedraw(true)
                  : requestDraw()
              }
              size="lg"
              variant="secondary"
            >
              <Shuffle className="mr-2 h-4 w-4" />
              Sortear de novo
            </Button>
          )}
        </div>
      </div>

      {result && layout && formation && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-xl border border-primary/40 bg-card px-5 py-3 shadow-glow-gold">
              <div className="font-display text-3xl font-bold text-primary">
                Equilíbrio: {balance}%
              </div>
              <div className="text-xs tracking-widest text-muted-foreground uppercase">
                Diferença entre os times em campo
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Formação {formation.format} · {formation.label}
            </p>
            <Button
              onClick={download}
              variant="outline"
              size="icon"
              disabled={downloading}
              aria-label="Baixar imagem dos times"
            >
              <Download className="h-4 w-4" />
            </Button>
          </div>

          <div className="space-y-5 rounded-2xl bg-background p-4">
            <div className="grid gap-8 xl:grid-cols-2">
              {currentTeams.map((team, teamIndex) => {
                const originalName = result.teams[teamIndex]?.name ?? team.name;
                return (
                  <section
                    key={teamIndex}
                    className="overflow-hidden rounded-2xl border border-border bg-card"
                  >
                    <TeamHeader
                      teamIndex={teamIndex}
                      team={{ name: team.name, players: team.players }}
                      name={names[teamIndex] ?? team.name}
                      originalName={originalName}
                      formation={formation.format}
                      onNameChange={(name) =>
                        setDrawState((current) =>
                          current
                            ? {
                                ...current,
                                names: current.names.map((existingName, index) =>
                                  index === teamIndex ? name : existingName,
                                ),
                              }
                            : current,
                        )
                      }
                    />
                    <FifaPitch
                      teamIndex={teamIndex}
                      slots={formation.slots}
                      lineup={layout.teams[teamIndex] ?? []}
                      selectedSlot={
                        selected?.type === "field" && selected.teamIndex === teamIndex
                          ? selected.slotIndex
                          : null
                      }
                      onSlotClick={handleSlotClick}
                      onSlotDragStart={(sourceTeam, slotIndex) =>
                        setSelected({ type: "field", teamIndex: sourceTeam, slotIndex })
                      }
                      onSlotDrop={moveSelectedToSlot}
                      onDragEnd={() => setSelected(null)}
                    />
                  </section>
                );
              })}
            </div>

            <Bench
              reserves={layout.reserves}
              selectedReserveIndex={selected?.type === "reserve" ? selected.reserveIndex : null}
              onReserveClick={handleReserveClick}
              onReserveDragStart={(reserveIndex, event) => {
                event.dataTransfer.setData("text/plain", `reserve:${reserveIndex}`);
                event.dataTransfer.effectAllowed = "move";
                setSelected({ type: "reserve", reserveIndex });
              }}
              onReserveDragEnd={() => setSelected(null)}
              onSendSelectedToReserves={sendSelectedToReserves}
              canSendSelected={selected?.type === "field"}
              onDropToReserves={(dropEvent) => {
                dropEvent.preventDefault();
                sendSelectedToReserves();
              }}
            />
          </div>
          {event && (
            <ExportBoard
              ref={boardRef}
              event={event}
              teams={currentTeams}
              layouts={layout.teams}
              reserves={layout.reserves}
              slots={formation.slots}
              formation={formation.format}
              originalNames={result.teams.map((team) => team.name)}
            />
          )}
        </div>
      )}
      <AlertDialog open={confirmRedraw} onOpenChange={setConfirmRedraw}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sortear de novo?</AlertDialogTitle>
            <AlertDialogDescription>
              As trocas de jogadores e reservas manuais serão perdidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmRedraw(false);
                requestDraw();
              }}
            >
              Sortear de novo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmShortDraw} onOpenChange={setConfirmShortDraw}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Faltam jogadores</AlertDialogTitle>
            <AlertDialogDescription>
              {formation && shortInfo
                ? `Este jogo precisa de ${shortInfo.needed} jogadores (${formation.teamSize} por time) e só ${confirmedPlayers.length} confirmaram. Faltam ${shortInfo.missing}.${
                    shortInfo.canDrawNow
                      ? ` Dá para sortear agora com times de ${shortInfo.teamSizeNow}.`
                      : ""
                  }`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {shortInfo?.canDrawNow ? (
              <>
                <AlertDialogCancel>Aguardar jogadores</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setConfirmShortDraw(false);
                    draw(true);
                  }}
                >
                  Sortear mesmo assim
                </AlertDialogAction>
              </>
            ) : (
              <AlertDialogAction onClick={() => setConfirmShortDraw(false)}>
                Entendi
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
