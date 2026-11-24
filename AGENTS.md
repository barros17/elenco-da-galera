## Project rules

- O algoritmo de sorteio de times (snake draft + hill climbing + função de custo) vive só em `src/lib/team-balancer.ts`, para facilitar ajustes sem tocar na UI.
- Regras de overall, posições e skills ficam em `src/lib/players.ts`; a UI nunca recalcula overall por conta própria.
- O app usa autenticação do Supabase e seções; não há isolamento por `session_id` no frontend.
- A seção e os membros são geridos no banco via Supabase; a autenticação e permissões ficam no servidor/DB.
- Fotos de jogador são redimensionadas no navegador e armazenadas em bucket privado; `photo_url` guarda o caminho do objeto. Buckets públicos não devem ser usados.
- O enquadramento das fotos é feito no navegador em `PhotoCropper.tsx`, com saída quadrada de 512px e preservação de transparência em PNG.
- Regras de pagamento, valores em centavos e payload Pix (BR Code) ficam em `src/lib/payments.ts`; status de pagamento, mensalistas, financeiro da seção e vínculo de carta só mudam por RPC no banco, e a lista de quem pode ser sorteado vem de `get_event_draw_eligible`.
- O estado do cartão de jogo (Início) e da lista de jogadores do detalhe vem de `src/lib/game-cards.ts`; os componentes em `src/components/inicio` e `src/components/jogo` só exibem.
- Novas migrations ficam em `supabase/migrations` com timestamp posterior ao último arquivo; RLS e validações sensíveis devem ser feitas no banco, nunca somente na UI.
