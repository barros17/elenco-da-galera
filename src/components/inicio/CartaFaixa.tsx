import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlayerCard } from "@/components/PlayerCard";
import { POSITION_LABELS, type Player } from "@/lib/players";
import { cn } from "@/lib/utils";

type Props = {
  /** Carta do usuário; nula enquanto ele não tem carta própria. */
  player: Player | null;
  /** Carta escolhida em "Essa sou eu", aguardando o admin. */
  pendingClaimPlayer: Player | null;
  onEdit: () => void;
  onCancelClaim: () => void;
};

function MiniCard({ player, dimmed }: { player: Player; dimmed?: boolean }) {
  // PlayerCard "sm" tem 160px de largura; reduzimos para caber na faixa.
  return (
    <div
      className={cn("relative h-[134px] w-24 shrink-0 overflow-hidden", dimmed && "opacity-60")}
      aria-hidden="true"
    >
      <div className="origin-top-left scale-[0.6]">
        <PlayerCard
          name={player.name}
          position={player.position}
          skills={player.skills}
          weakFoot={player.weak_foot}
          photoUrl={player.photo_url}
          overall={player.overall}
          size="sm"
        />
      </div>
    </div>
  );
}

function WeakFoot({ value }: { value: number }) {
  return (
    <span aria-label={`Perna ruim ${value} de 5`}>
      {"★".repeat(value)}
      <span className="text-muted-foreground/40">{"★".repeat(5 - value)}</span>
    </span>
  );
}

export function CartaFaixa({ player, pendingClaimPlayer, onEdit, onCancelClaim }: Props) {
  const shown = player ?? pendingClaimPlayer;
  if (!shown) return null;
  const pending = !player;

  return (
    <section
      aria-label="Sua carta"
      className="flex items-center gap-4 rounded-2xl border border-border bg-card p-3"
    >
      <MiniCard player={shown} dimmed={pending} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate font-display text-2xl font-extrabold uppercase leading-none text-foreground">
          {shown.name}
        </p>
        <p className="text-sm text-muted-foreground">
          {POSITION_LABELS[shown.position]} · Overall {shown.overall}
        </p>
        <p className="text-sm text-primary">
          <WeakFoot value={shown.weak_foot} />
        </p>
        {pending ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Aguardando o admin confirmar que é você.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={onCancelClaim}>
              Cancelar pedido
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide",
                shown.is_monthly ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
              )}
            >
              {shown.is_monthly ? "Mensalista" : "Avulso"}
            </span>
            <Button type="button" size="sm" variant="secondary" onClick={onEdit}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Editar carta
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
