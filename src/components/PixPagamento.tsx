import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buildPixPayload, formatCents } from "@/lib/payments";
import type { SectionFinance } from "@/lib/sections";

type Props = {
  finance: SectionFinance | undefined;
  amountCents: number;
};

/** Mostra valor, QR Code e Pix copia e cola da chave da seção. */
export function PixPagamento({ finance, amountCents }: Props) {
  const payload = useMemo(() => {
    if (!finance?.pix_key || !finance.pix_receiver_name || !finance.pix_city) return null;
    return buildPixPayload({
      key: finance.pix_key,
      name: finance.pix_receiver_name,
      city: finance.pix_city,
      amountCents,
    });
  }, [finance, amountCents]);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setQr(null);
    if (!payload) return;
    QRCode.toDataURL(payload, { margin: 1, width: 220 })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch((error: unknown) => console.error("QR Code do Pix falhou:", error));
    return () => {
      active = false;
    };
  }, [payload]);

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }

  if (!payload || !finance?.pix_key) {
    return (
      <p className="text-sm text-muted-foreground">
        Valor: <strong className="text-foreground">{formatCents(amountCents)}</strong>. O admin
        ainda não cadastrou a chave Pix — combine o pagamento com ele.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-background/60 p-4 text-center">
      <p className="text-sm text-muted-foreground">
        Pague <strong className="text-lg text-primary">{formatCents(amountCents)}</strong> para{" "}
        {finance.pix_receiver_name}
      </p>
      {qr ? (
        <img
          src={qr}
          alt="QR Code Pix"
          width={220}
          height={220}
          className="rounded-lg bg-white p-1"
        />
      ) : (
        <div className="h-[220px] w-[220px] animate-pulse rounded-lg bg-muted" aria-hidden="true" />
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => void copy(payload, "Pix copia e cola copiado.")}
        >
          <Copy className="mr-2 h-4 w-4" />
          Copiar Pix copia e cola
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void copy(finance.pix_key!, "Chave Pix copiada.")}
        >
          Copiar chave
        </Button>
      </div>
    </div>
  );
}
