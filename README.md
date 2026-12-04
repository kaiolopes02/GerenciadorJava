# Minhas Finanças

Gerenciador financeiro pessoal: transações, resumo mensal com gráfico de rosca, objetivos com depósitos, dívidas a pagar/receber com pagamentos parciais, importação/exportação de planilha, backup JSON e instalação como PWA.

- **Backend:** Java 21, Spring Boot 3.3, Firestore via Admin SDK, Excel com Apache POI.
- **Frontend:** React 18, TypeScript, Vite 5, TanStack Query, PWA (Workbox).
- **Autenticação:** sessão anônima ou Google OAuth. Cookie `HttpOnly`, `SameSite=Strict`, CSRF por HMAC, limite de requisições.
- **Deploy:** um único serviço no Render (o Spring Boot serve a API `/api/v1` e o SPA no mesmo domínio).

O navegador nunca fala com Firebase/Google diretamente e nenhuma chave fica no frontend. Toda leitura e escrita passa pela API Java, que isola cada registro pelo `ownerId` da sessão.

## Estrutura

```
src/main/java/com/minhasfinancas/
  auth/         sessão, CSRF, OAuth Google, mesclagem de contas
  security/     filtro único de sessão, origem, CSRF, rate limit, headers
  transactions/ lançamentos, parcelas, resumo e categorias do gráfico
  goals/        objetivos e depósitos
  debts/        dívidas e pagamentos parciais
  backup/       JSON, XLSX (exportar, prévia, importar)
  account/      apagar dados / apagar conta
  jobs/         expurgo de contas anônimas (LGPD)
  store/        Store + FirestoreStore + InMemoryStore
frontend/       SPA React/TS/PWA (src, e2e Playwright)
loadtest/       simulação Gatling (módulo Maven separado)
firestore.rules regras deny-all (Admin SDK ignora, navegador é negado)
render.yaml     blueprint do serviço no Render
Dockerfile      build em 3 estágios: Node → Maven → JRE
```

## Rodar localmente

Pré-requisitos: Java 21, Node 20+ (testado com Node 24), Maven Wrapper já incluído (`mvnw`), Docker opcional.

### 1. Backend em modo memória (mais rápido, sem credencial)

```powershell
$env:APP_STORE = "memory"
.\mvnw.cmd spring-boot:run
```

A API sobe em `http://localhost:8080`. Sem banco externo: os dados somem ao reiniciar (bom para testar a interface).

### 2. Backend com Firestore real

Coloque a credencial em `secrets/firebase-service-account.local.json` (nunca versionar) e rode:

```powershell
$env:APP_STORE = "firestore"
$env:FIREBASE_PROJECT_ID = "gerenciadorjava-financas"
.\mvnw.cmd spring-boot:run
```

### 3. Frontend em modo desenvolvimento (hot reload)

```powershell
cd frontend
npm install
npm run dev
```

Abre em `http://localhost:5173`; o Vite faz proxy de `/api` para `localhost:8080`.

Para o modo "um único servidor" (igual produção), gere o SPA e rode o jar:

```powershell
cd frontend
npm run build
cd ..
.\mvnw.cmd -DskipTests package
java -jar target/minhas-financas.jar
```

### 4. Firestore Emulator (opcional, sem nuvem)

```powershell
firebase emulators:start --only firestore --project demo-minhas-financas
```

O emulador usa a porta `8090` (configurada em `firebase.json`). Em outro terminal:

```powershell
$env:APP_STORE = "firestore"
$env:FIREBASE_PROJECT_ID = "demo-minhas-financas"
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8090"
.\mvnw.cmd spring-boot:run
```

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `8080` | Porta HTTP |
| `SPRING_PROFILES_ACTIVE` | — | `prod` ativa cookie `__Host-session`, Secure, proxy |
| `APP_STORE` | `firestore` | `memory` para testes/E2E/carga |
| `FIREBASE_PROJECT_ID` | `gerenciadorjava-financas` | Projeto Firestore |
| `FIREBASE_SERVICE_ACCOUNT_B64` | — | Credencial Admin SDK em base64 (produção) |
| `FIREBASE_SERVICE_ACCOUNT_FILE` | `./secrets/firebase-service-account.local.json` | Alternativa local |
| `FIRESTORE_EMULATOR_HOST` | — | Liga o Admin SDK ao emulador |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | — | OAuth. Sem elas, `/auth/google` responde 503 |
| `PUBLIC_BASE_URL` | `http://localhost:8080` | Base dos redirecionamentos OAuth |
| `ALLOWED_ORIGINS` | `http://localhost:8080,http://localhost:5173` | Origens aceitas em escrita |
| `SESSION_SECRET` | — | Chave HMAC do token CSRF (32+ caracteres) |
| `COOKIE_NAME` / `COOKIE_SECURE` | `fin-session` / `false` | Nome e flag Secure do cookie |
| `ANON_RETENTION_DAYS` | `90` | Expurgo de contas anônimas inativas |
| `RATE_LIMIT_ANON_HOUR` / `_DAY` | `5` / `20` | Criação de sessão anônima por IP |
| `RATE_LIMIT_WRITE_MINUTE` | `240` | Escritas por sessão por minuto |
| `LGPD_CONTACT` | `kaiolopes2003@gmail.com` | Contato exibido na política |
| `TERMS_VERSION` / `PRIVACY_VERSION` | `2026-12-04` | Versões exigidas no aceite de primeiro uso |

## Segurança

- Sessão opaca de 256 bits; só o SHA-256 é gravado em `sessions/{hash}`. Nada de JWT no navegador.
- Cookie `HttpOnly`, `SameSite=Strict`, `Path=/` e `Secure` em produção (`__Host-`).
- CSRF: `Origin`/`Referer` conferidos **e** `X-CSRF-Token` HMAC ligado à sessão. Único POST isento: `POST /auth/anonymous` (não existe sessão ainda), protegido por rate limit.
- OAuth: `state` em cookie separado (`SameSite=Lax`, `HttpOnly`, 10 min, escopo do callback); a sessão continua `Strict`.
- Mesclagem de conta Google com dados anônimos exige digitar `MESCLAR`; o ticket fica no servidor por 5 minutos.
- Toda consulta filtra por `ownerId` da sessão. ID de outro usuário retorna 404, nunca 403 (não vaza existência).
- Valores em centavos inteiros. Datas `yyyy-MM-dd`, mês `yyyy-MM`, parcelas de 1 a 48.
- `firestore.rules` é deny-all: navegador não lê nem escreve; apenas o Admin SDK no servidor.
- Cabeçalhos: CSP (`script-src 'self'`, `frame-ancestors 'none'`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Logs não registram corpo, tokens, e-mail completo nem valores financeiros.

## Testes

### Backend (38 testes)

```powershell
.\mvnw.cmd test
```

Cobre: cookie endurecido, sessão obrigatória, CSRF ausente/estrangeiro/trocado, Origin inválido, logout, IDOR em transações/metas/dívidas, resumo em centavos, filtro de mês, filtro combinado tipo+categoria, parcelas, validação, CRUD, depósitos, pagamentos parciais e quitação, dívidas por aba, exportar→prévia Excel, exportar→importar JSON, importação idempotente, apagar dados/conta, rate limit (anônimo e escrita), retenção LGPD, OAuth com primeira migração e mesclagem, caminho inexistente responde 404.

### Frontend

```powershell
cd frontend
npm run typecheck
npm run build
```

### E2E (Playwright, 19 cenários × 4 perfis = 76 testes)

```powershell
cd frontend
npx playwright test
```

Perfis: Chromium, Firefox, WebKit e iPhone 13 (mobile). O `playwright.config.ts` sobe o jar com `APP_STORE=memory` e limites de rate elevados; se já houver servidor em `localhost:8080`, ele reutiliza. Use `E2E_PORT` quando a 8080 estiver ocupada:

```powershell
$env:E2E_PORT = "8092"
npx playwright test
```

No `npm run dev`, o proxy da API aponta para `localhost:8080`. Para outra porta use `VITE_API_PROXY` e libere a origem no backend:

```powershell
$env:VITE_API_PROXY = "http://127.0.0.1:8092"
$env:ALLOWED_ORIGINS = "http://localhost:5173"
```

Ícones do PWA: `python scripts/build-mark.py` gera os SVGs da marca a partir da fonte, e `npm run icons` rasteriza os PNGs.

Resultado da última execução: **73 aprovados, 3 ignorados** (o cenário de barra inferior só roda no perfil mobile).

### Carga (Gatling)

```powershell
# terminal 1: aplicação
$env:APP_STORE = "memory"
$env:RATE_LIMIT_ANON_HOUR = "1000000"
$env:RATE_LIMIT_ANON_DAY = "10000000"
$env:RATE_LIMIT_WRITE_MINUTE = "1000000"
java -Xmx512m -jar target/minhas-financas.jar

# terminal 2
cd loadtest
..\mvnw.cmd -B gatling:test "-Dusers=100" "-Dramp=30" "-Dhold=60" "-Dgatling.noReports=true"
..\mvnw.cmd -B gatling:test "-Dusers=1000" "-Dramp=60" "-Dhold=60" "-Dgatling.noReports=true"
```

Cenário por usuário virtual: cria sessão, obtém CSRF, e em laço cria transação, lê resumo, lê lista e apaga a transação.

| Carga | Requisições | Falhas | p95 | p99 | Média | RPS |
|---|---|---|---|---|---|---|
| 100 VUs | 1.033.697 | 0 | 24 ms | 39 ms | 7 ms | 11.359 |
| 1.000 VUs | 581.075 | 0 | 417 ms | 525 ms | 155 ms | 4.802 |

Medido em máquina local (loopback), store em memória, heap de 512 MB, sem CPU limitada. Não representa o plano Free do Render (0,1 CPU, spin-down de 15 min, cold start ~50 s). Nenhuma resposta 5xx em nenhuma das duas execuções.

## Docker

```powershell
docker build -t minhas-financas:local .
docker run --rm -p 8080:8080 `
  -e APP_STORE=firestore `
  -e FIREBASE_PROJECT_ID=demo-minhas-financas `
  -e FIRESTORE_EMULATOR_HOST=host.docker.internal:8090 `
  -e COOKIE_SECURE=false `
  -e SESSION_SECRET=dev-secret-com-32-caracteres-ok `
  minhas-financas:local
```

O build roda `npm ci` + `vite build`, copia o SPA para `src/main/resources/static`, empacota com Maven e entrega um JRE glibc sem privilégios. Alpine não serve: a lib nativa do grpc-netty (tcnative) usada pelo Firestore causa SIGSEGV em musl no CPU do Render.

## Deploy no Render

Repositório: `https://github.com/kaiolopes02/GerenciadorJava`. Serviço já criado via API:

- URL: `https://minhas-financas-r4ha.onrender.com`
- Painel: `https://dashboard.render.com/web/srv-dc4u52mi0phs73bl87rg`
- Saúde: `https://minhas-financas-r4ha.onrender.com/api/v1/health`

O subdomínio ganhou o sufixo `r4ha` porque `minhas-financas.onrender.com` já existe. Por isso o redirect OAuth de produção precisa ser cadastrado no Google Cloud com a URL real:

1. Google Cloud Console → APIs e serviços → Credenciais → o cliente OAuth do projeto → **URIs de redirecionamento autorizados**:
   - `http://localhost:8080/api/v1/auth/google/callback`
   - `https://minhas-financas-r4ha.onrender.com/api/v1/auth/google/callback`
2. Publique o app OAuth (modo "Em produção") para permitir login real.
3. Variáveis de ambiente do serviço: `SPRING_PROFILES_ACTIVE=prod`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_B64`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_BASE_URL`, `ALLOWED_ORIGINS`, `SESSION_SECRET`, `ANON_RETENTION_DAYS=90`.
4. Confira `https://minhas-financas-r4ha.onrender.com/api/v1/health`.

## Limitações conhecidas

- Plano Free do Render hiberna após 15 min de inatividade: a primeira visita pode levar ~50 s (a interface mostra "Acordando o servidor…").
- Firestore em `southamerica-east1`; latência de ida e volta depende da região do Render (us-east).
- Rate limit em memória por instância: se o serviço escalar para mais de uma instância, cada uma tem seu próprio contador.
- Sessão anônima depende do cookie: limpar cookies perde o acesso, por isso a tela de Configurações incentiva conectar o Google.

## Privacidade (LGPD)

- Aceite no primeiro uso: o app bloqueia os dados até o usuário aceitar Termos (`/termos`) e Política (`/privacidade`).
- O aceite fica no documento do usuário com versão dos termos, versão da política e data; mudar a versão exige novo aceite.
- Enquanto não houver aceite, a API responde `403 consent_required` para leitura e escrita de dados financeiros.
- Dados exibidos: transações, objetivos, depósitos, dívidas e pagamentos. Nenhum dado de cartão.
- Finalidade exclusiva de controle financeiro pessoal; sem anúncios, venda ou treino de modelos.
- Direitos: acesso, correção, portabilidade (JSON/Excel, incluindo o perfil), eliminação (Configurações → Zona de perigo) e contato do controlador na política.
- Excluir dados, excluir conta ou sair limpa a fila offline (`mf-outbox-v1`) do aparelho.
- Retenção: contas anônimas sem acesso por 90 dias são apagadas junto com todos os documentos.
