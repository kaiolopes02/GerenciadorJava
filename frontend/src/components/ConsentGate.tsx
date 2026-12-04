import { useState } from "react";
import { Link } from "react-router-dom";
import type { User } from "../api";
import { api } from "../api";
import { outbox } from "../offline";

interface Props {
  user: User;
  onAccepted: (user: User) => void;
  onDeclined: () => void;
}

export function ConsentGate({ user, onAccepted, onDeclined }: Props) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const firstUse = !user.consentAt;

  const accept = async () => {
    setBusy(true);
    setError("");
    try {
      const updated = await api<User>("/auth/consent", {
        method: "POST",
        body: JSON.stringify({
          termsVersion: user.termsVersion,
          privacyVersion: user.privacyVersion
        })
      });
      onAccepted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao registrar o aceite.");
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setBusy(true);
    setError("");
    outbox.clear();
    try {
      // Primeiro uso: apaga a sessão anônima e o cookie. Versão nova: apenas sai.
      await api(firstUse ? "/account" : "/auth/logout", {
        method: firstUse ? "DELETE" : "POST"
      });
    } catch {
      // A sessão pode já ter expirado; o usuário segue para a tela de recusa.
    }
    onDeclined();
  };

  return (
    <div className="boot">
      <div className="boot-slot" aria-hidden="true" />
      <section
        className="card boot-ticket consent-ticket"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-title"
      >
        <div className="tape-head">
          <div className="store">
            <h1 id="consent-title">Antes de começar</h1>
            <span>termos e privacidade</span>
          </div>
        </div>

        <div className="stack consent-body">
          <p>
            O Minhas Finanças guarda as transações, metas e dívidas que você registrar para calcular
            o seu controle financeiro. Nada é vendido, compartilhado com anunciantes ou usado para
            treinar modelos.
          </p>
          <p className="muted small">
            Sessão anônima não pede nome nem e-mail. Ao conectar o Google, recebemos apenas
            identificador, nome, e-mail e foto pública.
          </p>

          <label className="consent-check">
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            <span>
              Li e aceito os <Link to="/termos">Termos de Uso</Link> e a{" "}
              <Link to="/privacidade">Política de Privacidade</Link>.
            </span>
          </label>

          {error && <p className="error" role="alert">{error}</p>}

          <button type="button" className="btn primary" disabled={!checked || busy} onClick={accept}>
            {busy ? "Registrando…" : "Aceitar e continuar"}
          </button>
          <button type="button" className="btn ghost" disabled={busy} onClick={decline}>
            {firstUse ? "Recusar e apagar esta sessão" : "Recusar e sair"}
          </button>
        </div>
      </section>
      <p className="boot-foot">
        {user.lgpdContact ? `Contato de privacidade: ${user.lgpdContact}` : "Privacidade e LGPD no app"}
      </p>
    </div>
  );
}
