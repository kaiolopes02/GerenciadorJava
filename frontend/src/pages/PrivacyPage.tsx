import { Link } from "react-router-dom";

export function PrivacyPage() {
  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Privacidade e LGPD</h1>
          <p className="muted">Última atualização: novembro de 2026.</p>
        </div>
        <Link className="btn ghost" to="/configuracoes">Voltar</Link>
      </div>

      <article className="card prose">
        <h2>Quais dados são tratados</h2>
        <p>
          Descrição, valor, data, categoria, forma de pagamento e observações das suas transações;
          objetivos, depósitos, dívidas e pagamentos. Em sessão anônima, não há nome, e-mail ou telefone.
          Ao conectar o Google, recebemos apenas identificador da conta, nome, e-mail e foto pública.
        </p>

        <h2>Finalidade</h2>
        <p>
          Os dados são usados exclusivamente para exibir e calcular o seu controle financeiro.
          Não há venda, compartilhamento com anunciantes, nem uso para treinar modelos.
        </p>

        <h2>Base legal</h2>
        <p>
          Execução de contrato e consentimento (art. 7º, I e V, da LGPD). Você pode revogar o
          consentimento apagando os dados a qualquer momento.
        </p>

        <h2>Onde ficam armazenados</h2>
        <p>
          No Google Cloud Firestore, região <code>southamerica-east1</code> (São Paulo). O acesso
          é feito apenas pelo servidor da aplicação com credencial privada. O banco nega qualquer
          leitura ou escrita direta de navegadores.
        </p>

        <h2>Segurança</h2>
        <p>
          Sessão em cookie HttpOnly, SameSite=Strict e Secure em produção; token CSRF; limite de
          requisições; isolamento por dono em todas as consultas; valores monetários em centavos
          inteiros; nenhum segredo no navegador.
        </p>

        <h2>Retenção</h2>
        <p>
          Contas anônimas sem acesso por 90 dias são apagadas automaticamente, junto com os dados.
          Contas Google permanecem até você pedir a exclusão.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Acesso, correção, portabilidade (exportação JSON/Excel), eliminação e informação sobre
          compartilhamento. Use “Configurações → Backup” para exportar e “Zona de perigo” para apagar.
        </p>

        <h2>Contato do controlador</h2>
        <p>
          <a href="mailto:kaiolopes2003@gmail.com">kaiolopes2003@gmail.com</a>
        </p>

        <h2>Cookies</h2>
        <p>
          Usamos apenas um cookie essencial de sessão e um cookie temporário do fluxo de login Google.
          Não há cookies de publicidade, rastreamento ou análise de terceiros.
        </p>
      </article>
    </div>
  );
}
