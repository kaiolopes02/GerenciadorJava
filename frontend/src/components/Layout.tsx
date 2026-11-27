import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import type { User } from "../api";
import { monthLabel, shiftMonth } from "../format";
import { useMonth } from "../month";
import { TransactionModal } from "./TransactionModal";

const links = [
  { to: "/", label: "Início", icon: "◧" },
  { to: "/transacoes", label: "Transações", icon: "⇄" },
  { to: "/objetivos", label: "Objetivos", icon: "◎" },
  { to: "/dividas", label: "Dívidas", icon: "◈" },
  { to: "/configuracoes", label: "Configurações", icon: "⚙" }
];

export function Layout({ user }: { user: User }) {
  const { month, setMonth } = useMonth();
  const location = useLocation();
  const [creating, setCreating] = useState(false);
  const showMonth = location.pathname !== "/configuracoes" && location.pathname !== "/privacidade";
  const showFab = showMonth;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">MF</span>
          <span className="brand-text">Minhas Finanças</span>
        </div>
        <nav className="nav" aria-label="Seções">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              <span aria-hidden="true" className="nav-icon">{link.icon}</span>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          {user.kind === "google" ? (
            <div className="user-chip">
              <span className="dot ok" />
              <span className="user-mail">{user.email}</span>
            </div>
          ) : (
            <a className="btn ghost small" href="/api/v1/auth/google?mode=link">
              Conectar Google
            </a>
          )}
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            {showMonth && (
              <div className="month-control">
                <button type="button" className="icon-btn" aria-label="Mês anterior"
                  onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
                <strong className="month-label">{monthLabel(month)}</strong>
                <button type="button" className="icon-btn" aria-label="Próximo mês"
                  onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
              </div>
            )}
          </div>
          <div className="topbar-right">
            {user.kind === "anonymous" && (
              <span className="pill warn" title="Salve com Google para não perder os dados">
                sessão anônima
              </span>
            )}
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>

        <nav className="bottom-nav" aria-label="Seções">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) => (isActive ? "bottom-link active" : "bottom-link")}
            >
              <span aria-hidden="true">{link.icon}</span>
              <span>{link.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {showFab && (
        <button type="button" className="btn primary fab" aria-label="Nova transação"
          onClick={() => setCreating(true)}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}

      {creating && <TransactionModal onClose={() => setCreating(false)} />}
    </div>
  );
}
