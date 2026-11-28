import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import type { User } from "./api";
import { api, bootstrapSession, resetCsrf } from "./api";
import { Layout } from "./components/Layout";
import { Modal } from "./components/Modal";
import { MonthProvider } from "./month";
import { ThemeProvider } from "./theme";
import { HomePage } from "./pages/HomePage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { GoalsPage } from "./pages/GoalsPage";
import { DebtsPage } from "./pages/DebtsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { PrivacyPage } from "./pages/PrivacyPage";

type Phase = "loading" | "ready" | "error";

const messages: Record<string, string> = {
  conectado: "Conta Google conectada. Seus dados foram mantidos.",
  mesclado: "Contas mescladas com sucesso.",
  erro: "Login Google cancelado ou indisponível."
};

export function App() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [slow, setSlow] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeText, setMergeText] = useState("");
  const [mergeError, setMergeError] = useState("");

  const load = (fresh = false) => {
    setPhase("loading");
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
    const timer = window.setTimeout(() => setSlow(true), 2500);
    load();
    const params = new URLSearchParams(window.location.search);
    const google = params.get("google");
    if (google) {
      if (google === "mesclar") setMergeOpen(true);
      else setNotice(messages[google] ?? "");
      window.history.replaceState({}, "", window.location.pathname);
    }
    return () => window.clearTimeout(timer);
  }, []);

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

  if (phase === "loading") {
    return (
      <div className="boot">
        <div className="boot-card">
          <span className="boot-mark">
            <img src="/icons/favicon.svg" alt="" width={48} height={48} />
          </span>
          <h1>Minhas Finanças</h1>
          <div className="skeleton" style={{ width: "60%", height: "0.8rem" }} />
          <div className="skeleton" style={{ width: "40%", height: "0.8rem" }} />
          {slow && (
            <p className="muted small">
              Acordando o servidor… no plano gratuito a primeira carga pode levar até 50 segundos.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (phase === "error" || !user) {
    return (
      <div className="boot">
        <div className="boot-card">
          <h1>Não foi possível abrir a sessão</h1>
          <p className="muted">Verifique a conexão e tente de novo.</p>
          <button type="button" className="btn primary" onClick={() => load(true)}>Tentar novamente</button>
        </div>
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
              {mergeError && <p className="error">{mergeError}</p>}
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
