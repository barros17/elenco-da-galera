import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * PageHeader — título da página + ações opcionais.
 * Em telas estreitas, as ações quebram para baixo do título sem overflow.
 * A ação primária fica como botão de largura total abaixo do título no mobile.
 */
type PageHeaderProps = {
  title: React.ReactNode;
  /** Ações (botões). Em mobile ficam abaixo do título em coluna. */
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {typeof title === "string" ? (
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight">{title}</h1>
        ) : (
          title
        )}
      </div>
      {actions && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center [&>*]:w-full sm:[&>*]:w-auto">
          {actions}
        </div>
      )}
    </div>
  );
}
