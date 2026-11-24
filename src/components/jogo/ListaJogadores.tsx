import { useState } from "react";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { PlayerPhoto } from "@/components/PlayerPhoto";
import { AcoesPagamentoAdmin } from "@/components/AcoesPagamentoAdmin";
import type { AttendanceStatus, FootballEvent } from "@/lib/events";
import type { PaymentChip, PlayerRowStatus } from "@/lib/game-cards";
import { monthStart, type Payment } from "@/lib/payments";
import type { Player } from "@/lib/players";
import { cn } from "@/lib/utils";

type Row = { player: Player; status: PlayerRowStatus };
type Filter = "all" | "going" | "owing";

type Props = {
  event: FootballEvent;
  rows: Row[];
  isAdmin: boolean;
  currentUserId: string;
  payments: Payment[];
  loading: boolean;
  error: boolean;
  busy: boolean;
  onSetAttendance: (playerId: string, status: AttendanceStatus) => void;
  onPaymentsChanged: () => Promise<void>;
};

const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  CONFIRMED: "Vai",
  DECLINED: "Não vai",
  PENDING: "Pendente",
};

function paymentLabel(
  chip: PaymentChip,
): { text: string; tone: "ok" | "warn" | "wait" | "mute" } | null {
  switch (chip.kind) {
    case "free":
      return null;
    case "pay":
      return { text: "Falta pagar", tone: "warn" };
    case "requested":
      return { text: "Aguardando", tone: "wait" };
    case "paid":
      return { text: chip.monthly ? "Mensalista em dia" : "Pago", tone: "ok" };
    case "monthly-missing":
      return { text: "Mensalidade não gerada", tone: "warn" };
    case "pending-charge":
      return { text: "Sem cobrança", tone: "mute" };
  }
}

function owes(chip: PaymentChip | null): boolean {
  return chip !== null && chip.kind !== "free" && chip.kind !== "paid";
}

function Pill({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "wait" | "mute";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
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

export function ListaJogadores({
  event,
  rows,
  isAdmin,
  currentUserId,
  payments,
  loading,
  error,
  busy,
  onSetAttendance,
  onPaymentsChanged,
}: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const charged = event.is_charged;
  const month = monthStart(event.starts_at);

  const going = rows.filter((r) => r.status.attendance === "CONFIRMED");
  const owing = going.filter((r) => owes(r.status.payment));
  const shown = filter === "going" ? going : filter === "owing" ? owing : rows;

  function chargeFor(player: Player): Payment | undefined {
    return player.is_monthly
      ? payments.find(
          (p) => p.player_id === player.id && p.kind === "monthly" && p.reference_month === month,
        )
      : payments.find(
          (p) => p.player_id === player.id && p.kind === "game" && p.event_id === event.id,
        );
  }

  const filters: Array<{ key: Filter; label: string }> = [
    { key: "all", label: `Todos (${rows.length})` },
    { key: "going", label: `Vão (${going.length})` },
    ...(charged ? [{ key: "owing" as const, label: `Falta pagar (${owing.length})` }] : []),
  ];

  return (
    <section className="space-y-3" aria-label="Jogadores">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar jogadores">
        {filters.map((f) => (
          <Button
            key={f.key}
            type="button"
            size="sm"
            variant={filter === f.key ? "default" : "outline"}
            className="rounded-full"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando lista...</p>
      ) : error ? (
        <p className="text-sm text-destructive">Não foi possível carregar a lista de presença.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguém neste filtro.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map(({ player, status }) => {
            const pay = status.payment ? paymentLabel(status.payment) : null;
            const charge =
              isAdmin && status.attendance === "CONFIRMED" ? chargeFor(player) : undefined;
            return (
              <li
                key={player.id}
                data-testid="attendance-row"
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border px-3 py-2"
              >
                <span
                  data-testid="attendance-player"
                  className="flex min-w-0 flex-1 items-center gap-2"
                >
                  <PlayerPhoto
                    photoUrl={player.photo_url}
                    alt=""
                    ariaHidden
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                    fallback={
                      <UserRound className="h-8 w-8 shrink-0 rounded-full bg-muted p-1.5 text-muted-foreground" />
                    }
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{player.name}</span>
                    {player.user_id === currentUserId && (
                      <span className="block text-xs text-muted-foreground">Você</span>
                    )}
                  </span>
                </span>
                <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  {isAdmin && event.status === "scheduled" ? (
                    <NativeSelect
                      data-testid="attendance-status"
                      value={status.attendance}
                      disabled={busy}
                      onChange={(e) =>
                        onSetAttendance(player.id, e.target.value as AttendanceStatus)
                      }
                      aria-label={`Presença de ${player.name}`}
                      className="h-9 w-auto min-w-[6.5rem] px-2 text-xs"
                    >
                      <option value="PENDING">Pendente</option>
                      <option value="CONFIRMED">Vai</option>
                      <option value="DECLINED">Não vai</option>
                    </NativeSelect>
                  ) : (
                    <span data-testid="attendance-status">
                      <Pill
                        tone={
                          status.attendance === "CONFIRMED"
                            ? "ok"
                            : status.attendance === "DECLINED"
                              ? "warn"
                              : "mute"
                        }
                      >
                        {ATTENDANCE_LABEL[status.attendance]}
                      </Pill>
                    </span>
                  )}
                  {pay && <Pill tone={pay.tone}>{pay.text}</Pill>}
                  {charge && (
                    <AcoesPagamentoAdmin
                      payment={charge}
                      playerName={player.name}
                      onChanged={onPaymentsChanged}
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
