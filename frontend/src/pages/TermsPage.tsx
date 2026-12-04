import { Link } from "react-router-dom";

const CONTACT = "kaiolopes2003@gmail.com";
const VERSION = "2026-12-04";

export function TermsPage() {
  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Termos de Uso</h1>
          <p className="muted">Versão {VERSION}. Última atualização: dezembro de 2026.</p>
        </div>
        <Link className="btn ghost" to="/configuracoes">Voltar</Link>
      </div>

      <article className="card prose">
        <h2>Aceite</h2>
        <p>
          Ao marcar a caixa e clicar em “Aceitar e continuar”, você declara que leu e aceita estes
          Termos de Uso e a Política de Privacidade. Sem o aceite, o app não trata dados financeiros.
        </p>

        <h2>O que é o serviço</h2>
        <p>
          O Minhas Finanças é uma ferramenta de controle financeiro pessoal. Você registra
          transações, metas e dívidas, e o app calcula resumos e saldos. O serviço não é banco,
          corretora, consultoria financeira, contábil ou jurídica, e não substitui profissionais
          habilitados.
        </p>

        <h2>Sessão e conta</h2>
        <p>
          A sessão anônima fica vinculada a um cookie neste navegador. Limpar cookies, trocar de
          aparelho ou perder o acesso pode impedir a recuperação dos dados. Conectar o Google é
          opcional e serve para manter a conta. Você é responsável por proteger o acesso ao seu
          aparelho e à sua conta Google.
        </p>

        <h2>Uso permitido</h2>
        <p>
          Você concorda em usar o serviço apenas para fins pessoais e lícitos. É proibido tentar
          acessar dados de outras pessoas, burlar limites de segurança, automatizar a criação de
          contas, enviar código malicioso ou usar o app para fraude.
        </p>

        <h2>Seus dados e responsabilidade</h2>
        <p>
          Os dados que você informa são de sua responsabilidade. Se escrever dados de terceiros,
          você declara ter base legal para isso. Faça backup com regularidade pela tela de
          Configurações. O serviço não garante recuperação de dados perdidos por limpeza de
          cookies, falha do aparelho ou exclusão solicitada por você.
        </p>

        <h2>Disponibilidade</h2>
        <p>
          O serviço é oferecido no estado em que se encontra, sem garantia de disponibilidade
          contínua. A hospedagem gratuita pode hibernar e a primeira abertura pode demorar.
          Manutenções, falhas de terceiros e mudanças no serviço podem ocorrer.
        </p>

        <h2>Propriedade intelectual</h2>
        <p>
          A marca, o código, o layout e os textos do app pertencem ao responsável pelo Minhas
          Finanças. Os dados que você registra continuam seus.
        </p>

        <h2>Privacidade</h2>
        <p>
          O tratamento de dados segue a <Link to="/privacidade">Política de Privacidade</Link> e a
          LGPD. O contato do controlador e encarregado é{" "}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>

        <h2>Encerramento</h2>
        <p>
          Você pode sair ou apagar a conta e os dados a qualquer momento em Configurações. Podemos
          encerrar o serviço ou bloquear o acesso em caso de uso abusivo, fraude ou violação destes
          termos.
        </p>

        <h2>Limitação de responsabilidade</h2>
        <p>
          Na máxima extensão permitida pela lei, o responsável pelo app não responde por decisões
          financeiras tomadas com base nos cálculos, por lucros cessantes ou por danos indiretos.
          Nada nestes termos afasta direitos do consumidor previstos em lei.
        </p>

        <h2>Mudanças</h2>
        <p>
          Estes termos podem mudar. A versão e a data serão atualizadas e o app pedirá novo aceite
          antes de continuar o tratamento. A versão atual é {VERSION}.
        </p>
      </article>
    </div>
  );
}
