// Aplica tema e cor de fundo antes do bundle para evitar flash branco e
// flash claro->escuro. Arquivo separado porque a CSP usa script-src 'self'.
(() => {
  try {
    const choice = localStorage.getItem("mf-theme") || "auto";
    const dark =
      choice === "dark" ||
      (choice === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.background = dark ? "#06110c" : "#f5f8f6";
  } catch {
    // localStorage bloqueado: segue com o tema padrão do CSS
  }
})();
