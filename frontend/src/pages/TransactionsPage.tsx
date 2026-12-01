import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import type { Category, Transaction } from "../api";
import { api } from "../api";
import { ListSkeleton } from "../components/Skeleton";
import { TransactionModal } from "../components/TransactionModal";
import { useMonth } from "../month";
import { formatBRL, fullDateLabel } from "../format";

const fold = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function TransactionsPage() {
  const { month } = useMonth();
  const queryClient = useQueryClient();
  const [type, setType] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ transaction: Transaction | null; duplicate?: boolean } | null>(null);
  const [undoIds, setUndoIds] = useState<string[] | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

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
    mutationFn: (tx: Transaction) => api(`/transactions/${tx.id}`, { method: "DELETE" }),
    onSuccess: (_data, tx) => {
      invalidate();
      setSelected((current) => {
        const next = new Set(current);
        next.delete(tx.id);
        return next;
      });
      setUndoIds([tx.id]);
    }
  });

  // Desfazer usa o restore do servidor: mesmo id, mesmas parcelas.
  const restore = useMutation({
    mutationFn: (ids: string[]) =>
      api("/transactions/bulk", { method: "POST", body: JSON.stringify({ ids, action: "restore" }) }),
    onSuccess: () => {
      setUndoIds(null);
      invalidate();
    }
  });

  const bulk = useMutation({
    mutationFn: (input: { ids: string[]; action: "delete" | "category"; categoryId?: string | null }) =>
      api<{ affected: number }>("/transactions/bulk", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    onSuccess: (_data, input) => {
      invalidate();
      setSelected(new Set());
      setBulkCategory("");
      if (input.action === "delete") setUndoIds(input.ids);
    }
  });

  const categoryName = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.name ?? "Sem categoria";
  const categoryColor = (id?: string) =>
    categories.data?.items.find((category) => category.id === id)?.color ?? "var(--muted)";

  const items = useMemo(() => {
    const list = transactions.data?.items ?? [];
    const term = fold(query.trim());
    if (!term) return list;
    return list.filter(
      (tx) => fold(tx.description).includes(term) || fold(categoryName(tx.categoryId)).includes(term)
    );
  }, [transactions.data, query, categories.data]);

  useEffect(() => {
    if (!undoIds) return;
    const timer = window.setTimeout(() => setUndoIds(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undoIds]);

  // Filtros mudam a lista visível: seleção antiga apontaria para linhas escondidas.
  const filterKey = `${month}|${type}|${categoryId}|${query}`;
  const lastFilter = useRef(filterKey);
  useEffect(() => {
    if (lastFilter.current === filterKey) return;
    lastFilter.current = filterKey;
    setSelected(new Set());
  }, [filterKey]);

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const allSelected = items.length > 0 && items.every((tx) => selected.has(tx.id));

  // useLayoutEffect: o atalho precisa existir já no commit, antes do primeiro paint.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const el = event.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openEdit = (tx: Transaction) => setForm({ transaction: tx });

  const hasFilter = type !== "" || categoryId !== "" || query !== "";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Transações</h1>
          <p className="muted">Filtros somam: tipo e categoria ao mesmo tempo.</p>
        </div>
      </div>

      <section className="card filter-bar">
        <input ref={searchRef} type="search" value={query}
          aria-label="Buscar transações" placeholder="Buscar por descrição ou categoria"
          onChange={(event) => setQuery(event.target.value)} />
        <div className="segmented" role="group" aria-label="Tipo">
          {[
            { value: "", label: "Todos" },
            { value: "income", label: "Entradas" },
            { value: "expense", label: "Saídas" }
          ].map((option) => (
            <button
              key={option.value || "all"}
              type="button"
              aria-pressed={type === option.value}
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
            onClick={() => { setType(""); setCategoryId(""); setQuery(""); }}>
            Limpar filtros
          </button>
        )}
        <button type="button" className="btn ghost small"
          aria-pressed={selecting}
          onClick={() => { setSelecting(!selecting); setSelected(new Set()); }}>
          {selecting ? "Concluir seleção" : "Selecionar"}
        </button>
      </section>

      {selecting && (
        <section className="card bulk-bar" role="region" aria-label="Ações em lote">
          <span className="muted small">
            {selected.size} selecionada{selected.size === 1 ? "" : "s"}
          </span>
          <button type="button" className="btn ghost small"
            onClick={() => setSelected(allSelected ? new Set() : new Set(items.map((tx) => tx.id)))}>
            {allSelected ? "Limpar seleção" : "Selecionar todas"}
          </button>
          <select aria-label="Categoria em lote" value={bulkCategory}
            onChange={(event) => setBulkCategory(event.target.value)}>
            <option value="">Categoria…</option>
            {categories.data?.items.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <button type="button" className="btn small"
            disabled={selected.size === 0 || !bulkCategory || bulk.isPending}
            onClick={() => bulk.mutate({ ids: [...selected], action: "category", categoryId: bulkCategory })}>
            Aplicar
          </button>
          <button type="button" className="btn danger small"
            disabled={selected.size === 0 || bulk.isPending}
            onClick={() => bulk.mutate({ ids: [...selected], action: "delete" })}>
            Apagar selecionadas
          </button>
        </section>
      )}

      <section className="card">
        {transactions.isPending ? (
          <ListSkeleton rows={6} />
        ) : transactions.isError ? (
          <div className="stack">
            <p className="error" role="alert">Não foi possível carregar as transações.</p>
            <button type="button" className="btn ghost small" onClick={() => transactions.refetch()}>
              Tentar de novo
            </button>
          </div>
        ) : items.length === 0 ? (
          <p className="empty">
            {query.trim()
              ? "Nenhuma transação encontrada para a busca."
              : hasFilter
                ? "Nenhuma transação com esses filtros neste mês."
                : "Nenhuma transação neste mês. Use “Nova transação” para começar."}
          </p>
        ) : (
          <ul className="list">
            {items.map((tx) => (
              <li className={selecting ? "row selecting" : "row"} key={tx.id}>
                {selecting && (
                  <input type="checkbox" className="row-check" checked={selected.has(tx.id)}
                    onChange={() => toggleSelected(tx.id)}
                    aria-label={`Selecionar ${tx.description}`} />
                )}
                <span className="avatar" aria-hidden="true" style={{ background: categoryColor(tx.categoryId) }}>
                  {tx.description.trim().charAt(0)}
                </span>
                <button type="button" className="row-main row-button" onClick={() => openEdit(tx)}>
                  <span className="row-title">{tx.description}</span>
                  <span className="muted small">
                    <span className="meta">{fullDateLabel(tx.date)}</span>
                    <span className="meta">{categoryName(tx.categoryId)}</span>
                    <span className="meta">{tx.paymentMethod}</span>
                    {tx.installments > 1 && (
                      <span className="meta">{tx.installmentIndex}/{tx.installments}</span>
                    )}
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
                    onClick={() => remove.mutate(tx)}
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
          duplicate={form.duplicate}
          onDuplicate={() => setForm({ transaction: form.transaction, duplicate: true })}
          onClose={() => setForm(null)}
        />
      )}

      {undoIds && (
        <div className="toast" role="status">
          {undoIds.length === 1 ? "Transação apagada." : `${undoIds.length} transações apagadas.`}
          <button type="button" className="btn ghost small"
            onClick={() => restore.mutate(undoIds)} disabled={restore.isPending}>
            Desfazer
          </button>
          <button type="button" className="icon-btn" aria-label="Fechar" onClick={() => setUndoIds(null)}>
            <X aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
