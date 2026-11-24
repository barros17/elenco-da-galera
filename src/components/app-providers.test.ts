import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import { AppProviders } from "@/components/AppProviders";
import { IconButton } from "@/components/ui/icon-button";

// Regressão: o IconButton envolve o botão em um Tooltip do Radix, que exige um
// TooltipProvider acima. Sem ele, qualquer tela logada (menu da conta) caía em
// "Esta página não carregou" com "`Tooltip` must be used within `TooltipProvider`".

const iconButton = () =>
  createElement(IconButton, { "aria-label": "Menu da conta", icon: createElement("svg") });

describe("AppProviders", () => {
  it("permite renderizar IconButton com tooltip (menu da conta)", () => {
    const html = renderToString(
      createElement(AppProviders, { queryClient: new QueryClient(), children: iconButton() }),
    );
    expect(html).toContain('aria-label="Menu da conta"');
  });

  it("IconButton sem os providers do app falha (documenta a dependência)", () => {
    expect(() => renderToString(iconButton())).toThrow(/TooltipProvider/);
  });
});
