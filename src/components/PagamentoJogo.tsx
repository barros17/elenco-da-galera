import { useMemo, useState } from "react";
import { Check, CircleDollarSign, Hourglass, MoreHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { PixPagamento } from "@/components/PixPagamento";
import { getConfirmedAttendance, type EventAttendance, type FootballEvent } from "@/lib/events";
import {
  adminSetPaymentStatus,
  requestPaymentValidation,
  reviewPayment,
} from "@/lib/payment-queries";
import {
  formatCents,
  groupGamePaymentList,
  monthStart,
  PAYMENT_STATUS_LABELS,
  type Payment,
} from "@/lib/payments";
import type { Player } from "@/lib/players";
import type { SectionFinance } from "@/lib/sections";

type Props = {
  event: FootballEvent;
  players: Player[];
  attendance: EventAttendance[];
  /** Pagamentos da seção (jogo e mensalidade). */
  payments: Payment[];
  eligibleIds: Set<string>;
  isAdmin: boolean;
  currentUserId: string;
  finance: SectionFinance | undefined;
  onChanged: () => Promise<void>;
};

const MONTH_FORMAT = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir.";
}

export function PagamentoJogo({
  event,
  players,
  attendance,
  payments,
  eligibleIds,
  isAdmin,
  currentUserId,
  finance,
  onChanged,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState<Payment | null>(null);
  const [reason, setReason] = useState("");

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const month = monthStart(event.starts_at);
  const monthName = MONTH_FORMAT.format(new Date(`${month}T00:00:00Z`));

  /** Cobrança que vale para o jogador neste jogo: mensalidade para mensalista, senão a do jogo. */
  const relevantPayment = useMemo(() => {
    const map = new Map<string, Payment>();
    for (const p of payments) {
      const player = playersById.get(p.player_id);
      if (p.kind === "game" && p.event_id === event.id && !player?.is_monthly) {
        map.set(p.player_id, p);
      }
      if (p.kind === "monthly" && p.reference_month === month && player?.is_monthly) {
        map.set(p.player_id, p);
      }
    }
    return map;
  }, [payments, playersById, event.id, month]);

  const confirmedIds = useMemo(
    () => getConfirmedAttendance(attendance).map((row) => row.player_id),
    [attendance],
  );
  const groups = groupGamePaymentList(confirmedIds, eligibleIds, [...relevantPayment.values()]);

  const ownPlayer = players.find((p) => p.user_id === currentUserId) ?? null;
  const ownConfirmed = ownPlayer ? confirmedIds.includes(ownPlayer.id) : false;
  const ownPayment = ownPlayer ? (relevantPayment.get(ownPlayer.id) ?? null) : null;

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function playerName(id: string) {
    return playersById.get(id)?.name ?? "Jogador";
  }

  function renderOwn() {
    if (!ownPlayer) return null;
    if (!ownConfirmed) {
      return (
        <p className="text-sm text-muted-foreground">
          Confirme presença para ver o pagamento deste jogo.
        </p>
      );
    }
    if (eligibleIds.has(ownPlayer.id)) {
      return (
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Check className="h-4 w-4 text-primary" />
          Pagamento ok — você está no sorteio.
        </p>
      );
    }
    if (!ownPayment) {
      return (
        <p className="text-sm text-muted-foreground">
          {ownPlayer.is_monthly
            ? `Sua mensalidade de ${monthName} ainda não foi gerada. Fale com o admin.`
            : "Sua cobrança ainda está sendo gerada. Atualize em instantes."}
        </p>
      );
    }
    if (ownPayment.status === "REQUESTED") {
      return (
        <p className="flex items-center gap-2 text-sm text-foreground">
          <Hourglass className="h-4 w-4 text-primary" />
          Pedido enviado. Aguardando o admin confirmar o recebimento.
        </p>
      );
    }
    return (
      <div className="space-y-3">
        {ownPayment.kind === "monthly" && (
          <p className="text-sm text-muted-foreground">
            Você é mensalista: pague a mensalidade de {monthName} para jogar todos os jogos do mês.
          </p>
        )}
        {ownPayment.rejection_reason && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            O admin recusou o último pedido: {ownPayment.rejection_reason}
          </p>
        )}
        <PixPagamento finance={finance} amountCents={ownPayment.amount_cents} />
        <Button
          type="button"
          className="w-full"
          disabled={busy}
          onClick={() =>
            void run(() => requestPaymentValidation(ownPayment.id), "Pedido enviado ao admin.")
          }
        >
          Já paguei, pedir validação
        </Button>
      </div>
    );
  }

  function adminActions(playerId: string) {
    const payment = relevantPayment.get(playerId);
    if (!isAdmin || !payment) return null;
    return (
      <span className="flex shrink-0 items-center gap-1">
        {payment.status === "REQUESTED" && (
          <>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => reviewPayment(payment.id, true), "Pagamento confirmado.")
              }
            >
              Aceitar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setReason("");
                setRejecting(payment);
              }}
            >
              Recusar
            </Button>
          </>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              icon={<MoreHorizontal className="h-4 w-4" />}
              aria-label={`Mais opções de pagamento de ${playerName(playerId)}`}
              disabled={busy}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {payment.status !== "PAID" && (
              <DropdownMenuItem
                onClick={() =>
                  void run(() => adminSetPaymentStatus(payment.id, "PAID"), "Marcado como pago.")
                }
              >
                Marcar pago (recebi)
              </DropdownMenuItem>
            )}
            {payment.status !== "WAIVED" && (
              <DropdownMenuItem
                onClick={() =>
                  void run(
                    () => adminSetPaymentStatus(payment.id, "WAIVED"),
                    "Liberado para o sorteio.",
                  )
                }
              >
                Liberar sem pagamento
              </DropdownMenuItem>
            )}
            {payment.status !== "PENDING" && (
              <DropdownMenuItem
                onClick={() =>
                  void run(() => adminSetPaymentStatus(payment.id, "PENDING"), "Cobrança reaberta.")
                }
              >
                Reabrir cobrança
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    );
  }

  function renderList(title: string, ids: string[], icon: React.ReactNode, empty: string) {
    return (
      <div className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-foreground">
          {icon}
          {title} ({ids.length})
        </h3>
        {ids.length === 0 ? (
          <p className="text-xs text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-1">
            {ids.map((id) => {
              const payment = relevantPayment.get(id);
              const player = playersById.get(id);
              return (
                <li
                  key={id}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-sm"
                >
                  <span className="min-w-0 truncate">
                    {playerName(id)}
                    {player?.is_monthly && (
                      <span className="ml-1 text-xs text-muted-foreground">(mensalidade)</span>
                    )}
                    {payment ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {formatCents(payment.amount_cents)} ·{" "}
                        {PAYMENT_STATUS_LABELS[payment.status]}
                      </span>
                    ) : player?.is_monthly ? (
                      <span className="ml-2 text-xs text-muted-foreground">não gerada</span>
                    ) : null}
                  </span>
                  {adminActions(id)}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase text-foreground">
          <CircleDollarSign className="h-5 w-5 text-primary" />
          Jogo cobrado · {formatCents(event.game_fee_cents ?? 0)}
        </h2>
        <p className="text-xs text-muted-foreground">
          Só entra no sorteio quem confirmou presença e teve o pagamento validado pelo admin.
        </p>
        {renderOwn()}
      </div>

      <div className="space-y-5 rounded-2xl border border-border bg-card p-4">
        {renderList(
          "Aguardando admin",
          groups.requested,
          <Hourglass className="h-4 w-4 text-primary" />,
          "Ninguém aguardando validação.",
        )}
        {renderList(
          "Falta pagar",
          groups.missing,
          <X className="h-4 w-4 text-destructive" />,
          "Todos os confirmados pagaram.",
        )}
        {renderList(
          "Pago",
          groups.paid,
          <Check className="h-4 w-4 text-primary" />,
          "Ninguém pagou ainda.",
        )}
      </div>

      <AlertDialog open={rejecting !== null} onOpenChange={(open) => !open && setRejecting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recusar pagamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {rejecting ? playerName(rejecting.player_id) : ""} volta para "Falta pagar" e pode
              pedir validação de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Motivo (opcional)</Label>
            <Input
              id="reject-reason"
              maxLength={140}
              value={reason}
              placeholder="Ex.: o Pix não caiu"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                const target = rejecting;
                if (!target) return;
                void run(() => reviewPayment(target.id, false, reason), "Pagamento recusado.").then(
                  () => setRejecting(null),
                );
              }}
            >
              Recusar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
