import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents, isValidPixKey, parseBRLToCents } from "@/lib/payments";
import { getSectionFinance, updateSectionFinance, type SectionFinance } from "@/lib/sections";

type Props = {
  sectionId: string;
  isAdmin: boolean;
};

type FormState = {
  pixKey: string;
  receiverName: string;
  city: string;
  rent: string;
  monthly: string;
  game: string;
};

function centsToInput(cents: number | null): string {
  return cents === null ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

function toForm(finance: SectionFinance): FormState {
  return {
    pixKey: finance.pix_key ?? "",
    receiverName: finance.pix_receiver_name ?? "",
    city: finance.pix_city ?? "",
    rent: centsToInput(finance.court_rent_cents),
    monthly: centsToInput(finance.monthly_fee_cents),
    game: centsToInput(finance.default_game_fee_cents),
  };
}

/** Converte o formulário em valores para o banco; devolve uma mensagem se algo estiver inválido. */
function parseForm(form: FormState): SectionFinance | string {
  const pixKey = form.pixKey.trim();
  if (pixKey && !isValidPixKey(pixKey)) {
    return "Chave Pix inválida. Use CPF ou CNPJ só com números, e-mail, telefone (+55...) ou chave aleatória.";
  }
  if (pixKey && !form.receiverName.trim()) return "Informe o nome de quem recebe o Pix.";
  if (pixKey && !form.city.trim()) return "Informe a cidade de quem recebe o Pix.";
  const money: Array<[string, string]> = [
    ["aluguel", form.rent],
    ["mensalidade", form.monthly],
    ["valor avulso", form.game],
  ];
  const cents: Array<number | null> = [];
  for (const [label, raw] of money) {
    if (!raw.trim()) {
      cents.push(null);
      continue;
    }
    const value = parseBRLToCents(raw);
    if (value === null) return `Valor de ${label} inválido. Use o formato 25,00.`;
    cents.push(value);
  }
  return {
    pix_key: pixKey || null,
    pix_receiver_name: pixKey ? form.receiverName.trim() : null,
    pix_city: pixKey ? form.city.trim() : null,
    court_rent_cents: cents[0] ?? null,
    monthly_fee_cents: cents[1] ?? null,
    default_game_fee_cents: cents[2] ?? null,
  };
}

export function FinanceiroSecao({ sectionId, isAdmin }: Props) {
  const queryClient = useQueryClient();
  const financeQuery = useQuery({
    queryKey: ["section-finance", sectionId],
    queryFn: () => getSectionFinance(sectionId),
    staleTime: 5 * 60_000,
  });
  const [form, setForm] = useState<FormState | null>(null);

  useEffect(() => {
    if (financeQuery.data && form === null) setForm(toForm(financeQuery.data));
  }, [financeQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: (finance: SectionFinance) => updateSectionFinance(sectionId, finance),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["section-finance", sectionId] });
      toast.success("Financeiro salvo.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const finance = financeQuery.data;

  async function copyPix() {
    if (!finance?.pix_key) return;
    try {
      await navigator.clipboard.writeText(finance.pix_key);
      toast.success("Chave Pix copiada.");
    } catch {
      toast.error("Não foi possível copiar a chave Pix.");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Wallet className="h-5 w-5 text-primary" />
        <h3 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
          Financeiro
        </h3>
      </div>

      {financeQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : financeQuery.isError ? (
        <p className="text-sm text-destructive">Não foi possível carregar o financeiro.</p>
      ) : !isAdmin ? (
        <div className="space-y-2 text-sm">
          {finance?.pix_key ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Pix da seção:</span>
              <span className="rounded-lg border border-border px-3 py-1.5 font-mono">
                {finance.pix_key}
              </span>
              <Button type="button" variant="secondary" size="sm" onClick={() => void copyPix()}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground">O admin ainda não cadastrou a chave Pix.</p>
          )}
          {finance?.monthly_fee_cents ? (
            <p className="text-muted-foreground">
              Mensalidade: {formatCents(finance.monthly_fee_cents)}
            </p>
          ) : null}
        </div>
      ) : form ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = parseForm(form);
            if (typeof parsed === "string") {
              toast.error(parsed);
              return;
            }
            saveMutation.mutate(parsed);
          }}
        >
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-foreground">Pix para receber</legend>
            <div className="space-y-1.5">
              <Label htmlFor="fin-pix">Chave Pix</Label>
              <Input
                id="fin-pix"
                value={form.pixKey}
                placeholder="CPF, e-mail, +5511999998888..."
                onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fin-name">Nome de quem recebe</Label>
                <Input
                  id="fin-name"
                  maxLength={25}
                  value={form.receiverName}
                  onChange={(e) => setForm({ ...form, receiverName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-city">Cidade</Label>
                <Input
                  id="fin-city"
                  maxLength={15}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-foreground">Valores (R$)</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="fin-rent">Aluguel da quadra (mês)</Label>
                <Input
                  id="fin-rent"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.rent}
                  onChange={(e) => setForm({ ...form, rent: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-monthly">Mensalidade</Label>
                <Input
                  id="fin-monthly"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.monthly}
                  onChange={(e) => setForm({ ...form, monthly: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-game">Avulso por jogo</Label>
                <Input
                  id="fin-game"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.game}
                  onChange={(e) => setForm({ ...form, game: e.target.value })}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              O valor avulso é o padrão de cada jogo cobrado; você pode mudar em cada jogo.
            </p>
          </fieldset>

          <Button type="submit" disabled={saveMutation.isPending} className="w-full sm:w-auto">
            {saveMutation.isPending ? "Salvando..." : "Salvar financeiro"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
