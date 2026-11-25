import { useMemo, useState } from "react";
import { BellRing, ChevronDown, Plus, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CartaFaixa } from "@/components/inicio/CartaFaixa";
import { JogoCard } from "@/components/inicio/JogoCard";
import { PagarSheet, type PagarTarget } from "@/components/inicio/PagarSheet";
import { DesfazerPagamento } from "@/components/DesfazerPagamento";
import type { AttendanceStatus, EventAttendance, FootballEvent } from "@/lib/events";
import { buildGameCardState, splitHomeEvents, type GameCardState } from "@/lib/game-cards";
import { canUndoPayment, type Payment } from "@/lib/payments";
import type { Player } from "@/lib/players";
import type { SectionFinance } from "@/lib/sections";
import type { AppSearch } from "@/routes/index";

type Props = {
  players: Player[];
  currentUserId: string;
  isAdmin: boolean;
  events: FootballEvent[];
  eventsLoading: boolean;
  eventsError: boolean;
  attendance: EventAttendance[];
  payments: Payment[];
  finance: SectionFinance | undefined;
  /** Carta escolhida em "Essa sou eu" aguardando o admin. */
  pendingClaimPlayer: Player | null;
  pendingValidationCount: number;
  pendingCardClaimsCount: number;
  onRespond: (eventId: string, playerId: string, status: AttendanceStatus) => Promise<void>;
  onOpenEvent: (eventId: string) => void;
  onNewEvent: () => void;
  onEditCard: () => void;
  onCancelClaim: () => void;
  onPaymentsChanged: () => Promise<void>;
  onGoTo: (aba: AppSearch["aba"]) => void;
};

export function AbaInicio({
  players,
  currentUserId,
  isAdmin,
  events,
  eventsLoading,
  eventsError,
  attendance,
  payments,
  finance,
  pendingClaimPlayer,
  pendingValidationCount,
  pendingCardClaimsCount,
  onRespond,
  onOpenEvent,
  onNewEvent,
  onEditCard,
  onCancelClaim,
  onPaymentsChanged,
  onGoTo,
}: Props) {
  const [payTarget, setPayTarget] = useState<PagarTarget | null>(null);
  const myPlayer = players.find((p) => p.user_id === currentUserId) ?? null;

  const states = useMemo(() => {
    const now = new Date();
    return new Map<string, GameCardState>(
      events.map((event) => [
        event.id,
        buildGameCardState({ event, myPlayer, attendance, payments, now }),
      ]),
    );
  }, [events, myPlayer, attendance, payments]);
  const { upcoming, previous, canceled } = splitHomeEvents(events, states);

  /** "Desfazer pagamento" da própria cobrança; o aviso de cobrança validada só nos jogos ativos. */
  function paymentAction(state: GameCardState, muted?: boolean) {
    const record = state.myPayment;
    if (!record) return undefined;
    const undo = canUndoPayment(record, { isAdmin, isOwner: true });
    if (undo.action === null && (!undo.message || muted)) return undefined;
    return (
      <DesfazerPagamento payment={record} isAdmin={isAdmin} isOwner onChanged={onPaymentsChanged} />
    );
  }

  function card(event: FootballEvent, muted?: boolean) {
    const state = states.get(event.id)!;
    return (
      <JogoCard
        key={event.id}
        event={event}
        state={state}
        muted={muted}
        paymentAction={paymentAction(state, muted)}
        onOpen={() => onOpenEvent(event.id)}
        onRespond={async (status) => {
          if (!myPlayer) return;
          try {
            await onRespond(event.id, myPlayer.id, status);
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : "Não foi possível salvar sua resposta.",
            );
          }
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
    );
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5 animate-rise">
      <h1 className="sr-only">Início</h1>

      <CartaFaixa
        player={myPlayer}
        pendingClaimPlayer={pendingClaimPlayer}
        onEdit={onEditCard}
        onCancelClaim={onCancelClaim}
      />

      {isAdmin && (pendingValidationCount > 0 || pendingCardClaimsCount > 0) && (
        <div className="flex flex-wrap gap-2">
          {pendingValidationCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onGoTo("pagamentos")}
            >
              <BellRing className="mr-1.5 h-4 w-4 text-primary" />
              {pendingValidationCount} pagamento{pendingValidationCount > 1 ? "s" : ""} para validar
            </Button>
          )}
          {pendingCardClaimsCount > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={() => onGoTo("secao")}>
              <UserCheck className="mr-1.5 h-4 w-4 text-primary" />
              {pendingCardClaimsCount} pedido{pendingCardClaimsCount > 1 ? "s" : ""} de carta
            </Button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-foreground">
          Seus jogos
        </h2>
        {isAdmin && (
          <Button type="button" size="sm" onClick={onNewEvent}>
            <Plus className="mr-1 h-4 w-4" />
            Novo jogo
          </Button>
        )}
      </div>

      {eventsLoading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Carregando jogos...</p>
      ) : eventsError ? (
        <p className="py-6 text-center text-sm text-destructive">
          Não foi possível carregar os jogos.
        </p>
      ) : upcoming.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nenhum jogo marcado.{" "}
          {isAdmin ? "Crie o próximo jogo da galera." : "Quando o admin marcar, ele aparece aqui."}
        </div>
      ) : (
        <div className="space-y-3">{upcoming.map((e) => card(e))}</div>
      )}

      {previous.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              Jogos anteriores ({previous.length})
              <ChevronDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            {previous.map((e) => card(e, true))}
          </CollapsibleContent>
        </Collapsible>
      )}

      {isAdmin && canceled.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              Cancelados ({canceled.length})
              <ChevronDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            {canceled.map((e) => card(e, true))}
          </CollapsibleContent>
        </Collapsible>
      )}

      <PagarSheet
        target={payTarget}
        finance={finance}
        onClose={() => setPayTarget(null)}
        onRequested={onPaymentsChanged}
        isAdmin={isAdmin}
      />
    </section>
  );
}
