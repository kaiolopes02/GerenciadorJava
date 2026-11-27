import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Category, Transaction } from "../api";
import { api } from "../api";
import { ListSkeleton } from "../components/Skeleton";
import { Modal } from "../components/Modal";
import { useMonth } from "../month";
import { formatBRL, fullDateLabel, parseBRL, todayISO } from "../format";

interface FormState {
  id?: string;
  date: string;
  description: string;
  amount: string;
  type: "income" | "expense";
  categoryId: string;
  paymentMethod: string;
  installments: string;
  note: string;
}

const payments: Array<{ value: string; label: string }> = [
  { value: "pix", label: "PIX" },
  { value: "credit", label: "Cartão de crédito" },
  { value: "debit", label: "Cartão de débito" },
  { value: "boleto", label: "Boleto" },
  { value: "cash", label: "Dinheiro" }
];

function emptyForm(): FormState {
  return {
    date: todayISO(),
    description: "",
    amount: "",
    type: "expense",
    categoryId: "",
    paymentMethod: "pix",
    installments: "1",
    note: ""
  };
}

export function TransactionsPage() {
  const { month } = useMonth();
  const queryClient = useQueryClient();
  const [type, setType] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState("");

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Category[] }>("/categories")
  });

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

  const save = useMutation({
    mutationFn: async (state: FormState) => {
      const amountCents = parseBRL(state.amount);
      if (!amountCents || amountCents <= 0) throw new Error("Informe um valor maior que zero.");
      const payload = {
        date: state.date,
        description: state.description,
        amountCents,
        type: state.type,
        categoryId: state.categoryId || null,
        paymentMethod: state.paymentMethod,
        note: state.note || null,
        installments: state.id ? 1 : Number(state.installments) || 1
      };
      if (state.id) {
        return api(`/transactions/${state.id}`, { method: "PUT", body: JSON.stringify(payload) });
      }
      return api("/transactions", { method: "POST", body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      setForm(null);
      setError("");
      invalidate();
    },
    onError: (err: Error) => setError(err.message)
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/transactions/${id}`, { method: "DELETE" }),
    onSuccess: invalidate
  });

  const categoryName = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.name ?? "Sem categoria";

  const openEdit = (tx: Transaction) => {
    setError("");
    setForm({
      id: tx.id,
      date: tx.date,
      description: tx.description,
      amount: (tx.amountCents / 100).toFixed(2).replace(".", ","),
      type: tx.type,
      categoryId: tx.categoryId ?? "",
      paymentMethod: tx.paymentMethod,
      installments: "1",
      note: tx.note ?? ""
    });
  };

  const hasFilter = type !== "" || categoryId !== "";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Transações</h1>
          <p className="muted">Filtros somam: tipo e categoria ao mesmo tempo.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => { setError(""); setForm(emptyForm()); }}>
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
              onClick={() => setType(option.value)}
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
          {categories.data?.items.map((category) => (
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
                <div className="row-main">
                  <span className="row-title">{tx.description}</span>
                  <span className="muted small">
                    {fullDateLabel(tx.date)} · {categoryName(tx.categoryId)} · {tx.paymentMethod}
                    {tx.installments > 1 ? ` · ${tx.installmentIndex}/${tx.installments}` : ""}
                  </span>
                </div>
                <span className={tx.type === "income" ? "amount income" : "amount expense"}>
                  {tx.type === "income" ? "+" : "−"} {formatBRL(tx.amountCents)}
                </span>
                <div className="row-actions">
                  <button type="button" className="icon-btn" onClick={() => openEdit(tx)} aria-label="Editar">✎</button>
                  <button type="button" className="icon-btn danger"
                    onClick={() => {
                      if (window.confirm(`Apagar “${tx.description}”?`)) remove.mutate(tx.id);
                    }}
                    aria-label="Apagar">🗑</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {form && (
        <Modal title={form.id ? "Editar transação" : "Nova transação"} onClose={() => setForm(null)}>
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(form);
            }}
          >
            <div className="form-row">
              <label>
                Data
                <input type="date" required value={form.date}
                  onChange={(event) => setForm({ ...form, date: event.target.value })} />
              </label>
              <label>
                Tipo
                <select value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value as "income" | "expense" })}>
                  <option value="expense">Saída</option>
                  <option value="income">Entrada</option>
                </select>
              </label>
            </div>
            <label>
              Descrição
              <input type="text" required maxLength={120} value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </label>
            <div className="form-row">
              <label>
                Valor (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })} />
              </label>
              <label>
                Categoria
                <select value={form.categoryId}
                  onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
                  <option value="">Sem categoria</option>
                  {categories.data?.items.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                Forma de pagamento
                <select value={form.paymentMethod}
                  onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}>
                  {payments.map((payment) => (
                    <option key={payment.value} value={payment.value}>{payment.label}</option>
                  ))}
                </select>
              </label>
              {!form.id && (
                <label>
                  Parcelas
                  <input type="number" min={1} max={48} value={form.installments}
                    onChange={(event) => setForm({ ...form, installments: event.target.value })} />
                </label>
              )}
            </div>
            <label>
              Observação
              <input type="text" maxLength={300} value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })} />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={save.isPending}>
                {save.isPending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
