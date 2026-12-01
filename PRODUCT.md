# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Uma pessoa controlando as próprias finanças, quase sempre no celular, durante o mês, com uma mão. A esposa usa o app no aparelho dela; as duas contas são sessões anônimas separadas e não se sincronizam sem conectar o Google. O mesmo app é mostrado em portfólio, então precisa sustentar uma leitura de demonstração no desktop.

## Product Purpose

Controle financeiro pessoal por mês: registrar entradas e saídas, ver para onde o dinheiro foi, acompanhar objetivos com depósitos e dívidas a pagar ou a receber com pagamentos parciais. Funciona sem login; conectar o Google serve para manter o acesso, não para começar.

## Positioning

Abrir e usar em segundos, sem cadastro, com o mês como eixo de tudo e com objetivos e dívidas no mesmo lugar. A sessão anônima é a porta de entrada; a privacidade é explícita, não um item de rodapé.

## Operating Context

- Uso mensal e recorrente, em sessões curtas, no celular.
- Sessão anônima por navegador; Google opcional para preservar a conta.
- Lançamentos podem ser criados sem rede e sincronizam ao reconectar.
- Exclusões podem ser desfeitas; o app guarda a transação apagada e restaura exatamente.
- Ações em lote disponíveis na lista de transações.
- Instalável como PWA; desktop é usado para revisão e demonstração.

## Capabilities and Constraints

- Transações: criar, editar, duplicar, filtrar por tipo/categoria, buscar, selecionar em lote, apagar com desfazer.
- Resumo do mês: entradas, saídas, saldo e despesas por categoria.
- Objetivos: depósitos, progresso, histórico.
- Dívidas: a pagar e a receber, pagamentos parciais, histórico.
- Categorias editáveis, tema claro/escuro/automático, backup JSON e importação de planilha.
- Sessão anônima isolada por navegador: dois aparelhos não compartilham dados sem Google. Nenhuma sincronização entre dispositivos foi prometida.
- PWA instalável, service worker e fila offline para criação de transação.
- Interface só em PT-BR.
- Stack existente: React 18 + Vite no frontend, Spring Boot 3 no backend, Firestore em produção e store em memória para testes locais.

## Brand Commitments

- Nome: “Minhas Finanças”.
- A ideia do produto não muda: finanças pessoais por mês, sem atrito de cadastro.
- Marca: selo circular com picote e “R$” central, em tinta preta sobre papel. Substitui o monograma anterior e vale para logo, favicon e ícones do PWA, incluindo a variante maskable.
- Todo o resto da identidade visual — composição, demais componentes — segue o mundo do cupom descrito em DESIGN.md.

## Evidence on Hand

- Código real em `frontend/` e `src/main/java/` com todas as funções acima.
- Política de privacidade e LGPD no app (`/privacidade`).
- Sem depoimentos, métricas de uso, clientes ou provas comerciais: nada disso deve ser inventado.

## Product Principles

1. O mês é a unidade de leitura; toda tela deve responder “como está este mês”.
2. Começar vale mais que cadastrar: zero login, um toque para lançar.
3. Dinheiro exige sobriedade: precisão e calma acima de expressão.
4. Privacidade é visível, não escondida em configurações.
5. Nada de recurso escondido atrás de minimalismo: a função fica encontrável.

## Accessibility & Inclusion

Meta WCAG 2.2 AA: contraste, foco visível, alvos de toque de no mínimo 24 px, leitura por teclado e leitor de tela, respeito a `prefers-reduced-motion`.
