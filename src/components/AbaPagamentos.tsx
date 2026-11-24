import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarPlus, Hourglass, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AcoesPagamentoAdmin } from "@/components/AcoesPagamentoAdmin";
import { PixPagamento } from "@/components/PixPagamento";
import type { FootballEvent } from "@/lib/events";
import {
  generateMonthlyPayments,
  getMonthSummary,
  requestPaymentValidation,
} from "@/lib/payment-queries";
import { formatCents, monthStart, PAYMENT_STATUS_LABELS, type Payment } from "@/lib/payments";
import type { Player } from "@/lib/players";
import type { SectionFinance } from "@/lib/sections";
import { cn } from "@/lib/utils";

type Props = {
  sectionId: string;
  isAdmin: boolean;
  currentUserId: string;
  players: Player[];
  events: FootballEvent[];
  payments: Payment[];
  paymentsLoading: boolean;
  paymentsError: boolean;
  finance: SectionFinance | undefined;
  onChanged: () => Promise<void>;
};

const MONTH_LABEL = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_LABEL = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

function monthLabel(month: string) {
  return MONTH_LABEL.format(new Date(`${month}T00:00:00Z`));
}

const STATUS_ORDER: Record<Payment["status"], number> = {
  PENDING: 0,
  REQUESTED: 1,
  PAID: 2,
  WAIVED: 3,
};

export function AbaPagamentos({
  sectionId,
  isAdmin,
  currentUserId,
  players,
  events,
  payments,
  paymentsLoading,
  paymentsError,
  finance,
  onChanged,
}: Props) {
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [openPix, setOpenPix] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const ownPlayer = players.find((p) => p.user_id === currentUserId) ?? null;

  function describe(payment: Payment) {
    if (payment.kind === "monthly" && payment.reference_month) {
      return `Mensalidade de ${monthLabel(payment.reference_month)}`;
    }
    const event = payment.event_id ? eventsById.get(payment.event_id) : undefined;
    return event ? `${event.title} · ${DATE_LABEL.format(new Date(event.starts_at))}` : "Jogo";
  }

  const myPayments = useMemo(
    () =>
      payments
        .filter((p) => p.player_id === ownPlayer?.id)
        .sort(
          (a, b) =>
            STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
            b.created_at.localeCompare(a.created_at),
        ),
    [payments, ownPlayer?.id],
  );

  const requested = useMemo(() => payments.filter((p) => p.status === "REQUESTED"), [payments]);
  const monthlyPlayers = useMemo(() => players.filter((p) => p.is_monthly), [players]);
  const monthlyByPlayer = useMemo(
    () =>
      new Map(
        payments
          .filter((p) => p.kind === "monthly" && p.reference_month === month)
          .map((p) => [p.player_id, p]),
      ),
    [payments, month],
  );

  const summaryQuery = useQuery({
    queryKey: ["month-summary", sectionId, month],
    queryFn: () => getMonthSummary(sectionId, month),
    enabled: isAdmin,
  });

  const generateMutation = useMutation({
    mutationFn: () => generateMonthlyPayments(sectionId, month),
    onSuccess: async (count) => {
      await onChanged();
      toast.success(
        count === 0
          ? "Todos os mensalistas já têm a cobrança deste mês."
          : `${count} mensalidade${count > 1 ? "s" : ""} gerada${count > 1 ? "s" : ""}.`,
      );
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar."),
  });

  async function requestValidation(paymentId: string) {
    setBusy(true);
    try {
      await requestPaymentValidation(paymentId);
      await onChanged();
      setOpenPix(null);
      toast.success("Pedido enviado ao admin.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }

  if (paymentsLoading) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Carregando...</p>;
  }
  if (paymentsError) {
    return (
      <p className="py-12 text-center text-sm text-destructive">
        Não foi possível carregar os pagamentos. Verifique se as migrations de pagamentos foram
        aplicadas.
      </p>
    );
  }

  const summary = summaryQuery.data;
  const rent = summary?.court_rent_cents ?? 0;
  const balance = (summary?.paid_cents ?? 0) - rent;

  return (
    <section className="mx-auto max-w-2xl space-y-6 animate-rise">
      <h1 className="sr-only">Pagamentos</h1>

      {/* ── Minhas cobranças ─────────────────────────────────────────────── */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-primary" />
          <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
            Minhas cobranças
          </h2>
        </div>
        {!ownPlayer ? (
          <p className="text-sm text-muted-foreground">Crie sua carta para receber cobranças.</p>
        ) : myPayments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma cobrança por enquanto.</p>
        ) : (
          <ul className="space-y-2">
            {myPayments.map((payment) => (
              <li key={payment.id} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">{describe(payment)}</span>
                    <span className="ml-2 text-muted-foreground">
                      {formatCents(payment.amount_cents)}
                    </span>
                  </span>
                  <StatusPill status={payment.status} />
                </div>
                {payment.status === "PENDING" && (
                  <>
                    {payment.rejection_reason && (
                      <p className="text-xs text-destructive">
                        Recusado pelo admin: {payment.rejection_reason}
                      </p>
                    )}
                    {openPix === payment.id ? (
                      <PixPagamento finance={finance} amountCents={payment.amount_cents} />
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setOpenPix(openPix === payment.id ? null : payment.id)}
                      >
                        {openPix === payment.id ? "Esconder Pix" : "Pagar com Pix"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void requestValidation(payment.id)}
                      >
                        Já paguei, pedir validação
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {isAdmin && (
        <>
          {/* ── Fila de validação ───────────────────────────────────────── */}
          <div className="space-y-3 rounded-2xl border border-primary/50 bg-card p-5">
            <div className="flex items-center gap-2">
              <Hourglass className="h-5 w-5 text-primary" />
              <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                Aguardando validação ({requested.length})
              </h2>
            </div>
            {requested.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum pedido para validar.</p>
            ) : (
              <ul className="space-y-2">
                {requested.map((payment) => {
                  const name = playersById.get(payment.player_id)?.name ?? "Jogador";
                  return (
                    <li
                      key={payment.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <span className="min-w-0">
                        <strong>{name}</strong> · {describe(payment)} ·{" "}
                        {formatCents(payment.amount_cents)}
                      </span>
                      <AcoesPagamentoAdmin
                        payment={payment}
                        playerName={name}
                        onChanged={onChanged}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* ── Mês ─────────────────────────────────────────────────────── */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pay-month">Mês</Label>
                <Input
                  id="pay-month"
                  type="month"
                  value={month.slice(0, 7)}
                  onChange={(e) => e.target.value && setMonth(`${e.target.value}-01`)}
                  className="w-44"
                />
              </div>
              <Button
                type="button"
                disabled={generateMutation.isPending}
                onClick={() => generateMutation.mutate()}
              >
                <CalendarPlus className="mr-2 h-4 w-4" />
                Gerar mensalidades
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Arrecadado" value={formatCents(summary?.paid_cents ?? 0)} />
              <Stat label="Aluguel" value={rent ? formatCents(rent) : "Não definido"} />
              <Stat
                label={balance >= 0 ? "Sobra" : "Falta"}
                value={formatCents(Math.abs(balance))}
                tone={balance >= 0 ? "good" : "bad"}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {summary
                ? `${summary.pending_count} em aberto · ${summary.requested_count} aguardando · ${summary.waived_count} liberados sem pagar`
                : "Carregando resumo..."}
            </p>

            <div className="space-y-2">
              <h3 className="text-sm font-bold uppercase tracking-wide text-foreground">
                Mensalistas de {monthLabel(month)} ({monthlyPlayers.length})
              </h3>
              {monthlyPlayers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum mensalista. Marque no Elenco, no menu de cada carta.
                </p>
              ) : (
                <ul className="space-y-1">
                  {monthlyPlayers.map((player) => {
                    const payment = monthlyByPlayer.get(player.id);
                    return (
                      <li
                        key={player.id}
                        className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-sm"
                      >
                        <span className="min-w-0 truncate">{player.name}</span>
                        {payment ? (
                          <span className="flex items-center gap-2">
                            <StatusPill status={payment.status} />
                            <AcoesPagamentoAdmin
                              payment={payment}
                              playerName={player.name}
                              onChanged={onChanged}
                            />
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Não gerada</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: Payment["status"] }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-bold",
        status === "PAID" && "bg-primary/15 text-primary",
        status === "WAIVED" && "bg-muted text-muted-foreground",
        status === "REQUESTED" && "bg-secondary text-secondary-foreground",
        status === "PENDING" && "bg-destructive/15 text-destructive",
      )}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-display text-xl font-bold",
          tone === "good" && "text-primary",
          tone === "bad" && "text-destructive",
        )}
      >
        {value}
      </p>
    </div>
  );
}
