import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { Category, Summary, Transaction } from "../api";
import { api } from "../api";
import { CardSkeleton, ListSkeleton } from "../components/Skeleton";
import { Donut } from "../components/Donut";
import { TransactionModal } from "../components/TransactionModal";
import { useMonth } from "../month";
import { fullDateLabel, formatBRL, monthLabel } from "../format";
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
  const count = transactions.data?.items.length ?? 0;
  const data = summary.data;
  const empty = Boolean(data && data.incomeCents === 0 && data.expenseCents === 0);

  // Código de barras derivado do mês: três barras por caractere, mesma fita para o mesmo cupom.
  const barcode = Array.from(month + (data?.expenseCents ?? 0)).flatMap((char, index) =>
    [0, 1, 2].map((slot) => {
      const bits = (char.charCodeAt(0) + index * 31) >> (slot * 2) & 3;
      return { w: bits + 1, h: 62 + ((bits + slot + index) % 38) };
    })
  );

  const income = data?.incomeCents ?? 0;
  const shareOf = (cents: number) => (income > 0 ? Math.round((cents / income) * 100) : null);
  const categoryRows = (data?.byCategory ?? []).map((row) => ({
    ...row,
    share: shareOf(row.expenseCents)
  }));
  const keep = categoryRows.length > 6 ? 5 : 6;
  const tail = categoryRows.slice(keep);
  const rows = tail.length
    ? [
        ...categoryRows.slice(0, keep),
        {
          categoryId: "others",
          name: "Outras",
          color: "var(--muted)",
          expenseCents: tail.reduce((sum, row) => sum + row.expenseCents, 0),
          share: shareOf(tail.reduce((sum, row) => sum + row.expenseCents, 0))
        }
      ]
    : categoryRows;
  const remainCents = data ? Math.max(data.incomeCents - data.expenseCents, 0) : 0;
  const remainShare = shareOf(remainCents);

  const stamp = summary.isPending
    ? "abrindo cupom"
    : !data
      ? "falha na leitura"
      : transactions.isError
        ? "falha ao ler lançamentos"
        : count === 0
          ? "sem lançamentos"
          : `${count} ${count === 1 ? "lançamento" : "lançamentos"}`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Início</h1>
          <p className="muted">Cupom do mês selecionado.</p>
        </div>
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
        <section className="card balance-card">
          <div className="tape-head">
            <div className="store">
              Minhas Finanças
              <b>cupom nº {month.slice(5)}</b>
            </div>
            <div className="stamp">
              {monthLabel(month)}
              <br />
              <b>{stamp}</b>
            </div>
          </div>

          <div className="total-block">
            <span className="k">Total do mês</span>
            <span className={data.balanceCents >= 0 ? "v num" : "v num negative"}>
              {formatBRL(data.balanceCents)}
            </span>
            <span className="sub">Entradas menos saídas</span>
          </div>

          <div className="ledger">
            <div className="ledger-line">
              <span className="label">Entradas</span>
              <span className="rule" aria-hidden="true" />
              <span className="val income">+ {formatBRL(data.incomeCents)}</span>
            </div>
            <div className="ledger-line">
              <span className="label">Saídas</span>
              <span className="rule" aria-hidden="true" />
              <span className="val">− {formatBRL(data.expenseCents)}</span>
            </div>
          </div>

          <div className="subtotals">
            <div className="subtotals-head">
              <span>Comprometimento</span>
              <span>Subtotais</span>
            </div>
            <Donut
              incomeCents={data.incomeCents}
              expenseCents={data.expenseCents}
              segments={rows.map((row) => ({ name: row.name, expenseCents: row.expenseCents }))}
            />
            <ul className="legend">
              {rows.map((row, index) => (
                <li key={row.categoryId ?? `row-${index}`}>
                  <span
                    className={`swatch tone-${Math.min(index, 5)} hatch-${Math.min(index, 5)}`}
                    aria-hidden="true"
                  />
                  <span className="legend-main">
                    <span className="legend-name">{row.name}</span>
                    <span className="legend-pct">
                      {row.share === null ? "—" : `${row.share}% da renda`}
                    </span>
                  </span>
                  <span className="legend-value">{formatBRL(row.expenseCents)}</span>
                </li>
              ))}
              <li>
                <span className="swatch tone-empty" aria-hidden="true" />
                <span className="legend-main">
                  <span className="legend-name">Disponível</span>
                  <span className="legend-pct">
                    {remainShare === null ? "—" : `${remainShare}% da renda`}
                  </span>
                </span>
                <span className="legend-value">{formatBRL(remainCents)}</span>
              </li>
            </ul>
          </div>

          {empty && (
            <div className="tape-empty">
              <p>
                <strong>Comece por aqui.</strong> Registre a primeira entrada ou saída do mês.
                Os subtotais aparecem assim que houver movimento.
              </p>
              <button type="button" className="btn ghost small" onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" />
                Registrar primeira transação
              </button>
            </div>
          )}

          <div className="barcode" aria-hidden="true">
            {barcode.map((bar, index) => (
              <i key={index} style={{ width: bar.w, height: `${bar.h}%` }} />
            ))}
          </div>
        </section>
      )}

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
                    <span className="meta">{fullDateLabel(tx.date)}</span>
                    <span className="meta">{categoryName(tx.categoryId)}</span>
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

      {creating && <TransactionModal onClose={() => setCreating(false)} />}
    </div>
  );
}
