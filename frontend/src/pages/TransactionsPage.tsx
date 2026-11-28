import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Category, Transaction } from "../api";
import { api } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ListSkeleton } from "../components/Skeleton";
import { TransactionModal } from "../components/TransactionModal";
import { useMonth } from "../month";
import { formatBRL, fullDateLabel } from "../format";

export function TransactionsPage() {
  const { month } = useMonth();
  const queryClient = useQueryClient();
  const [type, setType] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [form, setForm] = useState<{ transaction: Transaction | null } | null>(null);
  const [removing, setRemoving] = useState<Transaction | null>(null);

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Category[] }>("/categories")
  });

  const visibleCategories = (categories.data?.items ?? []).filter(
    (category) => !type || category.kind === type || category.kind === "both"
  );
  const chooseType = (next: string) => {
    setType(next);
    const fits =
      !next ||
      (categories.data?.items.some(
        (category) => category.id === categoryId && (category.kind === next || category.kind === "both")
      ) ?? true);
    if (!fits) setCategoryId("");
  };

  const params = new URLSearchParams({ month });
  if (type) params.set("type", type);
  if (categoryId) params.set("categoryId", categoryId);

  const transactions = useQuery({
    queryKey: ["transactions", month, type, categoryId],
    queryFn: () => api<{ items: Transaction[] }>(`/transactions?${params.toString()}`)
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["transactions"] });
    queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => api(`/transactions/${id}`, { method: "DELETE" }),
    onSuccess: invalidate
  });

  const categoryName = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.name ?? "Sem categoria";
  const categoryColor = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.color ?? "var(--muted)";

  const openEdit = (tx: Transaction) => setForm({ transaction: tx });

  const hasFilter = type !== "" || categoryId !== "";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Transações</h1>
          <p className="muted">Filtros somam: tipo e categoria ao mesmo tempo.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setForm({ transaction: null })}>
          <Plus aria-hidden="true" />
          Nova transação
        </button>
      </div>

      <section className="card filter-bar">
        <div className="segmented" role="group" aria-label="Tipo">
          {[
            { value: "", label: "Todos" },
            { value: "income", label: "Entradas" },
            { value: "expense", label: "Saídas" }
          ].map((option) => (
            <button
              key={option.value || "all"}
              type="button"
              className={type === option.value ? "seg active" : "seg"}
              onClick={() => chooseType(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <select
          aria-label="Categoria"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">Todas as categorias</option>
          {visibleCategories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        {hasFilter && (
          <button type="button" className="btn ghost small"
            onClick={() => { setType(""); setCategoryId(""); }}>
            Limpar filtros
          </button>
        )}
      </section>

      <section className="card">
        {transactions.isPending ? (
          <ListSkeleton rows={6} />
        ) : transactions.isError ? (
          <p className="error">Não foi possível carregar as transações.</p>
        ) : transactions.data.items.length === 0 ? (
          <p className="empty">
            {hasFilter
              ? "Nenhuma transação com esses filtros neste mês."
              : "Nenhuma transação neste mês. Use “Nova transação” para começar."}
          </p>
        ) : (
          <ul className="list">
            {transactions.data.items.map((tx) => (
              <li className="row" key={tx.id}>
                <span className="avatar" aria-hidden="true" style={{ background: categoryColor(tx.categoryId) }}>
                  {tx.description.trim().charAt(0)}
                </span>
                <button type="button" className="row-main row-button" onClick={() => openEdit(tx)}>
                  <span className="row-title">{tx.description}</span>
                  <span className="muted small">
                    {fullDateLabel(tx.date)} · {categoryName(tx.categoryId)} · {tx.paymentMethod}
                    {tx.installments > 1 ? ` · ${tx.installmentIndex}/${tx.installments}` : ""}
                  </span>
                </button>
                <span className={tx.type === "income" ? "amount income" : "amount expense"}>
                  {tx.type === "income" ? "+" : "−"} {formatBRL(tx.amountCents)}
                </span>
                <div className="row-actions">
                  <button type="button" className="icon-btn row-edit" onClick={() => openEdit(tx)} aria-label="Editar">
                    <Pencil aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn danger"
                    onClick={() => setRemoving(tx)}
                    aria-label="Apagar">
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {form && (
        <TransactionModal
          transaction={form.transaction}
          onClose={() => setForm(null)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title="Apagar transação"
          message={`Apagar “${removing.description}”? Esta ação não pode ser desfeita.`}
          pending={remove.isPending}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            remove.mutate(removing.id);
            setRemoving(null);
          }}
        />
      )}
    </div>
  );
}
