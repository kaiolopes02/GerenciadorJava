import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Monitor, Moon, Sun, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { User } from "../api";
import { api, downloadFile, fetchBlob } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { outbox } from "../offline";
import { useTheme } from "../theme";
import type { ThemeChoice } from "../theme";

interface PreviewItem {
  date: string;
  description: string;
  amountCents: number;
  type: "income" | "expense";
  categoryName?: string;
  paymentMethod?: string;
}

export function SettingsPage({ user }: { user: User }) {
  const { choice, setChoice } = useTheme();
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<PreviewItem[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [danger, setDanger] = useState<"data" | "account" | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [confirmCategory, setConfirmCategory] = useState<{ id: string; name: string } | null>(null);

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Array<{ id: string; name: string }> }>("/categories")
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries();
  };

  const filename = `minhas-financas-${new Date().toISOString().slice(0, 10)}`;

  const shareBackup = async () => {
    try {
      const blob = await fetchBlob("/backup/export");
      const file = new File([blob], `${filename}.json`, { type: "application/json" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Backup Minhas Finanças" });
        return;
      }
    } catch {
      // compartilhamento indisponível ou cancelado: cai no download
    }
    await downloadFile("/backup/export", `${filename}.json`);
  };

  const importJson = useMutation({
    mutationFn: async (file: File) => {
      const text = await file.text();
      const payload = JSON.parse(text) as Record<string, unknown>;
      return api<{ imported: Record<string, number> }>("/backup/import", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    },
    onSuccess: (result) => {
      const total = Object.values(result.imported).reduce((acc, value) => acc + value, 0);
      setMessage(`${total} registros importados do JSON.`);
      setError("");
      invalidateAll();
    },
    onError: (err: Error) => {
      setError(`Falha ao importar JSON: ${err.message}`);
      setMessage("");
    }
  });

  const previewExcel = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<{ items: PreviewItem[]; warnings: string[] }>("/backup/excel/preview", {
        method: "POST",
        body: form
      });
    },
    onSuccess: (result) => {
      setPreview(result.items);
      setWarnings(result.warnings);
      setError("");
    },
    onError: (err: Error) => setError(`Falha ao ler a planilha: ${err.message}`)
  });

  const importExcel = useMutation({
    mutationFn: (items: PreviewItem[]) =>
      api<{ imported: number; skipped: number }>("/backup/import/transactions", {
        method: "POST",
        body: JSON.stringify({ items, mode: "merge" })
      }),
    onSuccess: (result) => {
      setMessage(`${result.imported} transações importadas (${result.skipped} duplicadas ignoradas).`);
      setPreview(null);
      invalidateAll();
    },
    onError: (err: Error) => setError(`Falha ao importar: ${err.message}`)
  });

  const deleteData = useMutation({
    mutationFn: () => api("/account/data", { method: "DELETE" }),
    onSuccess: () => {
      outbox.clear();
      setDanger(null);
      setConfirmation("");
      setMessage("Todos os dados financeiros foram apagados.");
      invalidateAll();
    },
    onError: (err: Error) => setError(`Falha ao apagar os dados: ${err.message}`)
  });

  const deleteAccount = useMutation({
    mutationFn: () => api("/account", { method: "DELETE" }),
    onSuccess: () => {
      outbox.clear();
      window.location.href = "/";
    },
    onError: (err: Error) => setError(`Falha ao apagar a conta: ${err.message}`)
  });

  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSuccess: () => {
      outbox.clear();
      window.location.href = "/";
    }
  });

  const addCategory = useMutation({    mutationFn: (name: string) =>
      api("/categories", { method: "POST", body: JSON.stringify({ name }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setMessage("Categoria criada.");
    },
    onError: (err: Error) => setError(err.message)
  });

  const removeCategory = useMutation({
    mutationFn: (id: string) => api(`/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Configurações</h1>
          <p className="muted">Conta, aparência, backup e privacidade.</p>
        </div>
      </div>

      {message && <div className="card success" role="status">{message}</div>}
      {error && <div className="card error" role="alert">{error}</div>}

      <section className="card">
        <header className="card-head"><h2>Conta</h2></header>
        {user.kind === "google" ? (
          <div className="stack">
            <p>
              Conectado com <strong>{user.email}</strong>. Sessão dura 7 dias de inatividade, com limite de 30 dias.
            </p>
            <div>
              <button type="button" className="btn ghost" onClick={() => logout.mutate()}>
                Sair desta sessão
              </button>
            </div>
          </div>
        ) : (
          <div className="stack">
            <p className="muted">
              Você está em uma sessão anônima. Os dados ficam ligados a este navegador.
              Limpar cookies ou trocar de aparelho perde o acesso. Conecte o Google para manter a conta.
            </p>
            <div>
              <a className="btn primary" href="/api/v1/auth/google?mode=link">Conectar com Google</a>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <header className="card-head"><h2>Aparência</h2></header>
        <div className="segmented" role="radiogroup" aria-label="Tema">
          {(["light", "dark", "auto"] as ThemeChoice[]).map((option) => {
            const Icon = option === "light" ? Sun : option === "dark" ? Moon : Monitor;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={choice === option}
                className={choice === option ? "seg active" : "seg"}
                onClick={() => setChoice(option)}
              >
                <Icon aria-hidden="true" />
                {option === "light" ? "Claro" : option === "dark" ? "Escuro" : "Automático"}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <header className="card-head"><h2>Categorias</h2></header>
        <div className="chip-list">
          {categories.data?.items.map((category) => (
            <span className="chip" key={category.id}>
              {category.name}
              <button type="button" className="chip-x" aria-label={`Remover ${category.name}`}
                onClick={() => setConfirmCategory(category)}>
                <X aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const name = String(data.get("name") ?? "").trim();
            if (name) {
              addCategory.mutate(name);
              event.currentTarget.reset();
            }
          }}
        >
          <input name="name" type="text" placeholder="Nova categoria" maxLength={60} required />
          <button type="submit" className="btn small">Adicionar</button>
        </form>
      </section>

      <section className="card">
        <header className="card-head"><h2>Backup e importação</h2></header>
        <div className="stack">
          <div className="button-row">
            <button type="button" className="btn"
              onClick={() => downloadFile("/backup/export", `minhas-financas-${new Date().toISOString().slice(0, 10)}.json`)}>
              Exportar JSON
            </button>
            <button type="button" className="btn" onClick={shareBackup}>
              Compartilhar JSON
            </button>
            <button type="button" className="btn"
              onClick={() => downloadFile("/backup/export.xlsx", `minhas-financas-${new Date().toISOString().slice(0, 10)}.xlsx`)}>
              Exportar Excel
            </button>
          </div>
          <div className="button-row">
            <label className="btn ghost file-btn">
              Importar JSON
              <input type="file" accept="application/json,.json" className="file-input"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) importJson.mutate(file);
                  event.target.value = "";
                }} />
            </label>
            <label className="btn ghost file-btn">
              Converter Excel
              <input type="file" accept=".xlsx" className="file-input"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) previewExcel.mutate(file);
                  event.target.value = "";
                }} />
            </label>
          </div>
          <p className="muted small">
            JSON restaura o backup. Excel lê a planilha, mostra a prévia e importa como transações.
            Importação nunca apaga dados existentes.
          </p>
        </div>
      </section>

      <section className="card">
        <header className="card-head"><h2>Instalar como app</h2></header>
        <p className="muted">
          Android/Chrome: menu do navegador → “Instalar aplicativo”.
          iPhone/iPad (Safari): botão Compartilhar → “Adicionar à Tela de Início”.
          Desktop (Chrome/Edge): ícone de instalação na barra de endereço.
        </p>
      </section>

      <section className="card">
        <header className="card-head"><h2>Como funciona</h2></header>
        <ul className="help-list">
          <li>
            <strong>Sessão anônima.</strong> Os dados ficam neste navegador. Limpar cookies ou trocar
            de aparelho perde o acesso; conecte o Google para manter a conta.
          </li>
          <li>
            <strong>Dívidas a pagar e a receber.</strong> Em “A pagar” você registra o que deve;
            em “A receber”, o que alguém deve a você. Cada pagamento parcial reduz o restante.
          </li>
          <li>
            <strong>Parcelas.</strong> Compras no crédito podem ser divididas; cada parcela entra
            no mês da fatura.
          </li>
          <li>
            <strong>Backup.</strong> Exporte o JSON antes de trocar de aparelho. A importação
            nunca apaga dados existentes.
          </li>
          <li>
            <strong>Atalhos.</strong> <kbd>n</kbd> abre uma nova transação. Em Transações,{" "}
            <kbd>/</kbd> foca a busca.
          </li>
        </ul>
      </section>

      <section className="card">
        <header className="card-head"><h2>Privacidade</h2></header>
        <p className="muted">
          <Link className="link" to="/termos">Termos de Uso</Link> ·{" "}
          <Link className="link" to="/privacidade">Política de privacidade e LGPD</Link>
          {user.lgpdContact ? ` · contato: ${user.lgpdContact}` : ""}
        </p>
      </section>

      <section className="card danger-zone">
        <header className="card-head"><h2>Zona de perigo</h2></header>
        <div className="stack">
          <button type="button" className="btn danger" onClick={() => { setConfirmation(""); setDanger("data"); }}>
            Apagar todos os dados
          </button>
          <button type="button" className="btn danger ghost" onClick={() => { setConfirmation(""); setDanger("account"); }}>
            Apagar conta e dados
          </button>
        </div>
      </section>

      {preview && (
        <Modal title="Prévia da planilha" onClose={() => setPreview(null)}>
          <p className="muted">{preview.length} transações encontradas.</p>
          {warnings.length > 0 && (
            <ul className="warn-list">
              {warnings.slice(0, 8).map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          )}
          <ul className="list preview-list">
            {preview.slice(0, 12).map((item, index) => (
              <li className="row" key={index}>
                <div className="row-main">
                  <span className="row-title">{item.description}</span>
                  <span className="muted small">{item.date} · {item.categoryName ?? "Sem categoria"}</span>
                </div>
                <span className={item.type === "income" ? "amount income" : "amount expense"}>
                  {(item.amountCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </span>
              </li>
            ))}
          </ul>
          <div className="form-actions">
            <button type="button" className="btn ghost" onClick={() => setPreview(null)}>Cancelar</button>
            <button type="button" className="btn primary" disabled={importExcel.isPending}
              onClick={() => importExcel.mutate(preview)}>
              Importar {preview.length}
            </button>
          </div>
        </Modal>
      )}

      {danger && (
        <Modal
          title={danger === "data" ? "Apagar todos os dados" : "Apagar conta e dados"}
          onClose={() => setDanger(null)}
        >
          <div className="stack">
            <p>
              Esta ação é irreversível. Digite <strong>APAGAR</strong> para confirmar.
            </p>
            <input type="text" value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
              aria-label="Confirmação" />
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setDanger(null)}>Cancelar</button>
              <button
                type="button"
                className="btn danger"
                disabled={confirmation !== "APAGAR"}
                onClick={() => (danger === "data" ? deleteData.mutate() : deleteAccount.mutate())}
              >
                Confirmar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {confirmCategory && (
        <ConfirmDialog
          title="Remover categoria"
          message={`Remover “${confirmCategory.name}”? As transações ficam sem categoria.`}
          confirmLabel="Remover"
          pending={removeCategory.isPending}
          onClose={() => setConfirmCategory(null)}
          onConfirm={() => {
            removeCategory.mutate(confirmCategory.id);
            setConfirmCategory(null);
          }}
        />
      )}
    </div>
  );
}
