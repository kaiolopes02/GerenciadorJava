import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Category, Transaction } from "../api";
import { api } from "../api";
import { amountInput, parseBRL, todayISO } from "../format";
import { outbox } from "../offline";
import { Modal } from "./Modal";

interface FormState {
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

function formFromTransaction(transaction: Transaction): FormState {
  return {
    date: transaction.date,
    description: transaction.description,
    amount: amountInput(transaction.amountCents),
    type: transaction.type,
    categoryId: transaction.categoryId ?? "",
    paymentMethod: transaction.paymentMethod,
    installments: "1",
    note: transaction.note ?? ""
  };
}

export function TransactionModal({
  transaction,
  duplicate = false,
  onDuplicate,
  onClose
}: {
  transaction?: Transaction | null;
  duplicate?: boolean;
  onDuplicate?: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(transaction) && !duplicate;
  const [form, setForm] = useState<FormState>(() =>
    transaction
      ? duplicate
        ? { ...formFromTransaction(transaction), date: todayISO(), installments: "1" }
        : formFromTransaction(transaction)
      : emptyForm()
  );
  const [error, setError] = useState("");

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Category[] }>("/categories")
  });

  const visibleCategories = (categories.data?.items ?? []).filter(
    (category) => category.kind === form.type || category.kind === "both"
  );
  const categoryFits = (categoryId: string, type: "income" | "expense") =>
    !categoryId ||
    (categories.data?.items.some(
      (category) => category.id === categoryId && (category.kind === type || category.kind === "both")
    ) ?? true);

  const showInstallments =
    !isEdit && form.type === "expense" && form.paymentMethod === "credit";

  const save = useMutation({
    // "always": sem isso o React Query pausa a mutação offline e o modal fica preso em "Salvando…".
    networkMode: "always",
    mutationFn: async (state: FormState) => {
      const amountCents = parseBRL(state.amount);
      if (!amountCents || amountCents <= 0) throw new Error("Informe um valor maior que zero.");
      const payload = {
        date: state.date,
        description: state.description,
        amountCents,
        type: state.type,
        categoryId: state.categoryId || null,
        paymentMethod: state.type === "expense" ? state.paymentMethod : "pix",
        note: state.note || null,
        installments: showInstallments ? Number(state.installments) || 1 : 1
      };
      if (isEdit) {
        return api(`/transactions/${transaction?.id}`, { method: "PUT", body: JSON.stringify(payload) });
      }
      // Offline de verdade: enfileira sem tentar a rede (POST pendente pode travar).
      if (!navigator.onLine) {
        outbox.enqueue(payload);
        return { items: [], queued: true };
      }
      try {
        return await api("/transactions", { method: "POST", body: JSON.stringify(payload) });
      } catch (error) {
        if (!navigator.onLine) {
          outbox.enqueue(payload);
          return { items: [], queued: true };
        }
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      onClose();
    },
    onError: (err: Error) => setError(err.message)
  });

  return (
    <Modal title={duplicate ? "Duplicar transação" : isEdit ? "Editar transação" : "Nova transação"} onClose={onClose}>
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
              onChange={(event) => {
                const type = event.target.value as "income" | "expense";
                setForm({
                  ...form,
                  type,
                  categoryId: categoryFits(form.categoryId, type) ? form.categoryId : "",
                  paymentMethod: type === "expense" ? form.paymentMethod : "pix",
                  installments: type === "expense" ? form.installments : "1"
                });
              }}>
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
              {visibleCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
        </div>
        {form.type === "expense" && (
          <div className="form-row">
            <label>
              Forma de pagamento
              <select value={form.paymentMethod}
                onChange={(event) => {
                  const paymentMethod = event.target.value;
                  setForm({
                    ...form,
                    paymentMethod,
                    installments: paymentMethod === "credit" ? form.installments : "1"
                  });
                }}>
                {payments.map((payment) => (
                  <option key={payment.value} value={payment.value}>{payment.label}</option>
                ))}
              </select>
            </label>
            {showInstallments && (
              <label>
                Parcelas
                <input type="number" min={1} max={48} value={form.installments}
                  onChange={(event) => setForm({ ...form, installments: event.target.value })} />
              </label>
            )}
          </div>
        )}
        <label>
          Observação
          <input type="text" maxLength={300} value={form.note}
            onChange={(event) => setForm({ ...form, note: event.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          {isEdit && onDuplicate && (
            <button type="button" className="btn ghost" onClick={onDuplicate}>
              Duplicar
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
