import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { PixPagamento } from "@/components/PixPagamento";
import {
  adminSetPaymentStatus,
  requestPaymentValidation,
  undoPayment,
} from "@/lib/payment-queries";
import type { SectionFinance } from "@/lib/sections";

export type PagarTarget = {
  paymentId: string;
  amountCents: number;
  monthly: boolean;
  title: string;
};

type Props = {
  target: PagarTarget | null;
  finance: SectionFinance | undefined;
  onClose: () => void;
  onRequested: () => Promise<void>;
  /** O admin recebe o dinheiro: a própria cobrança dele vai direto para paga. */
  isAdmin?: boolean | undefined;
};

/** Folha de pagamento: Pix (QR + copia e cola) e "Já paguei". */
export function PagarSheet({ target, finance, onClose, onRequested, isAdmin }: Props) {
  const [busy, setBusy] = useState(false);

  async function request() {
    if (!target) return;
    setBusy(true);
    try {
      const paymentId = target.paymentId;
      if (isAdmin) await adminSetPaymentStatus(paymentId, "PAID");
      else await requestPaymentValidation(paymentId);
      await onRequested();
      toast.success(
        isAdmin ? "Pagamento registrado." : "Pedido enviado. O admin vai confirmar o recebimento.",
        {
          action: {
            label: "Desfazer",
            onClick: () => {
              void undoPayment(paymentId, isAdmin ? "admin-reopen" : "cancel-request")
                .then(onRequested)
                .then(() => toast.success("Cobrança marcada como não paga."))
                .catch((error: unknown) =>
                  toast.error(
                    error instanceof Error ? error.message : "Não foi possível desfazer.",
                  ),
                );
            },
          },
        },
      );
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      title={target?.monthly ? "Pagar mensalidade" : "Pagar jogo"}
      description={target?.title ?? ""}
      footer={
        <Button type="button" className="w-full" disabled={busy} onClick={() => void request()}>
          {busy
            ? "Enviando..."
            : isAdmin
              ? "Já paguei (marcar como pago)"
              : "Já paguei, pedir validação"}
        </Button>
      }
    >
      {target && <PixPagamento finance={finance} amountCents={target.amountCents} />}
    </ResponsiveDialog>
  );
}
