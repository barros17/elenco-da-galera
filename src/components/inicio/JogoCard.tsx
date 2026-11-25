import { useState } from "react";
import { Check, ChevronRight, Hourglass, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import type { AttendanceStatus, FootballEvent } from "@/lib/events";
import { formatGameWhen, needsDropOutWarning, type GameCardState } from "@/lib/game-cards";
import { formatCents } from "@/lib/payments";
import { cn } from "@/lib/utils";

type Props = {
  event: FootballEvent;
  state: GameCardState;
  onOpen: () => void;
  onRespond: (status: AttendanceStatus) => Promise<void>;
  onPay: () => void;
  /** Visual apagado para jogos anteriores/cancelados. */
  muted?: boolean | undefined;
  /** Sem cabeçalho clicável (uso dentro do detalhe do jogo). */
  compact?: boolean | undefined;
  /** Ação sobre a própria cobrança (ex.: "Desfazer pagamento"), decidida fora do cartão. */
  paymentAction?: React.ReactNode;
};

function Chip({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "wait" | "mute";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold",
        tone === "ok" && "bg-primary/15 text-primary",
        tone === "warn" && "bg-destructive/15 text-destructive",
        tone === "wait" && "bg-secondary text-secondary-foreground",
        tone === "mute" && "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function JogoCard({
  event,
  state,
  onOpen,
  onRespond,
  onPay,
  muted,
  compact,
  paymentAction,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [confirmDrop, setConfirmDrop] = useState(false);
  const canceled = event.status === "canceled";
  const actionable = state.canRespond && !canceled && (!state.isPast || state.owes);
  const pay = state.payment;

  async function respond(status: AttendanceStatus) {
    setBusy(true);
    try {
      await onRespond(status);
    } finally {
      setBusy(false);
    }
  }

  function dropOut() {
    if (needsDropOutWarning(state)) setConfirmDrop(true);
    else void respond("DECLINED");
  }

  const fill =
    state.capacity > 0 ? Math.min(100, (state.confirmedCount / state.capacity) * 100) : 0;

  return (
    <article
      className={cn(
        "space-y-3 rounded-2xl border bg-card p-4",
        state.owes ? "border-primary/60" : "border-border",
        muted && "opacity-70",
      )}
    >
      {!compact && (
        <Button
          type="button"
          variant="ghost"
          onClick={onOpen}
          className="h-auto w-full items-start justify-between gap-3 whitespace-normal p-0 text-left hover:bg-transparent"
          aria-label={`Abrir ${event.title}`}
        >
          <span className="min-w-0">
            <span className="block font-semibold text-foreground">{event.title}</span>
            <span className="block text-sm font-normal text-muted-foreground">
              {formatGameWhen(event.starts_at)} ·{" "}
              {event.is_charged && event.game_fee_cents
                ? formatCents(event.game_fee_cents)
                : "grátis"}
            </span>
          </span>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      )}

      {canceled ? (
        <Chip tone="mute">Cancelado</Chip>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {state.response === "CONFIRMED" && (
              <Chip tone="ok">
                <Check className="h-3 w-3" /> Vou
              </Chip>
            )}
            {state.response === "DECLINED" && (
              <Chip tone="mute">
                <X className="h-3 w-3" /> Não vou
              </Chip>
            )}
            {pay?.kind === "pay" && <Chip tone="warn">Falta pagar</Chip>}
            {pay?.kind === "requested" && (
              <Chip tone="wait">
                <Hourglass className="h-3 w-3" /> Aguardando admin
              </Chip>
            )}
            {pay?.kind === "paid" && (
              <Chip tone="ok">{pay.monthly ? "Mensalista em dia" : "Pago"}</Chip>
            )}
            {pay?.kind === "monthly-missing" && <Chip tone="mute">Mensalidade não gerada</Chip>}
            {pay?.kind === "pending-charge" && <Chip tone="mute">Gerando cobrança…</Chip>}
            <span className="text-xs text-muted-foreground">
              {state.confirmedCount}/{state.capacity} confirmados
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${fill}%` }} />
          </div>
        </div>
      )}

      {pay?.kind === "pay" && pay.rejectionReason && (
        <p className="text-xs text-destructive">Recusado pelo admin: {pay.rejectionReason}</p>
      )}

      {!canceled && paymentAction && <div className="flex flex-wrap gap-2">{paymentAction}</div>}

      {state.isPast && !state.owes && !canceled && (
        <p className="text-xs text-muted-foreground">Jogo encerrado.</p>
      )}

      {!state.canRespond && !canceled && !state.isPast && (
        <p className="text-xs text-muted-foreground">
          Você poderá responder quando o admin aprovar sua carta.
        </p>
      )}

      {actionable && (
        <div className="flex flex-wrap gap-2">
          {state.response !== "CONFIRMED" ? (
            <>
              <Button
                type="button"
                size="sm"
                className="flex-1"
                disabled={busy || state.isPast}
                onClick={() => void respond("CONFIRMED")}
              >
                Vou
              </Button>
              {state.response !== "DECLINED" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={busy || state.isPast}
                  onClick={() => void respond("DECLINED")}
                >
                  Não vou
                </Button>
              )}
            </>
          ) : (
            <>
              {pay?.kind === "pay" && (
                <Button type="button" size="sm" className="flex-1" onClick={onPay}>
                  {pay.monthly ? "Pagar mensalidade" : "Pagar"} {formatCents(pay.amountCents)}
                </Button>
              )}
              {!state.isPast && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground"
                  disabled={busy}
                  onClick={dropOut}
                >
                  Não vou
                </Button>
              )}
            </>
          )}
        </div>
      )}

      <AlertDialog open={confirmDrop} onOpenChange={setConfirmDrop}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desistir deste jogo?</AlertDialogTitle>
            <AlertDialogDescription>
              Seu pagamento continua registrado; combine a devolução com o admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmDrop(false);
                void respond("DECLINED");
              }}
            >
              Não vou
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
