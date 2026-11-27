# secrets

Credenciais locais. Nada aqui é versionado: o `.gitignore` ignora tudo
nesta pasta, exceto este README.

## Arquivos esperados

- `google-oauth.local.env` — `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`
  do cliente OAuth "Web application" do Google Cloud.
- `firebase-service-account.local.json` — chave JSON da service account
  usada pelo Firebase Admin SDK (Firestore).

## Regras

1. Nunca cole o conteúdo destes arquivos em chat, issue, commit ou log.
2. Em produção, use variáveis de ambiente do Render, não arquivos.
3. Para o Render, o JSON da service account vai em base64:
   `FIREBASE_SERVICE_ACCOUNT_B64=<base64 do json em uma linha>`.
4. Se uma credencial vazar, revogue e gere outra antes de continuar.
5. Esta pasta está dentro do OneDrive. Restrinja o compartilhamento ou
   mova as credenciais para fora de pasta sincronizada.

## Como carregar localmente

PowerShell:

```powershell
Get-Content .\secrets\google-oauth.local.env | ForEach-Object {
  $k, $v = $_ -split '=', 2
  [System.Environment]::SetEnvironmentVariable($k, $v, 'Process')
}
```
