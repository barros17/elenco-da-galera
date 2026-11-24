import * as React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * IconButton — botão de ícone com área de toque ≥ 44px em mobile.
 * `aria-label` é obrigatório para acessibilidade.
 * `tooltip` mostra o label em desktop via Tooltip.
 */
type IconButtonProps = Omit<ButtonProps, "size" | "children"> & {
  /** Descrição acessível obrigatória */
  "aria-label": string;
  /** Ícone Lucide ou outro elemento SVG */
  icon: React.ReactNode;
  /** Se true, usa size="icon-sm" (visualmente menor, área de toque mantida) */
  small?: boolean;
  /** Exibe tooltip no desktop */
  tooltip?: boolean;
};

export function IconButton({
  "aria-label": ariaLabel,
  icon,
  small = false,
  tooltip = true,
  className,
  ...props
}: IconButtonProps) {
  const btn = (
    <Button
      size={small ? "icon-sm" : "icon"}
      aria-label={ariaLabel}
      className={cn(className)}
      {...props}
    >
      {icon}
    </Button>
  );

  if (!tooltip) return btn;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{btn}</TooltipTrigger>
      <TooltipContent>{ariaLabel}</TooltipContent>
    </Tooltip>
  );
}
