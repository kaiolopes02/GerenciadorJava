import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Debt, Payment } from "../api";
import { api } from "../api";
import { CardSkeleton } from "../components/Skeleton";
import { Modal } from "../components/Modal";
import { formatBRL, fullDateLabel, parseBRL, percent, todayISO } from "../format";

type Tab = "payable" | "receivable";

export function DebtsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("payable");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [total, setTotal] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [payFor, setPayFor] = useState<Debt | null>(null);
  const [amount, setAmount] = useState("");
  const [payDate, setPayDate] = useState(todayISO());
  const [historyFor, setHistoryFor] = useState<Debt | null>(null);
  const [error, setError] = useState("");

  const debts = useQuery({
    queryKey: ["debts", tab],
    queryFn: () => api<{ items: Debt[] }>(`/debts?kind=${tab}`)
  });

  const payments = useQuery({
    queryKey: ["payments", historyFor?.id],
    queryFn: () => api<{ items: Payment[] }>(`/debts/${historyFor?.id}/payments`),
    enabled: Boolean(historyFor)
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["debts"] });

  const create = useMutation({
    mutationFn: async () => {
      const totalCents = parseBRL(total);
      if (!totalCents) throw new Error("Informe o valor total.");
      return api("/debts", {
        method: "POST",
        body: JSON.stringify({ name, kind: tab, totalCents, dueDate: dueDate || null })
      });
    },
    onSuccess: () => {
      setCreating(false);
      setName("");
      setTotal("");
      setDueDate("");
      setError("");
      invalidate();
    },
    onError: (err: Error) => setError(err.message)
  });

  const pay = useMutation({
    mutationFn: async () => {
      const amountCents = parseBRL(amount);
      if (!amountCents) throw new Error("Informe um valor válido.");
      return api(`/debts/${payFor?.id}/payments`, {
        method: "POST",
        body: JSON.stringify({ amountCents, date: payDate })
      });
    },
    onSuccess: () => {
      setPayFor(null);
      setAmount("");
      setError("");
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/debts/${id}`, { method: "DELETE" }),
    onSuccess: invalidate
  });

  const removePayment = useMutation({
    mutationFn: (payment: Payment) =>
      api(`/debts/${payment.debtId}/payments/${payment.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["payments"] });
    }
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Dívidas</h1>
          <p className="muted">Pagamentos parciais atualizam o saldo restante.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => { setError(""); setCreating(true); }}>
          Nova dívida
        </button>
      </div>

      <div className="segmented wide" role="tablist" aria-label="Tipo de dívida">
        <button type="button" role="tab" aria-selected={tab === "payable"}
          className={tab === "payable" ? "seg active" : "seg"} onClick={() => setTab("payable")}>
          A pagar
        </button>
        <button type="button" role="tab" aria-selected={tab === "receivable"}
          className={tab === "receivable" ? "seg active" : "seg"} onClick={() => setTab("receivable")}>
          A receber
        </button>
      </div>

      {debts.isPending ? (
        <div className="grid cols-2"><CardSkeleton /><CardSkeleton /></div>
      ) : debts.isError ? (
        <p className="error">Não foi possível carregar as dívidas.</p>
      ) : debts.data.items.length === 0 ? (
        <div className="card empty">
          {tab === "payable" ? "Nenhuma dívida a pagar." : "Nenhum valor a receber."}
        </div>
      ) : (
        <div className="grid cols-2">
          {debts.data.items.map((debt) => {
            const progress = percent(debt.paidCents, debt.totalCents);
            return (
              <article className={debt.settled ? "card debt settled" : "card debt"} key={debt.id}>
                <header className="card-head">
                  <h2>{debt.name}</h2>
                  {debt.settled ? <span className="pill ok">quitada</span> : <span className="pill">{progress}%</span>}
                </header>
                <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className="muted">
                  Pago {formatBRL(debt.paidCents)} · restante {formatBRL(debt.remainingCents)}
                  {debt.dueDate ? ` · vence ${fullDateLabel(debt.dueDate)}` : ""}
                </p>
                <div className="card-actions">
                  <button type="button" className="btn small" onClick={() => { setError(""); setPayFor(debt); }}>
                    Registrar pagamento
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => setHistoryFor(debt)}>
                    Histórico ({debt.paymentCount})
                  </button>
                  <button type="button" className="icon-btn danger" aria-label="Excluir dívida"
                    onClick={() => {
                      if (window.confirm(`Excluir “${debt.name}” e seus pagamentos?`)) remove.mutate(debt.id);
                    }}>🗑</button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {creating && (
        <Modal title={tab === "payable" ? "Nova dívida a pagar" : "Novo valor a receber"} onClose={() => setCreating(false)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <label>
              Nome
              <input type="text" required maxLength={80} value={name}
                onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="form-row">
              <label>
                Valor total (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={total}
                  onChange={(event) => setTotal(event.target.value)} />
              </label>
              <label>
                Vencimento (opcional)
                <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
              </label>
            </div>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={create.isPending}>Salvar</button>
            </div>
          </form>
        </Modal>
      )}

      {payFor && (
        <Modal title={`Pagamento · ${payFor.name}`} onClose={() => setPayFor(null)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); pay.mutate(); }}>
            <div className="form-row">
              <label>
                Valor (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={amount}
                  onChange={(event) => setAmount(event.target.value)} />
              </label>
              <label>
                Data
                <input type="date" required value={payDate} onChange={(event) => setPayDate(event.target.value)} />
              </label>
            </div>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setPayFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={pay.isPending}>Registrar</button>
            </div>
          </form>
        </Modal>
      )}

      {historyFor && (
        <Modal title={`Pagamentos · ${historyFor.name}`} onClose={() => setHistoryFor(null)}>
          {payments.isPending ? (
            <p className="muted">Carregando…</p>
          ) : payments.data?.items.length === 0 ? (
            <p className="empty">Nenhum pagamento registrado.</p>
          ) : (
            <ul className="list">
              {payments.data?.items.map((item) => (
                <li className="row" key={item.id}>
                  <div className="row-main">
                    <span className="row-title">{formatBRL(item.amountCents)}</span>
                    <span className="muted small">{fullDateLabel(item.date)}</span>
                  </div>
                  <button type="button" className="icon-btn danger" aria-label="Excluir pagamento"
                    onClick={() => removePayment.mutate(item)}>🗑</button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
}
