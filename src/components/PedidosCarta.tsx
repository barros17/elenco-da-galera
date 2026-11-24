import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { listSectionCardClaims, reviewCardClaim } from "@/lib/card-claim-queries";

type Props = {
  sectionId: string;
  onChanged: () => Promise<void>;
};

/** Pedidos de "essa carta sou eu" aguardando o admin. Some quando não há pedidos. */
export function PedidosCarta({ sectionId, onChanged }: Props) {
  const queryClient = useQueryClient();
  const claimsQuery = useQuery({
    queryKey: ["card-claims", sectionId, "admin"],
    queryFn: () => listSectionCardClaims(sectionId),
    refetchInterval: 30_000,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) => reviewCardClaim(id, approve),
    onSuccess: async (_data, { approve }) => {
      await queryClient.invalidateQueries({ queryKey: ["card-claims"] });
      await onChanged();
      toast.success(approve ? "Carta vinculada ao participante." : "Pedido recusado.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível responder."),
  });

  const claims = claimsQuery.data ?? [];
  if (claims.length === 0) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-primary/50 bg-card p-5">
      <div className="flex items-center gap-2">
        <UserCheck className="h-5 w-5 text-primary" />
        <h3 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
          Pedidos de carta ({claims.length})
        </h3>
      </div>
      <ul className="space-y-2">
        {claims.map((claim) => (
          <li
            key={claim.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
          >
            <span className="min-w-0">
              <strong>{claim.requester_name}</strong> diz que é{" "}
              <strong className="text-primary">{claim.player_name}</strong>
            </span>
            <span className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ id: claim.id, approve: true })}
              >
                <Check className="mr-1 h-4 w-4" />
                Aprovar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ id: claim.id, approve: false })}
              >
                <X className="mr-1 h-4 w-4" />
                Recusar
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
