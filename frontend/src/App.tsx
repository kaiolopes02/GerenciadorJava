import { lazy, useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import type { User } from "./api";
import { api, bootstrapSession, resetCsrf } from "./api";
import { Layout } from "./components/Layout";
import { Modal } from "./components/Modal";
import { MonthProvider } from "./month";
import { ThemeProvider } from "./theme";
import { HomePage } from "./pages/HomePage";

const TransactionsPage = lazy(() =>
  import("./pages/TransactionsPage").then((m) => ({ default: m.TransactionsPage }))
);
const GoalsPage = lazy(() =>
  import("./pages/GoalsPage").then((m) => ({ default: m.GoalsPage }))
);
const DebtsPage = lazy(() =>
  import("./pages/DebtsPage").then((m) => ({ default: m.DebtsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);
const PrivacyPage = lazy(() =>
  import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage }))
);

type Phase = "loading" | "ready" | "error";

const RETRY_AFTER_MS = 120_000;
const ROTATE_MS = 20_000;

const LOADING_MESSAGES = [
  "Conectando…",
  "Iniciando o servidor…",
  "Carregando seus dados…",
  "Finalizando a conexão…"
];

const messages: Record<string, string> = {
  conectado: "Conta Google conectada. Seus dados foram mantidos.",
  mesclado: "Contas mescladas com sucesso.",
  erro: "Login Google cancelado ou indisponível."
};

export function App() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [elapsed, setElapsed] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeText, setMergeText] = useState("");
  const [mergeError, setMergeError] = useState("");

  const load = (fresh = false) => {
    setPhase("loading");
    setElapsed(0);
    if (fresh) resetCsrf();
    bootstrapSession()
      .then((data) => {
        setUser(data);
        setPhase("ready");
        setMergeOpen(Boolean(data.pendingMerge));
      })
      .catch(() => setPhase("error"));
  };

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    const google = params.get("google");
    if (google) {
      if (google === "mesclar") setMergeOpen(true);
      else setNotice(messages[google] ?? "");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (phase !== "loading") return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const merge = async () => {
    try {
      await api("/auth/link/merge", {
        method: "POST",
        body: JSON.stringify({ confirm: mergeText })
      });
      window.location.href = "/?google=mesclado";
    } catch (error) {
      setMergeError(error instanceof Error ? error.message : "Falha ao mesclar.");
    }
  };

  const elapsedMs = elapsed * 1_000;
  const message = LOADING_MESSAGES[Math.floor(elapsedMs / ROTATE_MS) % LOADING_MESSAGES.length];

  if (phase === "loading") {
    return (
      <div className="boot">
        <div className="boot-mark">
          <img src="/icons/favicon.svg" alt="" width={88} height={88} />
        </div>
        <h1>Minhas Finanças</h1>
        <p className="boot-status" role="status" aria-live="polite">
          <span key={message} className="boot-message">
            {message}
          </span>
        </p>
        <div className="boot-bar" role="progressbar" aria-label="Carregando">
          <span />
        </div>
        {elapsed >= 3 && (
          <span className="boot-elapsed" aria-hidden="true">
            {elapsed}s
          </span>
        )}
        {elapsedMs >= RETRY_AFTER_MS && (
          <button type="button" className="btn ghost" onClick={() => load(true)}>
            Tentar novamente
          </button>
        )}
      </div>
    );
  }

  if (phase === "error" || !user) {
    return (
      <div className="boot">
        <div className="boot-mark">
          <img src="/icons/favicon.svg" alt="" width={88} height={88} />
        </div>
        <h1>Não foi possível abrir a sessão</h1>
        <p className="muted">Verifique a conexão e tente de novo.</p>
        <button type="button" className="btn primary" onClick={() => load(true)}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <MonthProvider>
        {notice && (
          <div className="toast" role="status">
            {notice}
            <button type="button" className="icon-btn" onClick={() => setNotice("")} aria-label="Fechar">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        <Routes>
          <Route element={<Layout user={user} />}>
            <Route index element={<HomePage />} />
            <Route path="/transacoes" element={<TransactionsPage />} />
            <Route path="/objetivos" element={<GoalsPage />} />
            <Route path="/dividas" element={<DebtsPage />} />
            <Route path="/configuracoes" element={<SettingsPage user={user} />} />
            <Route path="/privacidade" element={<PrivacyPage />} />
            <Route path="*" element={<HomePage />} />
          </Route>
        </Routes>

        {mergeOpen && (
          <Modal title="Mesclar contas" onClose={() => setMergeOpen(false)}>
            <div className="stack">
              <p>
                Já existe uma conta Google com estes dados, e esta sessão anônima também tem dados.
                Digite <strong>MESCLAR</strong> para unir as duas contas. Nada é apagado.
              </p>
              <input type="text" value={mergeText} onChange={(event) => setMergeText(event.target.value)}
                aria-label="Confirmação de mesclagem" placeholder="MESCLAR" />
              {mergeError && <p className="error" role="alert">{mergeError}</p>}
              <div className="form-actions">
                <button type="button" className="btn ghost" onClick={() => setMergeOpen(false)}>Agora não</button>
                <button type="button" className="btn primary" disabled={mergeText !== "MESCLAR"} onClick={merge}>
                  Mesclar
                </button>
              </div>
            </div>
          </Modal>
        )}
      </MonthProvider>
    </ThemeProvider>
  );
}
