import { Link } from "react-router-dom";

const CONTACT = "kaiolopes2003@gmail.com";
const VERSION = "2026-12-04";

export function PrivacyPage() {
  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Privacidade e LGPD</h1>
          <p className="muted">Versão {VERSION}. Última atualização: dezembro de 2026.</p>
        </div>
        <Link className="btn ghost" to="/configuracoes">Voltar</Link>
      </div>

      <article className="card prose">
        <h2>Controlador e contato</h2>
        <p>
          O controlador dos dados é o responsável pelo Minhas Finanças. Contato do controlador e
          encarregado de dados (DPO): <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>

        <h2>Quais dados são tratados</h2>
        <p>
          Descrição, valor, data, categoria, forma de pagamento e observações das suas transações;
          objetivos, depósitos, dívidas e pagamentos. Também tratamos dados técnicos necessários:
          identificador de sessão, data e hora de acesso e endereço IP usado no controle de abuso.
          Em sessão anônima, não há nome, e-mail ou telefone. Ao conectar o Google, recebemos apenas
          identificador da conta, nome, e-mail e foto pública.
        </p>
        <p>
          Você pode escrever nomes de terceiros nas descrições ou observações. Nesse caso, você é
          responsável por ter base legal para informar esses dados.
        </p>

        <h2>Finalidade e base legal</h2>
        <p>
          Os dados são usados exclusivamente para exibir, calcular e guardar o seu controle
          financeiro, para autenticar a sessão e para proteger o serviço contra abuso e fraude.
          As bases legais são o seu consentimento (art. 7º, I, da LGPD) para o tratamento dos dados
          financeiros, a execução do contrato de uso do serviço (art. 7º, V) e o legítimo interesse
          (art. 7º, IX) para segurança, prevenção a fraude e melhoria técnica.
        </p>
        <p>
          Não há venda, compartilhamento com anunciantes, uso para publicidade comportamental nem
          uso para treinar modelos de inteligência artificial.
        </p>

        <h2>Cookies e armazenamento local</h2>
        <ul>
          <li>
            <code>fin-session</code> ou <code>__Host-session</code>: cookie essencial de sessão
            (HttpOnly, SameSite=Strict; Secure em produção). Dura até 7 dias de inatividade e no
            máximo 30 dias.
          </li>
          <li>
            <code>oauth_state</code>: cookie temporário do fluxo de login Google, com duração de
            10 minutos.
          </li>
          <li>
            <code>mf-theme</code>: preferência de tema claro/escuro salva no <code>localStorage</code>.
          </li>
          <li>
            <code>mf-outbox-v1</code>: fila local de transações criadas offline, no{" "}
            <code>localStorage</code>, até serem enviadas ou apagadas.
          </li>
        </ul>
        <p>Não há cookies de publicidade, rastreamento ou análise de terceiros.</p>

        <h2>Compartilhamento e operadores</h2>
        <p>
          Usamos o Google Cloud Firestore para armazenar os dados, o Render para hospedar a
          aplicação e o Google Identity para o login opcional. Esses fornecedores tratam dados
          apenas para prestar o serviço, conforme os contratos e políticas deles. Nenhum dado é
          vendido.
        </p>

        <h2>Transferência internacional</h2>
        <p>
          O banco fica na região <code>southamerica-east1</code> (São Paulo). A hospedagem e o login
          Google podem processar dados técnicos fora do Brasil. A transferência segue as cláusulas
          contratuais e os termos dos fornecedores, com o objetivo de executar o serviço que você
          pediu.
        </p>

        <h2>Retenção</h2>
        <p>
          Contas anônimas sem acesso por 90 dias são apagadas automaticamente, junto com os dados.
          Contas Google permanecem até você pedir a exclusão. Sessões expiram em até 7 dias de
          inatividade ou 30 dias no total; códigos de login duram 10 minutos; a fila offline fica
          no aparelho até o envio ou até você apagar os dados.
        </p>

        <h2>Segurança</h2>
        <p>
          Sessão em cookie HttpOnly, SameSite=Strict e Secure em produção; token CSRF; limite de
          requisições; isolamento por dono em todas as consultas; valores monetários em centavos
          inteiros; nenhum segredo no navegador. Em caso de incidente relevante, os titulares e a
          ANPD serão comunicados conforme a LGPD.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Você pode pedir confirmação de tratamento, acesso, correção, anonimização, bloqueio,
          eliminação, portabilidade, informação sobre compartilhamento e revogação do consentimento.
          Use “Configurações → Backup” para exportar, “Zona de perigo” para apagar ou escreva para{" "}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Respondemos em até 15 dias.
        </p>
        <p>
          Para revogar o consentimento sem apagar tudo, escreva para o contato acima. A revogação
          interrompe o tratamento e pode impedir o uso do serviço. Você também pode reclamar à
          Autoridade Nacional de Proteção de Dados (ANPD).
        </p>

        <h2>Crianças e adolescentes</h2>
        <p>
          O serviço é destinado a maiores de 18 anos. Menores só podem usar com autorização e
          acompanhamento do responsável legal. Não coletamos dados de crianças de forma consciente.
        </p>

        <h2>Mudanças nesta política</h2>
        <p>
          Quando esta política mudar, a versão e a data serão atualizadas e o app pedirá novo
          aceite antes de continuar o tratamento. A versão atual é {VERSION}.
        </p>
      </article>
    </div>
  );
}
