import { useState } from "react";
import { UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PlayerCard } from "@/components/PlayerCard";
import { PlayerForm } from "@/components/PlayerForm";
import type { PlayerInput } from "@/lib/player-queries";
import type { Player } from "@/lib/players";

type Props = {
  /** Cartas da seção sem dono (criadas pelo admin). */
  unclaimedPlayers: Player[];
  onCreate: (input: PlayerInput) => Promise<Player>;
  onClaim: (playerId: string) => Promise<void>;
  draftKey?: string;
};

export function OnboardingCarta({ unclaimedPlayers, onCreate, onClaim, draftKey }: Props) {
  const [claimingId, setClaimingId] = useState<string | null>(null);

  async function handleClaim(playerId: string) {
    setClaimingId(playerId);
    try {
      await onClaim(playerId);
      toast.success("Pedido enviado. O admin vai confirmar que essa carta é sua.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o pedido.");
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1 text-center">
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-foreground">
          Configure sua <span className="text-primary">carta</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Sua carta é você no elenco: ela aparece nos jogos, no sorteio e nos pagamentos.
        </p>
      </header>

      {unclaimedPlayers.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div>
            <h2 className="font-display text-lg font-bold uppercase text-foreground">
              Já tem uma carta sua aqui?
            </h2>
            <p className="text-sm text-muted-foreground">
              O admin pode ter criado sua carta antes de você entrar. Escolha a sua e ele confirma.
            </p>
          </div>
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {unclaimedPlayers.map((player) => (
              <li key={player.id} className="flex shrink-0 flex-col items-center gap-2">
                <PlayerCard
                  name={player.name}
                  position={player.position}
                  skills={player.skills}
                  weakFoot={player.weak_foot}
                  photoUrl={player.photo_url}
                  overall={player.overall}
                  size="sm"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full gap-1"
                  disabled={claimingId !== null}
                  onClick={() => void handleClaim(player.id)}
                >
                  <UserCheck className="h-4 w-4" />
                  {claimingId === player.id ? "Enviando..." : "Essa sou eu"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-lg font-bold uppercase text-foreground">
          {unclaimedPlayers.length > 0 ? "Ou crie sua carta" : "Crie sua carta"}
        </h2>
        <PlayerForm canCancel={false} onSubmit={onCreate} draftKey={draftKey} />
      </div>
    </section>
  );
}
