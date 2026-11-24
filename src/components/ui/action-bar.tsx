import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * ActionBar — agrupa ações primárias/secundárias de uma tela ou diálogo.
 *
 * layout:
 *   "end"   → alinha à direita (padrão para diálogos desktop)
 *   "split" → primária à direita, secundária à esquerda
 *   "stack" → sempre coluna (uso raro, ex: onboarding)
 *
 * Em mobile (< sm), independente de `layout`, os botões empilham em coluna
 * com largura total e a ação primária fica em cima (flex-col-reverse).
 */
type ActionBarProps = {
  layout?: "end" | "split" | "stack";
  className?: string;
  children: React.ReactNode;
};

export function ActionBar({ layout = "end", className, children }: ActionBarProps) {
  return (
    <div
      className={cn(
        // mobile: coluna reversa (primária fica no topo)
        "flex flex-col-reverse gap-2 [&>*]:w-full",
        // sm+: linha, botões voltam ao tamanho intrínseco
        "sm:flex-row sm:[&>*]:w-auto",
        layout === "end" && "sm:justify-end",
        layout === "split" && "sm:justify-between",
        layout === "stack" && "flex-col [&>*]:w-full",
        className,
      )}
    >
      {children}
    </div>
  );
}
