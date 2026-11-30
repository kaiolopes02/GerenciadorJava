import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, TrendingDown, TrendingUp } from "lucide-react";
import type { Category, Summary, Transaction } from "../api";
import { api } from "../api";
import { CardSkeleton, ListSkeleton } from "../components/Skeleton";
import { Donut } from "../components/Donut";
import { TransactionModal } from "../components/TransactionModal";
import { useMonth } from "../month";
import { fullDateLabel, formatBRL } from "../format";
import { Link } from "react-router-dom";

export function HomePage() {
  const { month } = useMonth();
  const [creating, setCreating] = useState(false);
  const summary = useQuery({
    queryKey: ["summary", month],
    queryFn: () => api<Summary>(`/summary?month=${month}`)
  });
  const transactions = useQuery({
    queryKey: ["transactions", month, "all"],
    queryFn: () => api<{ items: Transaction[] }>(`/transactions?month=${month}`)
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Category[] }>("/categories")
  });

  const categoryName = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.name ?? "Sem categoria";
  const categoryColor = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.color ?? "var(--muted)";

  const recent = (transactions.data?.items ?? []).slice(0, 6);
  const data = summary.data;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Início</h1>
          <p className="muted">Resumo do mês selecionado.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          Nova transação
        </button>
      </div>

      {summary.isPending ? (
        <div className="stack">
          <CardSkeleton />
          <div className="grid cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </div>
      ) : !data ? (
        <div className="card error" role="alert">
          <p>Não foi possível carregar o resumo.</p>
          <button type="button" className="btn ghost small" onClick={() => summary.refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : (
        <>
          <div className="card stat balance-card">
            <span className="stat-label">Saldo do mês</span>
            <strong className={data.balanceCents >= 0 ? "value income" : "value expense"}>
              {formatBRL(data.balanceCents)}
            </strong>
            <span className="muted small">Entradas menos saídas</span>
          </div>
          <div className="grid cols-2">
            <div className="card stat">
              <div className="stat-head">
                <span className="stat-icon up"><TrendingUp aria-hidden="true" /></span>
                <span className="muted">Entradas</span>
              </div>
              <strong className="value income">{formatBRL(data.incomeCents)}</strong>
            </div>
            <div className="card stat">
              <div className="stat-head">
                <span className="stat-icon down"><TrendingDown aria-hidden="true" /></span>
                <span className="muted">Saídas</span>
              </div>
              <strong className="value expense">{formatBRL(data.expenseCents)}</strong>
            </div>
          </div>
        </>
      )}

      <div className="grid cols-2">
        <section className="card">
          <header className="card-head">
            <h2>Despesas por categoria</h2>
          </header>
          {summary.isPending ? (
            <div className="donut-placeholder skeleton" />
          ) : !data ? (
            <div className="empty" role="alert">
              <p>Não foi possível carregar o resumo.</p>
              <button type="button" className="btn ghost small" onClick={() => summary.refetch()}>
                Tentar de novo
              </button>
            </div>
          ) : data.incomeCents === 0 && data.expenseCents === 0 ? (
            <div className="empty">
              <p>
                <strong>Comece por aqui.</strong> Registre a primeira entrada ou saída do mês.
                O gráfico aparece assim que houver movimento.
              </p>
              <button type="button" className="btn primary small" onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" />
                Registrar primeira transação
              </button>
            </div>
          ) : (
            <div className="donut-layout">
              <Donut
                incomeCents={data.incomeCents}
                expenseCents={data.expenseCents}
                items={data.byCategory.map((row) => ({
                  name: row.name,
                  color: row.color,
                  value: row.expenseCents
                }))}
              />
              <ul className="legend">
                {data.byCategory.map((row) => (
                  <li key={row.categoryId ?? "none"}>
                    <span className="swatch" style={{ background: row.color }} />
                    <span className="legend-name">{row.name}</span>
                    <span className="legend-value">{formatBRL(row.expenseCents)}</span>
                  </li>
                ))}
                <li>
                  <span className="swatch" style={{ background: "var(--donut-free)" }} />
                  <span className="legend-name">Disponível</span>
                  <span className="legend-value">
                    {formatBRL(Math.max(data.incomeCents - data.expenseCents, 0))}
                  </span>
                </li>
              </ul>
            </div>
          )}
        </section>

        <section className="card">
          <header className="card-head">
            <h2>Últimas transações</h2>
            <Link className="link" to="/transacoes">ver todas</Link>
          </header>
          {transactions.isPending ? (
            <ListSkeleton />
          ) : transactions.isError ? (
            <div className="stack">
              <p className="error" role="alert">Não foi possível carregar as transações.</p>
              <button type="button" className="btn ghost small" onClick={() => transactions.refetch()}>
                Tentar de novo
              </button>
            </div>
          ) : recent.length === 0 ? (
            <p className="empty">Sem transações neste mês.</p>
          ) : (
            <ul className="list">
              {recent.map((tx) => (
                <li className="row" key={tx.id}>
                  <span className="avatar" aria-hidden="true" style={{ background: categoryColor(tx.categoryId) }}>
                    {tx.description.trim().charAt(0)}
                  </span>
                  <div className="row-main">
                    <span className="row-title">{tx.description}</span>
                    <span className="muted small">
                      {fullDateLabel(tx.date)} · {categoryName(tx.categoryId)}
                    </span>
                  </div>
                  <span className={tx.type === "income" ? "amount income" : "amount expense"}>
                    {tx.type === "income" ? "+" : "−"} {formatBRL(tx.amountCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {creating && <TransactionModal onClose={() => setCreating(false)} />}
    </div>
  );
}
