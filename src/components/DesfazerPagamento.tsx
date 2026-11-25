import { useState } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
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
import { undoPayment } from "@/lib/payment-queries";
import { canUndoPayment, type Payment } from "@/lib/payments";

type Props = {
  payment: Pick<Payment, "id" | "status">;
  isAdmin: boolean;
  isOwner: boolean;
  onChanged: () => Promise<void>;
};

/** Botão "Desfazer pagamento" da própria cobrança, com confirmação. As regras vêm de `canUndoPayment`. */
export function DesfazerPagamento({ payment, isAdmin, isOwner, onChanged }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const undo = canUndoPayment(payment, { isAdmin, isOwner });

  if (undo.action === null) {
    return undo.message ? <p className="text-xs text-muted-foreground">{undo.message}</p> : null;
  }
  const action = undo.action;

  async function confirm() {
    setBusy(true);
    try {
      await undoPayment(payment.id, action);
      await onChanged();
      toast.success("Cobrança marcada como não paga.");
      setConfirming(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível desfazer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={() => setConfirming(true)}
      >
        <Undo2 className="mr-1.5 h-4 w-4" />
        Desfazer pagamento
      </Button>
      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marcar esta cobrança como não paga?</AlertDialogTitle>
            <AlertDialogDescription>
              {action === "cancel-request"
                ? "O pedido de validação é cancelado e a cobrança volta para “Falta pagar”."
                : "A cobrança volta para “Falta pagar”."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void confirm();
              }}
            >
              {busy ? "Desfazendo..." : "Marcar como não paga"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
