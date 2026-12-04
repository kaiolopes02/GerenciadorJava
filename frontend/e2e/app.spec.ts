import { expect, test } from "@playwright/test";

async function isMobile(page: import("@playwright/test").Page) {
  return page.evaluate(() => window.innerWidth < 1024);
}

async function openApp(page: import("@playwright/test").Page, path = "/") {
  await page.goto(path);
  const accept = page.getByRole("button", { name: "Aceitar e continuar" });
  const appeared = await accept
    .waitFor({ state: "visible", timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (appeared) {
    await page.getByRole("checkbox").check();
    await accept.click();
    await expect(accept).toBeHidden();
  }
}

async function waitForApp(page: import("@playwright/test").Page) {
  await openApp(page, "/");
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
}

/** Data local, não UTC: depois das 21h em Brasília o UTC já está no dia seguinte. */
function localDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

async function openNewTransaction(page: import("@playwright/test").Page) {
  // O botão flutuante é a única ação primária de transação; o rótulo é o mesmo nas duas barras.
  await page.getByRole("button", { name: "Nova transação" }).first().click();
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await expect(modal).toBeVisible();
  return modal;
}

async function createTransaction(
  page: import("@playwright/test").Page,
  transaction: {
    description: string;
    amount: string;
    type?: "income" | "expense";
    paymentMethod?: string;
  }
) {
  const modal = await openNewTransaction(page);
  await modal.getByLabel("Data").fill(localDate());
  await modal.getByLabel("Descrição").fill(transaction.description);
  await modal.getByLabel("Valor (R$)").fill(transaction.amount);
  if (transaction.type === "income") {
    await modal.getByLabel("Tipo").selectOption("income");
  }
  if (transaction.paymentMethod && transaction.paymentMethod !== "pix") {
    await modal.getByLabel("Forma de pagamento").selectOption(transaction.paymentMethod);
  }
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();
}

test("splash alterna textos a cada 20s e libera retry só após 2min", async ({ page }) => {
  await page.clock.install();
  await page.route("**/api/v1/auth/me", () => {});
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Conectando…");
  await page.clock.runFor(21000);
  await expect(page.getByRole("status")).toHaveText("Iniciando o servidor…");
  await page.clock.runFor(20000);
  await expect(page.getByRole("status")).toHaveText("Carregando seus dados…");
  await page.clock.runFor(20000);
  await expect(page.getByRole("status")).toHaveText("Finalizando a conexão…");
  await page.clock.runFor(20000);
  await expect(page.getByRole("status")).toHaveText("Conectando…");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeHidden();
  await page.clock.runFor(38000);
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeHidden();
  await page.clock.runFor(2000);
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toBeVisible();
});

test("splash aplica o tema escuro antes do bundle", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mf-theme", "dark"));
  await page.route("**/api/v1/auth/me", () => {});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("status")).toHaveText("Conectando…");
});

test("sessão anônima carrega as áreas principais", async ({ page }) => {
  await waitForApp(page);
  const nav = page.getByRole("navigation", { name: "Seções" }).first();
  await expect(nav.getByRole("link", { name: /Início/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Transações/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Objetivos/ })).toBeVisible();

  if (await isMobile(page)) {
    await page.getByRole("button", { name: "Mais opções" }).click();
    const more = page.getByRole("dialog", { name: "Mais" });
    await expect(more.getByRole("link", { name: /Dívidas/ })).toBeVisible();
    await expect(more.getByRole("link", { name: /Configurações/ })).toBeVisible();
  } else {
    await expect(nav.getByRole("link", { name: /Dívidas/ })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Configurações/ })).toBeVisible();
  }
});

test("mobile: barra inferior com + central e sheet Mais pelo teclado", async ({ page }) => {
  await openApp(page, "/");
  test.skip(!(await isMobile(page)), "layout desktop usa sidebar");

  const nav = page.getByRole("navigation", { name: "Seções" }).first();
  await expect(nav.locator(".nav-fab")).toBeVisible();
  await expect(nav.getByRole("link", { name: /Início/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Objetivos/ })).toBeVisible();

  const more = page.getByRole("button", { name: "Mais opções" });
  await more.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Mais" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("link", { name: /Dívidas/ })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(more).toBeFocused();
});

test("cria transação e atualiza resumo, filtros e exclusão", async ({ page }) => {
  await waitForApp(page);

  await expect(page.locator(".page > .card").first()).toHaveClass(/balance-card/);
  await expect(page.locator(".balance-card")).toContainText("Total do mês");

  await createTransaction(page, { description: "Mercado E2E", amount: "123,45" });
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("link", { name: /Início/ }).first().click();
  const exits = page.locator(".ledger-line").filter({ hasText: "Saídas" });
  await expect(exits).toContainText(/123,45/);
  await expect(page.locator(".list").getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("link", { name: /Transações/ }).first().click();
  await expect(page.getByRole("heading", { name: "Transações", level: 1 })).toBeVisible();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("group", { name: "Tipo" }).getByRole("button", { name: "Entradas" }).click();
  await expect(page.getByText("Nenhuma transação com esses filtros neste mês.")).toBeVisible();
  const categoryFilter = page.getByLabel("Categoria");
  await expect(categoryFilter.getByRole("option", { name: "Salário" })).toHaveCount(1);
  await expect(categoryFilter.getByRole("option", { name: "Moradia" })).toHaveCount(0);

  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("button", { name: "Apagar" }).click();
  const undoToast = page.getByRole("status").filter({ hasText: "Transação apagada." });
  await expect(undoToast).toBeVisible();
  await expect(page.getByText("Mercado E2E")).toHaveCount(0);

  await undoToast.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByText("Nenhuma transação neste mês. Use “Nova transação” para começar.")).toBeVisible();
});

test("modal abre na Home e parcelas só aparecem no crédito", async ({ page }) => {
  await waitForApp(page);
  const modal = await openNewTransaction(page);

  await expect(page).toHaveURL(/\/$/);
  await expect(modal.getByLabel("Data")).toBeFocused();
  await expect(modal.getByLabel("Parcelas")).toHaveCount(0);

  await modal.getByLabel("Forma de pagamento").selectOption("credit");
  await expect(modal.getByLabel("Parcelas")).toBeVisible();
  await modal.getByLabel("Parcelas").fill("3");

  await modal.getByLabel("Forma de pagamento").selectOption("pix");
  await expect(modal.getByLabel("Parcelas")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
});

test("categorias e pagamento seguem o tipo da transação", async ({ page }) => {
  await waitForApp(page);
  const modal = await openNewTransaction(page);
  const categories = modal.getByLabel("Categoria");

  await expect(categories.getByRole("option", { name: "Moradia" })).toHaveCount(1);
  await expect(categories.getByRole("option", { name: "Salário" })).toHaveCount(0);

  await modal.getByLabel("Tipo").selectOption("income");
  await expect(modal.getByLabel("Forma de pagamento")).toHaveCount(0);
  await expect(modal.getByLabel("Parcelas")).toHaveCount(0);
  await expect(categories.getByRole("option", { name: "Salário" })).toHaveCount(1);
  await expect(categories.getByRole("option", { name: "Moradia" })).toHaveCount(0);

  await modal.getByLabel("Tipo").selectOption("expense");
  await expect(modal.getByLabel("Forma de pagamento")).toBeVisible();
  await expect(categories.getByRole("option", { name: "Moradia" })).toHaveCount(1);
  await expect(categories.getByRole("option", { name: "Salário" })).toHaveCount(0);

  await page.keyboard.press("Escape");
});

test("atalho de nova transação só existe onde a transação é a tarefa", async ({ page }) => {
  await openApp(page, "/objetivos");
  await expect(page.getByRole("heading", { name: "Objetivos", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nova transação" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Novo objetivo" })).toBeVisible();

  await openApp(page, "/");
  const fab = (await isMobile(page)) ? page.locator(".nav-fab") : page.locator(".fab");
  await expect(fab).toBeVisible();
  await fab.click();
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  await openApp(page, "/configuracoes");
  await expect(page.getByRole("heading", { name: "Configurações", level: 1 })).toBeVisible();
  await expect(page.locator(".fab")).toHaveCount(0);
  await expect(page.locator(".nav-fab")).toHaveCount(0);
});

test("donut compromete o percentual da receita", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, {
    description: "Salário E2E",
    amount: "5.000,00",
    type: "income"
  });
  await createTransaction(page, { description: "Mercado E2E", amount: "1.500,00" });

  await expect(
    page.getByRole("img", { name: /Gastos: 30% das entradas/ })
  ).toBeVisible();
  await expect(page.getByText(/renda gasta/i)).toBeVisible();
  await expect(page.getByText("30% da renda")).toBeVisible();
  await expect(page.getByText("Disponível")).toBeVisible();
});

test("donut indica estouro quando gastos passam da receita", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, {
    description: "Salário E2E",
    amount: "1.000,00",
    type: "income"
  });
  await createTransaction(page, { description: "Mercado E2E", amount: "1.500,00" });

  await expect(
    page.getByRole("img", { name: /Gastos: 150% das entradas/ })
  ).toBeVisible();
  await expect(page.getByText("acima do orçamento")).toBeVisible();
});

test("donut sem receita mostra zero sem NaN", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, { description: "Mercado E2E", amount: "100,00" });

  await expect(
    page.getByRole("img", { name: "Sem entradas cadastradas." })
  ).toBeVisible();
  await expect(page.getByText("sem entradas")).toBeVisible();
  await expect(page.locator(".donut-value")).toHaveText("0%");
  await expect(page.getByText(/NaN/)).toHaveCount(0);
});

test("objetivo recebe depósito e mostra progresso", async ({ page }) => {
  await openApp(page, "/objetivos");
  await expect(page.getByRole("heading", { name: "Objetivos", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Novo objetivo" }).click();
  const modal = page.getByRole("dialog", { name: "Novo objetivo" });
  await modal.getByLabel("Nome").fill("Reserva E2E");
  const target = modal.getByLabel("Meta (R$)");
  await target.click();
  await target.pressSequentially("1.000,00");
  await expect(target).toHaveValue("1.000,00");
  await expect(target).toBeFocused();
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();

  const card = page.locator("article.goal").filter({ hasText: "Reserva E2E" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Depositar" }).click();

  const deposit = page.getByRole("dialog", { name: /Depositar em Reserva E2E/ });
  await deposit.getByLabel("Valor (R$)").fill("250,00");
  await deposit.getByRole("button", { name: "Depositar" }).click();
  await expect(deposit).toBeHidden();

  await expect(card.locator(".pill")).toHaveText("25%");
  await card.getByRole("button", { name: /Histórico/ }).click();
  const history = page.getByRole("dialog", { name: /Depósitos/ });
  await expect(history.getByText(/250,00/)).toBeVisible();
});

test("edita valor de objetivo e dívida", async ({ page }) => {
  await openApp(page, "/objetivos");
  await page.getByRole("button", { name: "Novo objetivo" }).click();
  const goalModal = page.getByRole("dialog", { name: "Novo objetivo" });
  await goalModal.getByLabel("Nome").fill("Reserva Edit");
  await goalModal.getByLabel("Meta (R$)").fill("1.000,00");
  await goalModal.getByRole("button", { name: "Salvar" }).click();
  await expect(goalModal).toBeHidden();

  const goalCard = page.locator("article.goal").filter({ hasText: "Reserva Edit" });
  await goalCard.getByRole("button", { name: "Editar" }).click();
  const goalEdit = page.getByRole("dialog", { name: "Editar objetivo" });
  await expect(goalEdit.getByLabel("Meta (R$)")).toHaveValue("1000,00");
  await goalEdit.getByLabel("Meta (R$)").fill("1.500,00");
  await goalEdit.getByRole("button", { name: "Salvar" }).click();
  await expect(goalEdit).toBeHidden();
  await expect(goalCard).toContainText(/R\$\s*1\.500,00/);

  await openApp(page, "/dividas");
  await page.getByRole("button", { name: "Nova dívida" }).click();
  const debtModal = page.getByRole("dialog", { name: "Nova dívida a pagar" });
  await debtModal.getByLabel("Nome").fill("Cartão Edit");
  await debtModal.getByLabel("Valor total (R$)").fill("200,00");
  await debtModal.getByRole("button", { name: "Salvar" }).click();
  await expect(debtModal).toBeHidden();

  const debtCard = page.locator("article.debt").filter({ hasText: "Cartão Edit" });
  await debtCard.getByRole("button", { name: "Editar" }).click();
  const debtEdit = page.getByRole("dialog", { name: "Editar dívida" });
  await expect(debtEdit.getByLabel("Valor total (R$)")).toHaveValue("200,00");
  await debtEdit.getByLabel("Valor total (R$)").fill("250,00");
  await debtEdit.getByRole("button", { name: "Salvar" }).click();
  await expect(debtEdit).toBeHidden();
  await expect(debtCard).toContainText(/R\$\s*250,00/);
});

test("edita total depositado e pago", async ({ page }) => {
  await openApp(page, "/objetivos");
  await page.getByRole("button", { name: "Novo objetivo" }).click();
  const goalModal = page.getByRole("dialog", { name: "Novo objetivo" });
  await goalModal.getByLabel("Nome").fill("Reserva Total");
  await goalModal.getByLabel("Meta (R$)").fill("1.000,00");
  await goalModal.getByRole("button", { name: "Salvar" }).click();
  await expect(goalModal).toBeHidden();

  const goalCard = page.locator("article.goal").filter({ hasText: "Reserva Total" });
  await goalCard.getByRole("button", { name: "Depositar" }).click();
  const deposit = page.getByRole("dialog", { name: /Depositar em Reserva Total/ });
  await deposit.getByLabel("Valor (R$)").fill("250,00");
  await deposit.getByRole("button", { name: "Depositar" }).click();
  await expect(deposit).toBeHidden();

  await goalCard.getByRole("button", { name: "Editar" }).click();
  const goalTotal = page.getByRole("dialog", { name: "Editar objetivo" });
  await expect(goalTotal.getByLabel("Depositado (R$)")).toHaveValue("250,00");
  await goalTotal.getByLabel("Depositado (R$)").fill("400,00");
  await goalTotal.getByRole("button", { name: "Salvar" }).click();
  await expect(goalTotal).toBeHidden();
  await expect(goalCard.locator(".pill")).toHaveText("40%");
  await expect(goalCard).toContainText(/R\$\s*400,00/);

  await openApp(page, "/dividas");
  await page.getByRole("button", { name: "Nova dívida" }).click();
  const debtModal = page.getByRole("dialog", { name: "Nova dívida a pagar" });
  await debtModal.getByLabel("Nome").fill("Cartão Total");
  await debtModal.getByLabel("Valor total (R$)").fill("200,00");
  await debtModal.getByRole("button", { name: "Salvar" }).click();
  await expect(debtModal).toBeHidden();

  const debtCard = page.locator("article.debt").filter({ hasText: "Cartão Total" });
  await debtCard.getByRole("button", { name: "Registrar pagamento" }).click();
  const payment = page.getByRole("dialog", { name: /Pagamento/ });
  await payment.getByLabel("Valor (R$)").fill("50,00");
  await payment.getByRole("button", { name: "Registrar" }).click();
  await expect(payment).toBeHidden();

  await debtCard.getByRole("button", { name: "Editar" }).click();
  const debtPaid = page.getByRole("dialog", { name: "Editar dívida" });
  await expect(debtPaid.getByLabel("Pago (R$)")).toHaveValue("50,00");
  await debtPaid.getByLabel("Pago (R$)").fill("150,00");
  await debtPaid.getByRole("button", { name: "Salvar" }).click();
  await expect(debtPaid).toBeHidden();
  await expect(debtCard.locator(".pill")).toHaveText("75%");
  await expect(debtCard).toContainText(/Pago R\$\s*150,00/);
  await expect(debtCard).toContainText(/restante R\$\s*50,00/);
});

test("dívida aceita pagamento parcial e quita", async ({ page }) => {
  await openApp(page, "/dividas");
  await expect(page.getByRole("heading", { name: "Dívidas", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Nova dívida" }).click();
  const modal = page.getByRole("dialog", { name: "Nova dívida a pagar" });
  await modal.getByLabel("Nome").fill("Cartão E2E");
  const total = modal.getByLabel("Valor total (R$)");
  await total.click();
  await total.pressSequentially("200,00");
  await expect(total).toHaveValue("200,00");
  await expect(total).toBeFocused();
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();

  const card = page.locator("article.debt").filter({ hasText: "Cartão E2E" });
  await card.getByRole("button", { name: "Registrar pagamento" }).click();
  const pay = page.getByRole("dialog", { name: /Pagamento/ });
  await pay.getByLabel("Valor (R$)").fill("200,00");
  await pay.getByRole("button", { name: "Registrar" }).click();
  await expect(pay).toBeHidden();

  await expect(card.getByText("quitada")).toBeVisible();
  await expect(card).toContainText(/R\$\s*200,00/);

  await page.getByRole("tab", { name: "A receber" }).click();
  await expect(page.getByText("Nenhum valor a receber.")).toBeVisible();
});

test("tema escuro persiste e backup JSON baixa", async ({ page }) => {
  await openApp(page, "/configuracoes");
  await expect(page.getByRole("heading", { name: "Configurações", level: 1 })).toBeVisible();

  await page.getByRole("radio", { name: "Escuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar JSON" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^minhas-financas-\d{4}-\d{2}-\d{2}\.json$/);

  await page.getByRole("button", { name: "Exportar Excel" }).click();
  await expect(page.getByRole("heading", { name: "Zona de perigo" })).toBeVisible();
});

test("apagar dados exige confirmação e limpa tudo", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, { description: "Some depois", amount: "10,00" });

  await openApp(page, "/configuracoes");
  await page.getByRole("button", { name: "Apagar todos os dados" }).click();
  const danger = page.getByRole("dialog", { name: "Apagar todos os dados" });
  const confirmar = danger.getByRole("button", { name: "Confirmar" });
  await expect(confirmar).toBeDisabled();
  await danger.getByLabel("Confirmação").fill("APAGAR");
  await confirmar.click();
  await expect(danger).toBeHidden();
  await expect(page.getByText("Todos os dados financeiros foram apagados.")).toBeVisible();

  await openApp(page, "/transacoes");
  await expect(page.getByText("Nenhuma transação neste mês. Use “Nova transação” para começar.")).toBeVisible();
});

test("primeiro uso exige aceite dos termos e da política", async ({ page }) => {
  await page.goto("/");
  const gate = page.getByRole("dialog", { name: "Antes de começar" });
  await expect(gate).toBeVisible();
  const accept = gate.getByRole("button", { name: "Aceitar e continuar" });
  await expect(accept).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeHidden();

  await gate.getByRole("link", { name: "Termos de Uso" }).click();
  await expect(page.getByRole("heading", { name: "Termos de Uso", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(gate).toBeVisible();

  await gate.getByRole("checkbox").check();
  await accept.click();
  await expect(gate).toBeHidden();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
});

test("recusar no primeiro uso apaga a sessão e não libera o app", async ({ page }) => {
  await page.goto("/");
  const gate = page.getByRole("dialog", { name: "Antes de começar" });
  await expect(gate).toBeVisible();
  await gate.getByRole("button", { name: "Recusar e apagar esta sessão" }).click();
  await expect(page.getByRole("heading", { name: "Uso não autorizado", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeHidden();
});

test("política de privacidade e navegação móvel", async ({ page }) => {
  await waitForApp(page);
  await openApp(page, "/privacidade");
  await expect(page.getByRole("heading", { name: "Privacidade e LGPD", level: 1 })).toBeVisible();
  await expect(page.getByText("southamerica-east1")).toBeVisible();
  await expect(page.getByRole("link", { name: "kaiolopes2003@gmail.com" }).first()).toBeVisible();

  await page.getByRole("link", { name: "Voltar" }).click();
  await expect(page.getByRole("heading", { name: "Configurações", level: 1 })).toBeVisible();

  const mobile = await page.evaluate(() => window.innerWidth < 980);
  const bottom = page.locator("nav.bottom-nav");
  if (mobile) {
    await expect(bottom).toBeVisible();
  } else {
    await expect(bottom).toBeHidden();
  }
});

test("converte planilha Excel pela interface", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, { description: "Planilha E2E", amount: "77,70" });

  await openApp(page, "/configuracoes");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar Excel" }).click();
  const file = await download;
  const path = await file.path();
  expect(path).toBeTruthy();

  await page.locator("label.file-btn", { hasText: "Converter Excel" }).locator("input").setInputFiles(path!);
  const preview = page.getByRole("dialog", { name: "Prévia da planilha" });
  await expect(preview).toBeVisible();
  await expect(preview.getByText("Planilha E2E")).toBeVisible();
  await preview.getByRole("button", { name: /^Importar \d+$/ }).click();
  await expect(preview).toBeHidden();
  await expect(page.getByText(/duplicadas ignoradas/)).toBeVisible();
});

test("PWA: manifesto válido e service worker registrado", async ({ page, request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  const json = (await manifest.json()) as { name: string; display: string; icons: unknown[] };
  expect(json.name).toBe("Minhas Finanças");
  expect(json.display).toBe("standalone");
  expect(json.icons.length).toBeGreaterThanOrEqual(2);

  await waitForApp(page);
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
    .toBeGreaterThan(0);
});

test("cold start avisa e modal fecha com Esc", async ({ page }) => {
  await page.route("**/api/v1/auth/me", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3200));
    await route.continue();
  });
  await page.goto("/");
  await expect(page.getByText(/Conectando…|Carregando seus dados…/)).toBeVisible();
  const gate = page.getByRole("dialog", { name: "Antes de começar" });
  await expect(gate).toBeVisible();
  await gate.getByRole("checkbox").check();
  await gate.getByRole("button", { name: "Aceitar e continuar" }).click();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();

  await openNewTransaction(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Nova transação" })).toBeHidden();
});

test("valor com ponto de milhar é lido como mil reais", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, { description: "Milhar E2E", amount: "1.234" });
  await page.getByRole("link", { name: /Transações/ }).first().click();
  const row = page.locator(".row").filter({ hasText: "Milhar E2E" });
  await expect(row.locator(".amount")).toHaveText(/1\.234,00/);
});

test("busca, duplicar e atalhos de teclado", async ({ page }) => {  await waitForApp(page);
  await createTransaction(page, { description: "Padaria do Zé", amount: "12,50" });
  await page.getByRole("link", { name: /Transações/ }).first().click();

  const search = page.getByLabel("Buscar transações");
  await expect(search).toBeVisible();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("padaria");
  await expect(page.getByText("Padaria do Zé")).toBeVisible();
  await search.fill("zzz");
  await expect(page.getByText("Nenhuma transação encontrada para a busca.")).toBeVisible();
  await search.fill("");

  await page.locator(".row").filter({ hasText: "Padaria do Zé" }).first().locator(".row-button").click();
  const editModal = page.getByRole("dialog", { name: "Editar transação" });
  await editModal.getByRole("button", { name: "Duplicar" }).click();
  const duplicate = page.getByRole("dialog", { name: "Duplicar transação" });
  await expect(duplicate.getByLabel("Descrição")).toHaveValue("Padaria do Zé");
  await duplicate.getByRole("button", { name: "Salvar" }).click();
  await expect(duplicate).toBeHidden();
  await expect(page.locator(".row").filter({ hasText: "Padaria do Zé" })).toHaveCount(2);

  await search.blur();
  await page.keyboard.press("n");
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
});

test("desfazer devolve a parcela exata", async ({ page }) => {
  await waitForApp(page);
  const modal = await openNewTransaction(page);
  await modal.getByLabel("Data").fill(localDate());
  await modal.getByLabel("Descrição").fill("Notebook E2E");
  await modal.getByLabel("Valor (R$)").fill("300,00");
  await modal.getByLabel("Forma de pagamento").selectOption("credit");
  await modal.getByLabel("Parcelas").fill("3");
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();

  await page.getByRole("link", { name: /Transações/ }).first().click();
  const row = page.locator(".row").filter({ hasText: "Notebook E2E (1/3)" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByText("Notebook E2E (1/3)")).toHaveCount(0);

  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Notebook E2E (1/3)")).toBeVisible();
});

test("apaga em lote e desfaz tudo", async ({ page }) => {
  await waitForApp(page);
  await createTransaction(page, { description: "Lote A", amount: "11,00" });
  await createTransaction(page, { description: "Lote B", amount: "22,00" });

  await page.getByRole("link", { name: /Transações/ }).first().click();
  await page.getByRole("button", { name: "Selecionar" }).click();
  await page.getByRole("button", { name: "Selecionar todas" }).click();
  await expect(page.getByText("2 selecionadas")).toBeVisible();

  await page.getByRole("button", { name: "Apagar selecionadas" }).click();
  await expect(page.getByText("2 transações apagadas.")).toBeVisible();
  await expect(page.getByText("Lote A")).toHaveCount(0);

  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Lote A")).toBeVisible();
  await expect(page.getByText("Lote B")).toBeVisible();
});

test("salva offline e sincroniza ao reconectar", async ({ page }) => {
  await waitForApp(page);
  const context = page.context();
  await context.setOffline(true);

  await createTransaction(page, { description: "Offline E2E", amount: "10,00" });
  await expect(page.locator(".topbar-right .pill").filter({ hasText: "1 offline" })).toBeVisible();

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));

  await page.getByRole("link", { name: /Transações/ }).first().click();
  await expect(page.getByText("Offline E2E")).toBeVisible();
});
