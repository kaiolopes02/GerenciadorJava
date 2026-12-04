import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Ellipsis,
  FileText,
  Home,
  Lock,
  Plus,
  Settings,
  Target,
  Wallet
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { User } from "../api";
import { monthLabel, shiftMonth } from "../format";
import { useMonth } from "../month";
import { Modal } from "./Modal";
import { CardSkeleton } from "./Skeleton";
import { TransactionModal } from "./TransactionModal";
import { drain, outbox } from "../offline";

const primary: Array<{ to: string; label: string; icon: LucideIcon }> = [
  { to: "/", label: "Início", icon: Home },
  { to: "/transacoes", label: "Transações", icon: ArrowLeftRight },
  { to: "/objetivos", label: "Objetivos", icon: Target }
];

const secondary: Array<{ to: string; label: string; icon: LucideIcon }> = [
  { to: "/dividas", label: "Dívidas", icon: Wallet },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
  { to: "/privacidade", label: "Privacidade", icon: Lock },
  { to: "/termos", label: "Termos", icon: FileText }
];

const sidebarLinks = [
  primary[0],
  primary[1],
  primary[2],
  secondary[0],
  secondary[1]
];

const titles: Record<string, string> = {
  "/": "Início",
  "/transacoes": "Transações",
  "/objetivos": "Objetivos",
  "/dividas": "Dívidas",
  "/configuracoes": "Configurações",
  "/privacidade": "Privacidade",
  "/termos": "Termos"
};

export function Layout({ user }: { user: User }) {
  const { month, setMonth } = useMonth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pending = useSyncExternalStore(outbox.subscribe, outbox.count);
  const [synced, setSynced] = useState(0);
  const showMonth = location.pathname === "/" || location.pathname === "/transacoes";
  const showFab = showMonth;

  useEffect(() => {
    document.title = `${titles[location.pathname] ?? "Início"} · Minhas Finanças`;
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "n" || event.metaKey || event.ctrlKey || event.altKey) return;
      const el = event.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setCreating(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!navigator.onLine || outbox.count() === 0) return;
      const sent = await drain();
      if (cancelled || sent === 0) return;
      setSynced(sent);
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
    };
    run();
    window.addEventListener("online", run);
    return () => {
      cancelled = true;
      window.removeEventListener("online", run);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!synced) return;
    const timer = window.setTimeout(() => setSynced(0), 6000);
    return () => window.clearTimeout(timer);
  }, [synced]);

  const account = user.kind === "google" ? (
    <div className="user-chip">
      <span className="dot ok" />
      <span className="user-mail">{user.email}</span>
    </div>
  ) : (
    <a className="btn ghost small" href="/api/v1/auth/google?mode=link">
      Conectar Google
    </a>
  );

  return (
    <div className="app">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>

      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo" src="/icons/favicon.svg" alt="" width={34} height={34} />
          <span className="brand-text">Minhas Finanças</span>
        </div>
        <nav className="nav" aria-label="Seções">
          {sidebarLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              <link.icon aria-hidden="true" />
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">{account}</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            {!showMonth && (
              <span className="topbar-brand">
                <img src="/icons/favicon.svg" alt="" width={24} height={24} />
                Minhas Finanças
              </span>
            )}
            {showMonth && (
              <div className="month-control">
                <button type="button" className="icon-btn" aria-label="Mês anterior"
                  onClick={() => setMonth(shiftMonth(month, -1))}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <strong className="month-label" aria-live="polite">{monthLabel(month)}</strong>
                <button type="button" className="icon-btn" aria-label="Próximo mês"
                  onClick={() => setMonth(shiftMonth(month, 1))}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
            )}
          </div>
          <div className="topbar-right">
            {pending > 0 && (
              <span className="pill warn" title="Salvos neste aparelho; enviam quando a conexão voltar">
                {pending} offline
              </span>
            )}
            {user.kind === "google" && (
              <span
                className="pill ok session-chip"
                title={user.email ? `Conectado como ${user.email}` : "Conta Google conectada"}
              >
                <span className="dot ok" aria-hidden="true" />
                <span className="session-text">
                  <span className="session-state">conectado</span>
                  {user.email && <span className="session-mail">{user.email}</span>}
                </span>
              </span>
            )}
            {user.kind === "anonymous" && (
              <span className="pill warn" title="Salve com Google para não perder os dados">
                sessão anônima
              </span>
            )}
          </div>        </header>

        <main className="content" id="conteudo">
          <Suspense fallback={<div className="page"><CardSkeleton /></div>}>
            <Outlet />
          </Suspense>
        </main>

        <nav className={showFab ? "bottom-nav" : "bottom-nav no-fab"} aria-label="Seções">
          {primary.slice(0, 2).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => (isActive ? "bottom-link active" : "bottom-link")}
            >
              <link.icon aria-hidden="true" />
              <span>{link.label}</span>
            </NavLink>
          ))}
          {showFab && (
            <button type="button" className="btn primary nav-fab" aria-label="Nova transação"
              onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
            </button>
          )}
          {primary.slice(2).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? "bottom-link active" : "bottom-link")}
            >
              <link.icon aria-hidden="true" />
              <span>{link.label}</span>
            </NavLink>
          ))}
          <button type="button" className="bottom-link" aria-label="Mais opções"
            aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
            <Ellipsis aria-hidden="true" />
            <span>Mais</span>
            {user.kind === "anonymous" && <span className="dot warn" aria-hidden="true" />}
          </button>
        </nav>
      </div>

      {showFab && (
        <button type="button" className="btn primary fab" aria-label="Nova transação"
          onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
        </button>
      )}

      {moreOpen && (
        <Modal title="Mais" onClose={() => setMoreOpen(false)}>
          <nav className="more-list" aria-label="Mais seções">
            {secondary.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className="more-link"
                onClick={() => setMoreOpen(false)}
              >
                <link.icon aria-hidden="true" />
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="more-account">
            {user.kind === "anonymous" && (
              <p className="muted small">
                Sessão anônima: os dados ficam neste navegador. Conecte o Google para não perder o acesso.
              </p>
            )}
            {account}
          </div>
        </Modal>
      )}

      {creating && <TransactionModal onClose={() => setCreating(false)} />}

      {synced > 0 && (
        <div className="toast" role="status">
          {synced} {synced === 1 ? "lançamento sincronizado." : "lançamentos sincronizados."}
        </div>
      )}
    </div>
  );
}
