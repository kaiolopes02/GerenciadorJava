---
name: Minhas Finanças
description: Cupom fiscal mensal para finanças pessoais, sem login.
colors:
  desk: "#e7e3da"
  paper: "#fbfaf7"
  paper-sunk: "#f3f0e8"
  ink: "#141414"
  ink-soft: "#3a362f"
  ink-muted: "#5c574d"
  hairline: "#cfc9bc"
  hairline-strong: "#a9a294"
  receipt-red: "#b3261e"
  credit-green: "#1b5e43"
  amber-signal: "#8a5a00"
  night-desk: "#0e0d0b"
  night-paper: "#171612"
  night-ink: "#f4f1e8"
typography:
  display:
    fontFamily: "Azeret Mono, ui-monospace, monospace"
    fontSize: "4rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Azeret Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.14em"
rounded:
  sm: "2px"
  md: "3px"
  full: "50%"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "20px"
  s6: "24px"
  s7: "32px"
  s8: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "44px"
    typography: "{typography.label}"
  button-ghost:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.receipt-red}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "44px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "46px"
  card-receipt:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "16px"
  nav-item:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.sm}"
    height: "42px"
    padding: "0 8px"
  nav-item-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    height: "42px"
    padding: "0 8px"
---

# Design System: Minhas Finanças

## Overview

**Creative North Star: "O cupom do mês"**

O app é um cupom fiscal impresso que ganha vida: papel térmico sobre a mesa, tinta preta, fio pontilhado e um carimbo de cada lado. O mês é a fita; cada lançamento é um item; cada categoria é um subtotal; o saldo é o TOTAL no fim.

A personalidade é de recibo, não de dashboard: densa, tabular, calma. Nada de cartão arredondado flutuando, nada de gráfico decorativo, nada de cor de marca espalhada. O que separa uma linha da outra é papel e tinta, não sombra.

Dark mode é o mesmo cupom sob luz baixa: mesa e papel escurecem, a tinta clareia, o vermelho de estorno permanece.

**Key Characteristics:**
- Papel térmico, tinta e fio pontilhado como única materialidade.
- Números sempre em mono tabular; rótulos em versalete espaçado.
- Cabeçalho de cupom, fita de código de barras e picote como assinatura.
- Cada categoria tem tom e hachura próprios na barra; cor nunca diferencia categoria.
- Vermelho só para negativo, estorno e perigo; verde só para entrada.

## Colors

Paleta de duas tintas: papel quente e tinta preta, com um vermelho de estorno e um verde de crédito usados apenas onde carregam significado.

### Primary
- **Tinta de recibo** (`ink`): texto, bordas fortes, botão primário e a barra do medidor. É a cor que faz o papel parecer impresso.
- **Papel térmico** (`paper`): superfície de todo cartão e do topo fixo. O papel é o fundo, não um cartão entre outros.

### Secondary
- **Vermelho de estorno** (`receipt-red`): saldo negativo, total acima do orçamento e ações destrutivas. Nunca decora.
- **Verde de crédito** (`credit-green`): entradas e progresso quitado. Só aparece em valor positivo e em barra concluída.

### Neutral
- **Mesa** (`desk`): fundo da aplicação, um tom abaixo do papel.
- **Papel afundado** (`paper-sunk`): trilhas de progresso e estados inativos.
- **Fio** (`hairline`, `hairline-strong`): separadores pontilhados e bordas de campo.
- **Tinta suave** (`ink-soft`): texto secundário sobre papel, sempre acima de 4,5:1.
- **Sinal âmbar** (`amber-signal`): avisos de sessão anônima e pendências offline.

### Named Rules
**The Two-Ink Rule.** A tela inteira é papel e tinta. Cor só entra quando muda o significado de um número.
**The No-Fill Rule.** Nenhum cartão recebe preenchimento colorido; estado se marca com fio, carimbo ou inversão de tinta.

## Typography

**Display Font:** Azeret Mono (com ui-monospace, monospace)
**Body Font:** Public Sans (com system-ui, sans-serif)
**Label/Mono Font:** Azeret Mono

**Character:** a mono carrega o cupom — números, rótulos, totais, o carimbo; a sans carrega a voz humana — títulos de página, descrições, ajuda. A mistura lê como impresso, não como terminal.

### Hierarchy
- **Display** (600, 2,75rem móvel / 4rem desktop, 1): saldo do mês, o único número que domina a tela.
- **Headline** (700, 1,75rem, 1,15): título de página, uma vez por tela.
- **Title** (700, 1,0625rem, 1,2): nome de objetivo, dívida e transação.
- **Body** (400, 0,9375rem, 1,5): texto corrente, limite de 68ch.
- **Label** (600, 0,6875rem, 0,14em, versalete): rótulos de seção, botões, metadados e números secundários.

### Named Rules
**The Tabular Rule.** Todo valor monetário usa `Azeret Mono` e `font-variant-numeric: tabular-nums`; colunas de dinheiro alinham pelo dígito.
**The Stamp Rule.** Rótulo de seção é versalete espaçado; nome de entidade nunca é versalete.

## Layout

Uma coluna de cupom no celular, com margem de 16 px e respiro de 20 px entre blocos. A fita principal fica no topo, com o TOTAL; abaixo vêm os dois comprovantes de entrada e saída, o medidor de comprometimento e as duas listas.

No desktop (≥1024 px), uma barra lateral de 236 px vira o talão de navegação, com itens separados por fio pontilhado; o conteúdo mantém largura máxima de 1120 px e uma calha de 92 px à direita para o botão flutuante. Acima de 1280 px o padding lateral cresce para 40 px.

A grade de conteúdo é sempre de duas colunas iguais a partir de 640 px quando há dois blocos; o cupom principal ocupa a linha inteira. Espaçamento segue a escala de 4 px; mais espaço acima de um título do que abaixo.

## Elevation & Depth

Profundidade é papel sobre mesa: uma sombra curta e difusa sob cada cartão, sem deslocamento duro, mais o picote na borda superior que sugere a fita arrancada do rolo. Não há camadas empilhadas nem vidro.

### Shadow Vocabulary
- **Papel apoiado** (`0 1px 0 var(--hairline), 0 18px 34px -26px rgba(20,20,20,0.45)`): todo cartão em repouso.
- **Ação flutuante** (`0 14px 26px -16px rgba(0,0,0,0.6)`): botão redondo de nova transação no desktop.
- **Prateleira** (`0 24px 60px -20px #000`): aviso temporário e folha modal.

### Named Rules
**The Paper-Lift Rule.** Sombra só indica que o papel está apoiado; nenhum elemento ganha sombra dura ou deslocada.

## Shapes

Cantos quase retos: 2 px em controles e 3 px em cartões; nunca acima de 3 px, exceto o botão redondo de ação e o avatar. Bordas são fios de 1 px; separadores são pontilhados de 1 px. O picote (meia-lua de 8 px) marca apenas a borda superior dos cartões. O código de barras é a única forma gráfica decorativa permitida, e ele também é informação: identifica o mês.

## Components

### Buttons
- **Shape:** retângulo de canto 2 px, altura 44 px.
- **Primary:** tinta cheia com papel no texto, versalete mono; no máximo um por viewport visível, sempre a ação principal.
- **Hover / Focus:** fundo `ink-soft` no hover; anel de foco de 2 px com offset 3 px na tinta.
- **Ghost:** borda tracejada, sem preenchimento; ações secundárias e edição.
- **Danger:** vermelho cheio para confirmação destrutiva, contorno vermelho para a ação de abrir a zona de perigo.

### Chips
- **Style:** contorno de fio em papel, texto sans, 36 px de altura, botão de remover de 36 px.
- **State:** hover tinge o fundo com papel afundado; remover usa vermelho apenas no hover.

### Cards / Containers
- **Corner Style:** 3 px, com picote de 6 px na borda superior.
- **Background:** papel; nenhum gradiente, nenhuma cor de seção.
- **Shadow Strategy:** papel apoiado, conforme Elevation.
- **Border:** nenhuma borda completa; o corte é dado pela sombra e pelo picote.
- **Internal Padding:** 16 px no celular, 20 px a partir de 768 px.

### Inputs / Fields
- **Style:** fundo papel, fio de 1 px, raio 2 px, altura 46 px, texto mono tabular.
- **Focus:** anel de 2 px na tinta, sem brilho colorido.
- **Error / Disabled:** erro em vermelho com `role="alert"`; desabilitado a 55% de opacidade.

### Navigation
- **Style:** barra inferior fixa com cinco destinos no celular; barra lateral de talão no desktop.
- **States:** item ativo inverte para tinta cheia (desktop) ou ganha fio superior (celular); hover usa papel afundado.
- **Typography:** versalete mono de 10–11 px.

### Signature Component — Cupom do mês
Cabeçalho com nome do app e "cupom nº", carimbo de mês e contagem de lançamentos, TOTAL em mono grande, duas linhas de entradas e saídas com fio pontilhado, barra de comprometimento e subtotais por categoria. Cada categoria ocupa um trecho da barra com tom de tinta e hachura próprios (sólido, diagonal, pontilhado, vertical, cruzado, horizontal), do maior gasto para o menor; acima de seis categorias, as menores viram "Outras". Cada linha traz valor gasto e "% da renda". O restante da renda fica em papel. A fita de código de barras fecha o cupom.

### Marca
Selo circular com doze entalhes de picote, disco em tinta, "R$" em papel, desenhado em traço de 3,1/64 e sem tipografia embutida. Variante maskable inverte: fundo em tinta, selo em papel, arte dentro de 80% do quadrado. Variante de 16/32 px simplifica para "$" com haste.

## Do's and Don'ts

### Do:
- **Do** manter todo valor em mono tabular, alinhado à direita.
- **Do** usar picote só na borda superior e fio pontilhado como separador padrão.
- **Do** deixar o TOTAL do mês como o maior número da tela.
- **Do** diferenciar categoria por tom de tinta e hachura, com amostra do padrão na linha.
- **Do** mostrar "% da renda" em cada categoria e no Disponível.
- **Do** marcar negativo, estorno e perigo em vermelho; positivo e quitado em verde.
- **Do** manter foco visível de 2 px e alvos de toque de no mínimo 44 px.

### Don't:
- **Don't** usar gradiente, vidro, sombra dura ou canto arredondado grande.
- **Don't** preencher cartão com cor de marca.
- **Don't** usar cor de categoria no gráfico ou na legenda; cor só carrega significado financeiro.
- **Don't** voltar com gráfico de rosca, KPI colorido ou cartão de ícone como estrutura.
- **Don't** usar versalete em nome de objetivo, dívida ou transação.
- **Don't** esconder ação atrás de minimalismo: toda função continua encontrável.
