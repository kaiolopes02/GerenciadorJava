import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import type { User } from "./api";
import { api, bootstrapSession, resetCsrf } from "./api";
import { ConsentGate } from "./components/ConsentGate";
import { Layout } from "./components/Layout";
import { Modal } from "./components/Modal";
import { needsConsent } from "./consent";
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
const TermsPage = lazy(() =>
  import("./pages/TermsPage").then((m) => ({ default: m.TermsPage }))
);

type Phase = "loading" | "ready" | "error";

const RETRY_AFTER_MS = 120_000;
const SLOW_AFTER_S = 8;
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
  const location = useLocation();
  const [phase, setPhase] = useState<Phase>("loading");
  const [elapsed, setElapsed] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [declined, setDeclined] = useState(false);
  const [notice, setNotice] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeText, setMergeText] = useState("");
  const [mergeError, setMergeError] = useState("");
  const loadId = useRef(0);
  const startedAt = useRef(Date.now());

  const load = (fresh = false) => {
    const id = ++loadId.current;
    startedAt.current = Date.now();
    setPhase("loading");
    setElapsed(0);
    if (fresh) resetCsrf();
    bootstrapSession()
      .then((data) => {
        if (id !== loadId.current) return;
        setUser(data);
        setPhase("ready");
        setMergeOpen(Boolean(data.pendingMerge));
      })
      .catch(() => {
        if (id === loadId.current) setPhase("error");
      });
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
    const tick = () => setElapsed(Math.floor((Date.now() - startedAt.current) / 1_000));
    const timer = window.setInterval(tick, 1_000);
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
        <div className="boot-slot" aria-hidden="true" />
        <section className="card boot-ticket">
          <div className="tape-head">
            <div className="store">
              <h1>Minhas Finanças</h1>
              <span>cupom de abertura</span>
            </div>
            <div className="stamp" aria-hidden="true">
              abertura
              <br />
              <b>{elapsed}s</b>
            </div>
          </div>

          <div className="ledger boot-ledger">
            <div className="ledger-line">
              <span className="label">Sessão</span>
              <span className="rule" aria-hidden="true" />
              <span className="val" role="status">
                <span key={message} className="boot-message">
                  {message}
                </span>
              </span>
            </div>
          </div>

          <div className="boot-meter">
            <div
              className="boot-bar"
              role="progressbar"
              aria-label="Abrindo a sessão"
              aria-valuetext={`${elapsed} ${elapsed === 1 ? "segundo" : "segundos"}`}
            >
              <span />
            </div>
            <p className="boot-meter-note">aguardando resposta do servidor</p>
          </div>

          {elapsed >= SLOW_AFTER_S && (
            <p className="boot-hint">
              O servidor gratuito dorme quando fica parado. A primeira abertura pode levar até um minuto.
            </p>
          )}

          {elapsedMs >= RETRY_AFTER_MS && (
            <button type="button" className="btn ghost" onClick={() => load(true)}>
              Tentar novamente
            </button>
          )}
        </section>
        <p className="boot-foot">Sem cadastro. A sessão fica neste aparelho.</p>
      </div>
    );
  }

  if (phase === "error" || !user) {
    return (
      <div className="boot">
        <div className="boot-slot" aria-hidden="true" />
        <section className="card boot-ticket">
          <div className="tape-head">
            <div className="store">
              <h1>Minhas Finanças</h1>
              <span>cupom de abertura</span>
            </div>
            <div className="stamp boot-stamp-error" aria-hidden="true">
              falha
              <br />
              <b>sessão</b>
            </div>
          </div>
          <p className="boot-error-title" role="alert">Não foi possível abrir a sessão.</p>
          <p className="boot-error-copy">Verifique a conexão e tente de novo.</p>
          <button type="button" className="btn primary" onClick={() => load(true)}>Tentar novamente</button>
        </section>
        <p className="boot-foot">Sem cadastro. A sessão fica neste aparelho.</p>
      </div>
    );
  }

  const legalPath = location.pathname === "/termos" || location.pathname === "/privacidade";
  const legalPage = location.pathname === "/termos" ? <TermsPage /> : <PrivacyPage />;
  const legalFallback = (
    <div className="boot">
      <div className="boot-slot" aria-hidden="true" />
      <section className="card boot-ticket"><p>Carregando…</p></section>
    </div>
  );

  if (declined) {
    if (legalPath) {
      return <div className="legal-standalone"><Suspense fallback={legalFallback}>{legalPage}</Suspense></div>;
    }
    return (
      <div className="boot">
        <div className="boot-slot" aria-hidden="true" />
        <section className="card boot-ticket">
          <div className="tape-head">
            <div className="store">
              <h1>Uso não autorizado</h1>
              <span>termos e privacidade</span>
            </div>
          </div>
          <div className="stack">
            <p>Sem o aceite dos termos, os dados financeiros não podem ser tratados.</p>
            <Link className="btn ghost" to="/termos">Ler os Termos de Uso</Link>
            <Link className="btn ghost" to="/privacidade">Ler a Política de Privacidade</Link>
          </div>
        </section>
      </div>
    );
  }

  if (needsConsent(user)) {
    if (legalPath) {
      return <div className="legal-standalone"><Suspense fallback={legalFallback}>{legalPage}</Suspense></div>;
    }
    return (
      <ConsentGate
        user={user}
        onDeclined={() => setDeclined(true)}
        onAccepted={(updated) => {
          setUser(updated);
          setMergeOpen(Boolean(updated.pendingMerge));
        }}
      />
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
            <Route path="/termos" element={<TermsPage />} />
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
