import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Debt, Payment } from "../api";
import { api } from "../api";
import { CardSkeleton } from "../components/Skeleton";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { amountInput, formatBRL, fullDateLabel, parseBRL, percent, todayISO } from "../format";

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
  const [editFor, setEditFor] = useState<Debt | null>(null);
  const [editName, setEditName] = useState("");
  const [editValue, setEditValue] = useState("");
  const [editDue, setEditDue] = useState("");
  const [editPaid, setEditPaid] = useState("");
  const [confirmDebt, setConfirmDebt] = useState<Debt | null>(null);
  const [confirmPayment, setConfirmPayment] = useState<Payment | null>(null);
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

  const edit = useMutation({
    mutationFn: async () => {
      const totalCents = parseBRL(editValue);
      if (!totalCents) throw new Error("Informe o valor total.");
      await api(`/debts/${editFor?.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editName,
          kind: editFor?.kind,
          totalCents,
          dueDate: editDue || null
        })
      });
      const paidCents = parseBRL(editPaid) ?? 0;
      if (paidCents !== (editFor?.paidCents ?? 0)) {
        await api(`/debts/${editFor?.id}/payments/total`, {
          method: "PUT",
          body: JSON.stringify({ totalCents: paidCents })
        });
      }
    },
    onSuccess: () => {
      setEditFor(null);
      setError("");
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["payments"] });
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

  const receivable = tab === "receivable";

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Dívidas</h1>
          <p className="muted">Pagamentos parciais atualizam o saldo restante.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => { setError(""); setCreating(true); }}>
          <Plus aria-hidden="true" />
          Nova dívida
        </button>
      </div>

      <div className="segmented wide" role="tablist" aria-label="Tipo de dívida"
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const current = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]')?.dataset.tab;
          if (!current) return;
          event.preventDefault();
          const next: Tab = current === "payable" ? "receivable" : "payable";
          setTab(next);
          event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
        }}>
        <button type="button" role="tab" id="tab-payable" data-tab="payable"
          aria-selected={tab === "payable"} aria-controls="debt-panel"
          className={tab === "payable" ? "seg active" : "seg"} onClick={() => setTab("payable")}>
          A pagar
        </button>
        <button type="button" role="tab" id="tab-receivable" data-tab="receivable"
          aria-selected={tab === "receivable"} aria-controls="debt-panel"
          className={tab === "receivable" ? "seg active" : "seg"} onClick={() => setTab("receivable")}>
          A receber
        </button>
      </div>

      <div role="tabpanel" id="debt-panel" aria-labelledby={`tab-${tab}`}>
      {debts.isPending ? (
        <div className="grid cols-2"><CardSkeleton /><CardSkeleton /></div>
      ) : debts.isError ? (
        <div className="card error" role="alert">
          <p>Não foi possível carregar as dívidas.</p>
          <button type="button" className="btn ghost small" onClick={() => debts.refetch()}>
            Tentar de novo
          </button>
        </div>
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
                <div className="progress" role="progressbar" aria-label={`Progresso de ${debt.name}`}
                  aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className="muted">
                  {receivable ? "Recebido" : "Pago"} {formatBRL(debt.paidCents)} · restante {formatBRL(debt.remainingCents)}
                  {debt.dueDate ? ` · vence ${fullDateLabel(debt.dueDate)}` : ""}
                </p>
                <div className="card-actions">
                  <button type="button" className="btn small"
                    aria-label={receivable ? "Registrar recebimento" : "Registrar pagamento"}
                    onClick={() => { setError(""); setPayFor(debt); }}>
                    {receivable ? "Receber" : "Pagar"}
                  </button>
                  <button type="button" className="btn ghost small"
                    onClick={() => {
                      setError("");
                      setEditName(debt.name);
                      setEditValue(amountInput(debt.totalCents));
                      setEditDue(debt.dueDate ?? "");
                      setEditPaid(amountInput(debt.paidCents));
                      setEditFor(debt);
                    }}>
                    Editar
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => setHistoryFor(debt)}>
                    Histórico ({debt.paymentCount})
                  </button>
                  <button type="button" className="icon-btn danger" aria-label="Excluir dívida"
                    onClick={() => setConfirmDebt(debt)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      </div>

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
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={create.isPending}>Salvar</button>
            </div>
          </form>
        </Modal>
      )}

      {editFor && (
        <Modal title="Editar dívida" onClose={() => setEditFor(null)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); edit.mutate(); }}>
            <label>
              Nome
              <input type="text" required maxLength={80} value={editName}
                onChange={(event) => setEditName(event.target.value)} />
            </label>
            <div className="form-row">
              <label>
                Valor total (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={editValue}
                  onChange={(event) => setEditValue(event.target.value)} />
              </label>
              <label>
                Vencimento (opcional)
                <input type="date" value={editDue} onChange={(event) => setEditDue(event.target.value)} />
              </label>
            </div>
            <label>
              {receivable ? "Recebido (R$)" : "Pago (R$)"}
              <input type="text" inputMode="decimal" required placeholder="0,00" value={editPaid}
                onChange={(event) => setEditPaid(event.target.value)} />
            </label>
            <p className="muted small">
              O total é ajustado nos {receivable ? "recebimentos" : "pagamentos"} mais recentes.
            </p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setEditFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={edit.isPending}>
                {edit.isPending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {payFor && (
        <Modal title={`${receivable ? "Recebimento" : "Pagamento"} · ${payFor.name}`} onClose={() => setPayFor(null)}>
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
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setPayFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={pay.isPending}>Registrar</button>
            </div>
          </form>
        </Modal>
      )}

      {historyFor && (
        <Modal title={`${receivable ? "Recebimentos" : "Pagamentos"} · ${historyFor.name}`} onClose={() => setHistoryFor(null)}>
          {payments.isPending ? (
            <p className="muted">Carregando…</p>
          ) : payments.isError ? (
            <p className="error">Não foi possível carregar os pagamentos.</p>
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
                    onClick={() => setConfirmPayment(item)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {confirmDebt && (
        <ConfirmDialog
          title="Excluir dívida"
          message={`Excluir “${confirmDebt.name}” e seus pagamentos? Esta ação não pode ser desfeita.`}
          pending={remove.isPending}
          onClose={() => setConfirmDebt(null)}
          onConfirm={() => {
            remove.mutate(confirmDebt.id);
            setConfirmDebt(null);
          }}
        />
      )}

      {confirmPayment && (
        <ConfirmDialog
          title="Excluir pagamento"
          message={`Excluir o pagamento de ${formatBRL(confirmPayment.amountCents)}?`}
          pending={removePayment.isPending}
          onClose={() => setConfirmPayment(null)}
          onConfirm={() => {
            removePayment.mutate(confirmPayment);
            setConfirmPayment(null);
          }}
        />
      )}
    </div>
  );
}
