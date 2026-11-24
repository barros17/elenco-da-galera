import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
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
import { adminSetPaymentStatus, reviewPayment } from "@/lib/payment-queries";
import type { Payment } from "@/lib/payments";

type Props = {
  payment: Payment;
  playerName: string;
  onChanged: () => Promise<void>;
};

/** Ações do admin sobre uma cobrança: aceitar/recusar pedido, marcar pago, liberar, reabrir. */
export function AcoesPagamentoAdmin({ payment, playerName, onChanged }: Props) {
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  async function run(action: () => Promise<void>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex shrink-0 items-center gap-1">
      {payment.status === "REQUESTED" && (
        <>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void run(() => reviewPayment(payment.id, true), "Pagamento confirmado.")}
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
              setRejectOpen(true);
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
            aria-label={`Mais opções de pagamento de ${playerName}`}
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
                  "Liberado sem pagamento.",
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

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recusar pagamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {playerName} volta para "Falta pagar" e pode pedir validação de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`reject-${payment.id}`}>Motivo (opcional)</Label>
            <Input
              id={`reject-${payment.id}`}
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
                void run(
                  () => reviewPayment(payment.id, false, reason),
                  "Pagamento recusado.",
                ).then((ok) => ok && setRejectOpen(false));
              }}
            >
              Recusar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}
