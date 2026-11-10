# Linha de base da UI

Data: 2026-11-10

O smoke da Fase 0 foi executado contra a tela pública de login em 320, 360, 390, 768 e 1280 px. As telas autenticadas não puderam ser exercitadas porque o ambiente não forneceu uma sessão/dados de teste; o script aceita esses cenários pela variável `MOBILE_SMOKE_SCREENS`.

## Falhas observadas

- Em 320, 360 e 390 px, o botão de marca do header (`ELENCO DA GALERA`) mede 32 px de altura, abaixo do alvo de toque de 44 px.
- Não foram detectados overflow horizontal, elementos cortados, sobreposição entre interativos ou linhas com alturas diferentes na tela de login.

## Capturas

As capturas públicas foram salvas em `docs/screens/before/<viewport>/login.png`. A auditoria falha enquanto o botão do header não atingir o alvo mobile; isso é critério para a Fase 2.
