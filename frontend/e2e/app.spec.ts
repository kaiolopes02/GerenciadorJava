import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // window.confirm de exclusão: aceitar sempre nos testes.
  page.on("dialog", (dialog) => dialog.accept());
});

async function waitForApp(page: import("@playwright/test").Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
}

test("sessão anônima carrega as cinco áreas", async ({ page }) => {
  await waitForApp(page);
  const nav = page.getByRole("navigation", { name: "Seções" }).first();
  await expect(nav.getByRole("link", { name: /Início/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Transações/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Objetivos/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Dívidas/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Configurações/ })).toBeVisible();
});

test("cria transação e atualiza resumo, filtros e exclusão", async ({ page }) => {
  await waitForApp(page);

  await page.getByRole("link", { name: "Nova transação" }).click();
  await page.getByRole("button", { name: "Nova transação" }).click();
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await expect(modal).toBeVisible();
  await modal.getByLabel("Data").fill("2026-11-15");
  await modal.getByLabel("Descrição").fill("Mercado E2E");
  await modal.getByLabel("Valor (R$)").fill("123,45");
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("link", { name: /Início/ }).first().click();
  await expect(page.locator(".stat").filter({ hasText: "Saídas" })).toContainText(/123,45/);
  await expect(page.locator(".list").getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("link", { name: /Transações/ }).first().click();
  await expect(page.getByRole("heading", { name: "Transações", level: 1 })).toBeVisible();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("group", { name: "Tipo" }).getByRole("button", { name: "Entradas" }).click();
  await expect(page.getByText("Nenhuma transação com esses filtros neste mês.")).toBeVisible();

  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByText("Mercado E2E")).toBeVisible();

  await page.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByText("Nenhuma transação neste mês. Use “Nova transação” para começar.")).toBeVisible();
});

test("objetivo recebe depósito e mostra progresso", async ({ page }) => {
  await page.goto("/objetivos");
  await expect(page.getByRole("heading", { name: "Objetivos", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Novo objetivo" }).click();
  const modal = page.getByRole("dialog", { name: "Novo objetivo" });
  await modal.getByLabel("Nome").fill("Reserva E2E");
  await modal.getByLabel("Meta (R$)").fill("1.000,00");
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

test("dívida aceita pagamento parcial e quita", async ({ page }) => {
  await page.goto("/dividas");
  await expect(page.getByRole("heading", { name: "Dívidas", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Nova dívida" }).click();
  const modal = page.getByRole("dialog", { name: "Nova dívida a pagar" });
  await modal.getByLabel("Nome").fill("Cartão E2E");
  await modal.getByLabel("Valor total (R$)").fill("200,00");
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
  await page.goto("/configuracoes");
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
  await page.getByRole("link", { name: "Nova transação" }).click();
  await page.getByRole("button", { name: "Nova transação" }).click();
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await modal.getByLabel("Descrição").fill("Some depois");
  await modal.getByLabel("Valor (R$)").fill("10,00");
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();

  await page.goto("/configuracoes");
  await page.getByRole("button", { name: "Apagar todos os dados" }).click();
  const danger = page.getByRole("dialog", { name: "Apagar todos os dados" });
  const confirmar = danger.getByRole("button", { name: "Confirmar" });
  await expect(confirmar).toBeDisabled();
  await danger.getByLabel("Confirmação").fill("APAGAR");
  await confirmar.click();
  await expect(danger).toBeHidden();
  await expect(page.getByText("Todos os dados financeiros foram apagados.")).toBeVisible();

  await page.goto("/transacoes");
  await expect(page.getByText("Nenhuma transação neste mês. Use “Nova transação” para começar.")).toBeVisible();
});

test("política de privacidade e navegação móvel", async ({ page }) => {
  await page.goto("/privacidade");
  await expect(page.getByRole("heading", { name: "Privacidade e LGPD", level: 1 })).toBeVisible();
  await expect(page.getByText("southamerica-east1")).toBeVisible();
  await expect(page.getByRole("link", { name: "kaiolopes2003@gmail.com" })).toBeVisible();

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
  await page.getByRole("link", { name: "Nova transação" }).click();
  await page.getByRole("button", { name: "Nova transação" }).click();
  const modal = page.getByRole("dialog", { name: "Nova transação" });
  await modal.getByLabel("Descrição").fill("Planilha E2E");
  await modal.getByLabel("Valor (R$)").fill("77,70");
  await modal.getByRole("button", { name: "Salvar" }).click();
  await expect(modal).toBeHidden();

  await page.goto("/configuracoes");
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
  await expect(page.getByText(/Acordando o servidor/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();

  await page.getByRole("link", { name: "Nova transação" }).click();
  await page.getByRole("button", { name: "Nova transação" }).click();
  await expect(page.getByRole("dialog", { name: "Nova transação" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Nova transação" })).toBeHidden();
});
