import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Deposit, Goal } from "../api";
import { api } from "../api";
import { CardSkeleton } from "../components/Skeleton";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { amountInput, formatBRL, fullDateLabel, parseBRL, percent, todayISO } from "../format";

export function GoalsPage() {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDeadline, setGoalDeadline] = useState("");
  const [depositFor, setDepositFor] = useState<Goal | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositDate, setDepositDate] = useState(todayISO());
  const [historyFor, setHistoryFor] = useState<Goal | null>(null);
  const [editFor, setEditFor] = useState<Goal | null>(null);
  const [goalValue, setGoalValue] = useState("");
  const [editTotalFor, setEditTotalFor] = useState<Goal | null>(null);
  const [depositedValue, setDepositedValue] = useState("");
  const [confirmGoal, setConfirmGoal] = useState<Goal | null>(null);
  const [confirmDeposit, setConfirmDeposit] = useState<Deposit | null>(null);
  const [error, setError] = useState("");

  const goals = useQuery({
    queryKey: ["goals"],
    queryFn: () => api<{ items: Goal[] }>("/goals")
  });

  const deposits = useQuery({
    queryKey: ["deposits", historyFor?.id],
    queryFn: () => api<{ items: Deposit[] }>(`/goals/${historyFor?.id}/deposits`),
    enabled: Boolean(historyFor)
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["goals"] });

  const create = useMutation({
    mutationFn: async () => {
      const targetCents = parseBRL(goalTarget);
      if (!targetCents) throw new Error("Informe o valor da meta.");
      return api("/goals", {
        method: "POST",
        body: JSON.stringify({
          name: goalName,
          targetCents,
          deadline: goalDeadline || null
        })
      });
    },
    onSuccess: () => {
      setCreating(false);
      setGoalName("");
      setGoalTarget("");
      setGoalDeadline("");
      setError("");
      invalidate();
    },
    onError: (err: Error) => setError(err.message)
  });

  const edit = useMutation({
    mutationFn: async () => {
      const targetCents = parseBRL(goalValue);
      if (!targetCents) throw new Error("Informe o valor da meta.");
      return api(`/goals/${editFor?.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editFor?.name,
          targetCents,
          deadline: editFor?.deadline ?? null
        })
      });
    },
    onSuccess: () => {
      setEditFor(null);
      setGoalValue("");
      setError("");
      invalidate();
    },
    onError: (err: Error) => setError(err.message)
  });

  const editDeposited = useMutation({
    mutationFn: async () => {
      const totalCents = parseBRL(depositedValue);
      if (totalCents === null) throw new Error("Informe o valor depositado.");
      return api(`/goals/${editTotalFor?.id}/deposits/total`, {
        method: "PUT",
        body: JSON.stringify({ totalCents })
      });
    },
    onSuccess: () => {
      setEditTotalFor(null);
      setDepositedValue("");
      setError("");
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["deposits"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  const deposit = useMutation({
    mutationFn: async () => {
      const amountCents = parseBRL(depositAmount);
      if (!amountCents) throw new Error("Informe um valor válido.");
      return api(`/goals/${depositFor?.id}/deposits`, {
        method: "POST",
        body: JSON.stringify({ amountCents, date: depositDate })
      });
    },
    onSuccess: () => {
      setDepositFor(null);
      setDepositAmount("");
      setError("");
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["deposits"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/goals/${id}`, { method: "DELETE" }),
    onSuccess: invalidate
  });

  const removeDeposit = useMutation({
    mutationFn: (deposit: Deposit) =>
      api(`/goals/${deposit.goalId}/deposits/${deposit.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["deposits"] });
    }
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Objetivos</h1>
          <p className="muted">Metas com depósitos e progresso.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => { setError(""); setCreating(true); }}>
          <Plus aria-hidden="true" />
          Novo objetivo
        </button>
      </div>

      {goals.isPending ? (
        <div className="grid cols-2"><CardSkeleton /><CardSkeleton /></div>
      ) : goals.isError ? (
        <p className="error">Não foi possível carregar os objetivos.</p>
      ) : goals.data.items.length === 0 ? (
        <div className="card empty">Nenhum objetivo ainda. Crie o primeiro para começar a guardar.</div>
      ) : (
        <div className="grid cols-2">
          {goals.data.items.map((goal) => {
            const progress = percent(goal.depositedCents, goal.targetCents);
            return (
              <article className="card goal" key={goal.id}>
                <header className="card-head">
                  <h2>{goal.name}</h2>
                  <span className="pill">{progress}%</span>
                </header>
                <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className="muted">
                  {formatBRL(goal.depositedCents)} de {formatBRL(goal.targetCents)}
                  {goal.deadline ? ` · até ${fullDateLabel(goal.deadline)}` : ""}
                </p>
                <div className="card-actions">
                  <button type="button" className="btn small" onClick={() => { setError(""); setDepositFor(goal); }}>
                    Depositar
                  </button>
                  <button type="button" className="btn ghost small" aria-label="Editar meta"
                    onClick={() => {
                      setError("");
                      setGoalValue(amountInput(goal.targetCents));
                      setEditFor(goal);
                    }}>
                    Meta
                  </button>
                  <button type="button" className="btn ghost small" aria-label="Editar depositado"
                    onClick={() => {
                      setError("");
                      setDepositedValue(amountInput(goal.depositedCents));
                      setEditTotalFor(goal);
                    }}>
                    Depositado
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => setHistoryFor(goal)}>
                    Histórico ({goal.depositCount})
                  </button>
                  <button type="button" className="icon-btn danger" aria-label="Excluir objetivo"
                    onClick={() => setConfirmGoal(goal)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {creating && (
        <Modal title="Novo objetivo" onClose={() => setCreating(false)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
            <label>
              Nome
              <input type="text" required maxLength={80} value={goalName}
                onChange={(event) => setGoalName(event.target.value)} />
            </label>
            <div className="form-row">
              <label>
                Meta (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={goalTarget}
                  onChange={(event) => setGoalTarget(event.target.value)} />
              </label>
              <label>
                Prazo (opcional)
                <input type="date" value={goalDeadline}
                  onChange={(event) => setGoalDeadline(event.target.value)} />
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

      {depositFor && (
        <Modal title={`Depositar em ${depositFor.name}`} onClose={() => setDepositFor(null)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); deposit.mutate(); }}>
            <div className="form-row">
              <label>
                Valor (R$)
                <input type="text" inputMode="decimal" required placeholder="0,00" value={depositAmount}
                  onChange={(event) => setDepositAmount(event.target.value)} />
              </label>
              <label>
                Data
                <input type="date" required value={depositDate}
                  onChange={(event) => setDepositDate(event.target.value)} />
              </label>
            </div>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setDepositFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={deposit.isPending}>Depositar</button>
            </div>
          </form>
        </Modal>
      )}

      {editTotalFor && (
        <Modal title="Editar valor depositado" onClose={() => setEditTotalFor(null)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); editDeposited.mutate(); }}>
            <label>
              Depositado (R$)
              <input type="text" inputMode="decimal" required placeholder="0,00" value={depositedValue}
                onChange={(event) => setDepositedValue(event.target.value)} />
            </label>
            <p className="muted small">O total é ajustado nos depósitos mais recentes.</p>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setEditTotalFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={editDeposited.isPending}>
                {editDeposited.isPending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editFor && (
        <Modal title="Editar valor do objetivo" onClose={() => setEditFor(null)}>
          <form className="form" onSubmit={(event) => { event.preventDefault(); edit.mutate(); }}>
            <label>
              Meta (R$)
              <input type="text" inputMode="decimal" required placeholder="0,00" value={goalValue}
                onChange={(event) => setGoalValue(event.target.value)} />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setEditFor(null)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={edit.isPending}>
                {edit.isPending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {historyFor && (
        <Modal title={`Depósitos · ${historyFor.name}`} onClose={() => setHistoryFor(null)}>
          {deposits.isPending ? (
            <p className="muted">Carregando…</p>
          ) : deposits.isError ? (
            <p className="error">Não foi possível carregar os depósitos.</p>
          ) : deposits.data?.items.length === 0 ? (
            <p className="empty">Nenhum depósito registrado.</p>
          ) : (
            <ul className="list">
              {deposits.data?.items.map((item) => (
                <li className="row" key={item.id}>
                  <div className="row-main">
                    <span className="row-title">{formatBRL(item.amountCents)}</span>
                    <span className="muted small">{fullDateLabel(item.date)}</span>
                  </div>
                  <button type="button" className="icon-btn danger" aria-label="Excluir depósito"
                    onClick={() => setConfirmDeposit(item)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {confirmGoal && (
        <ConfirmDialog
          title="Excluir objetivo"
          message={`Excluir “${confirmGoal.name}” e seus depósitos? Esta ação não pode ser desfeita.`}
          pending={remove.isPending}
          onClose={() => setConfirmGoal(null)}
          onConfirm={() => {
            remove.mutate(confirmGoal.id);
            setConfirmGoal(null);
          }}
        />
      )}

      {confirmDeposit && (
        <ConfirmDialog
          title="Excluir depósito"
          message={`Excluir o depósito de ${formatBRL(confirmDeposit.amountCents)}?`}
          pending={removeDeposit.isPending}
          onClose={() => setConfirmDeposit(null)}
          onConfirm={() => {
            removeDeposit.mutate(confirmDeposit);
            setConfirmDeposit(null);
          }}
        />
      )}
    </div>
  );
}
