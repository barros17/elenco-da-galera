import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";

/**
 * Providers globais do app, montados uma única vez na rota raiz.
 * Componentes compartilhados (ex.: IconButton) dependem deles — não remova sem
 * conferir os testes em app-providers.test.ts.
 */
export function AppProviders({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Exigido pelo Tooltip do Radix usado no IconButton. */}
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>
  );
}
