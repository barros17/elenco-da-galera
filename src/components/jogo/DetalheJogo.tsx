import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  MoreHorizontal,
  Navigation,
  Shuffle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { JogoCard } from "@/components/inicio/JogoCard";
import { PagarSheet, type PagarTarget } from "@/components/inicio/PagarSheet";
import { DesfazerPagamento } from "@/components/DesfazerPagamento";
import { ListaJogadores } from "@/components/jogo/ListaJogadores";
import { TeamsStep } from "@/components/TeamsStep";
import { eventActions } from "@/lib/event-management";
import {
  googleMapsDirectionsUrl,
  googleMapsEmbedUrl,
  googleMapsSearchUrl,
  hasOnlyShortMapLink,
} from "@/lib/event-location";
import {
  MODALITY_LABELS,
  type AttendanceStatus,
  type EventAttendance,
  type FootballEvent,
} from "@/lib/events";
import { buildGameCardState, buildPlayerRows } from "@/lib/game-cards";
import type { GameStyle } from "@/lib/game-style-queries";
import { formatCents, type Payment } from "@/lib/payments";
import type { Player } from "@/lib/players";
import type { SectionFinance } from "@/lib/sections";

type Props = {
  event: FootballEvent;
  players: Player[];
  currentUserId: string;
  isAdmin: boolean;
  gameStyles: GameStyle[];
  attendance: EventAttendance[];
  attendanceLoading: boolean;
  attendanceError: boolean;
  payments: Payment[];
  eligibleIds: Set<string>;
  /** Quem entra no sorteio (já filtrado por pagamento em jogo cobrado). */
  drawPlayers: Player[];
  missingPayers: Player[];
  finance: SectionFinance | undefined;
  showTimes: boolean;
  onBack: () => void;
  onEdit: () => void;
  onCancel: () => Promise<void>;
  onReactivate: () => Promise<void>;
  onDelete: () => Promise<void>;
  onSetAttendance: (playerId: string, status: AttendanceStatus) => Promise<void>;
  onPaymentsChanged: () => Promise<void>;
  onOpenTimes: () => void;
  onCloseTimes: () => void;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente.";
}

export function DetalheJogo({
  event,
  players,
  currentUserId,
  isAdmin,
  gameStyles,
  attendance,
  attendanceLoading,
  attendanceError,
  payments,
  eligibleIds,
  drawPlayers,
  missingPayers,
  finance,
  showTimes,
  onBack,
  onEdit,
  onCancel,
  onReactivate,
  onDelete,
  onSetAttendance,
  onPaymentsChanged,
  onOpenTimes,
  onCloseTimes,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<"cancel" | "delete" | null>(null);
  const [localOpen, setLocalOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<PagarTarget | null>(null);

  const myPlayer = players.find((p) => p.user_id === currentUserId) ?? null;
  const state = useMemo(
    () => buildGameCardState({ event, myPlayer, attendance, payments, now: new Date() }),
    [event, myPlayer, attendance, payments],
  );
  const rows = useMemo(
    () => buildPlayerRows({ event, players, attendance, payments, eligibleIds }),
    [event, players, attendance, payments, eligibleIds],
  );

  const modalityLabel =
    event.modality === "custom"
      ? (gameStyles.find((s) => s.id === event.game_style_id)?.name ?? MODALITY_LABELS.custom)
      : MODALITY_LABELS[event.modality];
  const hasLocation =
    event.location_name ||
    event.location_address ||
    event.location_link ||
    event.location_lat !== null;
  const mapsEmbed = googleMapsEmbedUrl(event, import.meta.env["VITE_GOOGLE_MAPS_EMBED_KEY"]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function setAttendance(playerId: string, status: AttendanceStatus) {
    setBusy(true);
    try {
      await onSetAttendance(playerId, status);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5 animate-rise">
      <div className="flex items-start gap-3">
        <IconButton
          icon={<ArrowLeft className="h-4 w-4" />}
          aria-label={showTimes ? "Voltar para a lista do jogo" : "Voltar para o início"}
          onClick={showTimes ? onCloseTimes : onBack}
          className="shrink-0 rounded-lg border border-border"
        />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold leading-tight text-foreground">
            {event.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Intl.DateTimeFormat("pt-BR-u-ca-gregory", {
              dateStyle: "full",
              timeStyle: "short",
            }).format(new Date(event.starts_at))}
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">
              {modalityLabel}
            </span>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">
              {event.is_charged && event.game_fee_cents
                ? formatCents(event.game_fee_cents)
                : "Grátis"}
            </span>
            {event.status === "canceled" && (
              <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 font-bold text-destructive">
                Cancelado
              </span>
            )}
          </div>
        </div>
        {isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                icon={<MoreHorizontal className="h-4 w-4" />}
                aria-label="Opções do jogo"
                className="shrink-0 rounded-lg border border-border"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {eventActions(true, event.status).includes("edit") ? (
                <>
                  <DropdownMenuItem onClick={onEdit}>Editar</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setPendingAction("cancel")}>
                    Cancelar jogo
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem
                  disabled={busy}
                  onClick={() => void run(onReactivate, "Jogo reativado.")}
                >
                  Reativar
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setPendingAction("delete")}
              >
                Excluir jogo
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {showTimes ? (
        <TeamsStep
          event={event}
          confirmedPlayers={drawPlayers}
          missingPayers={missingPayers}
          attendanceLoading={attendanceLoading}
          attendanceError={attendanceError}
        />
      ) : (
        <>
          {event.status === "scheduled" && (myPlayer || state.response !== null) && (
            <JogoCard
              compact
              event={event}
              state={state}
              onOpen={() => undefined}
              paymentAction={
                state.myPayment &&
                (state.myPayment.status === "REQUESTED" || state.myPayment.status === "PAID") ? (
                  <DesfazerPagamento
                    payment={state.myPayment}
                    isAdmin={isAdmin}
                    isOwner
                    onChanged={onPaymentsChanged}
                  />
                ) : undefined
              }
              onRespond={async (status) => {
                if (myPlayer) await setAttendance(myPlayer.id, status);
              }}
              onPay={() => {
                if (state.payment?.kind !== "pay") return;
                setPayTarget({
                  paymentId: state.payment.paymentId,
                  amountCents: state.payment.amountCents,
                  monthly: state.payment.monthly,
                  title: event.title,
                });
              }}
            />
          )}

          <ListaJogadores
            event={event}
            rows={rows}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            payments={payments}
            loading={attendanceLoading}
            error={attendanceError}
            busy={busy}
            onSetAttendance={(playerId, status) => void setAttendance(playerId, status)}
            onPaymentsChanged={onPaymentsChanged}
          />

          {event.status === "scheduled" && (
            <Button type="button" size="lg" className="w-full" onClick={onOpenTimes}>
              <Shuffle className="mr-2 h-4 w-4" />
              Sortear times
            </Button>
          )}

          {hasLocation && (
            <Collapsible open={localOpen} onOpenChange={setLocalOpen}>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="outline" className="w-full justify-between">
                  <span className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    Local
                  </span>
                  {localOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-2 space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                  {event.location_name && <p className="font-medium">{event.location_name}</p>}
                  {event.location_address && (
                    <p className="text-sm text-muted-foreground">{event.location_address}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {googleMapsSearchUrl(event) && (
                      <a
                        className="inline-flex items-center rounded-md border border-border px-3 py-2 text-sm font-semibold hover:border-primary"
                        href={googleMapsSearchUrl(event)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="mr-2 h-4 w-4" /> Abrir no Google Maps
                      </a>
                    )}
                    {googleMapsDirectionsUrl(event) && (
                      <a
                        className="inline-flex items-center rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                        href={googleMapsDirectionsUrl(event)!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Navigation className="mr-2 h-4 w-4" /> Como chegar
                      </a>
                    )}
                  </div>
                  {hasOnlyShortMapLink(event) ? (
                    <p className="text-sm text-muted-foreground">
                      Adicione o endereço ou use a localização para ver o mapa aqui.
                    </p>
                  ) : mapsEmbed ? (
                    <iframe
                      className="h-64 w-full rounded-lg border border-border"
                      loading="lazy"
                      referrerPolicy="strict-origin-when-cross-origin"
                      title={`Mapa do local de ${event.title}`}
                      sandbox="allow-scripts allow-same-origin allow-popups"
                      src={mapsEmbed}
                    />
                  ) : null}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </>
      )}

      <PagarSheet
        target={payTarget}
        finance={finance}
        onClose={() => setPayTarget(null)}
        onRequested={onPaymentsChanged}
        isAdmin={isAdmin}
      />

      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => !open && setPendingAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingAction === "delete" ? "Excluir jogo?" : "Cancelar jogo?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction === "delete"
                ? "A exclusão é irreversível e remove também todas as presenças deste jogo."
                : "O jogo ficará indisponível para presença e sorteio, mas poderá ser reativado depois."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-solid text-destructive-foreground hover:bg-destructive-solid/90"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                const action = pendingAction;
                void run(
                  action === "delete" ? onDelete : onCancel,
                  action === "delete" ? "Jogo excluído." : "Jogo cancelado.",
                ).then(() => setPendingAction(null));
              }}
            >
              {pendingAction === "delete" ? "Excluir definitivamente" : "Cancelar jogo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
