# Diagnóstico do erro Firebase Auth: auth/unauthorized-domain

A captura mostra `Firebase: Error (auth/unauthorized-domain)` ao conectar o Google Agenda.

## Causa identificada
O Firebase Authentication está recusando a origem (hostname) em que o sistema está aberto. O código do repositório já traduz esse erro, mas não consegue autorizar domínios por conta própria. A lista de domínios autorizados é uma configuração do projeto Firebase, não uma configuração versionada no GitHub.

A configuração Firebase do app aponta para o projeto `gen-lang-client-0632247840` e usa o domínio de autenticação `gen-lang-client-0632247840.firebaseapp.com`.

## Correção obrigatória no Firebase Console
1. Abra https://console.firebase.google.com/project/gen-lang-client-0632247840/authentication/settings
2. Entre em **Authentication → Settings → Authorized domains**.
3. Adicione o hostname exato usado para abrir o sistema, sem protocolo, caminho ou barra final. Exemplos:
   - `sttudio.vercel.app` (somente se esse for o domínio efetivo do deployment)
   - o domínio personalizado efetivamente utilizado
   - o domínio de preview do Vercel, caso esteja testando por uma URL de preview (cada hostname precisa ser autorizado).
4. Mantenha `localhost` para desenvolvimento local.
5. Salve e tente conectar novamente.

Não adicione curingas nem domínios que não controla. Em ambientes Vercel com URLs de preview variáveis, prefira testar pela URL de produção estável ou autorizar os hostnames de preview necessários.

## Conferência adicional
- Firebase Console → Authentication → Sign-in method: confirme que **Google** está habilitado.
- Google Cloud Console do mesmo projeto: confirme que a **Google Calendar API** está habilitada.
- OAuth consent screen / OAuth client: confira se o app e os domínios autorizados estão consistentes com o domínio utilizado.

## Sobre o código
O fluxo em `src/utils/googleCalendar.js` já usa Firebase Auth com `GoogleAuthProvider`, solicita o escopo `calendar.events.readonly` e trata explicitamente `auth/unauthorized-domain`. Não há alteração JavaScript capaz de substituir a autorização da origem no Firebase Console.

## Verificação após a configuração
Abra o sistema pelo hostname autorizado, atualize a página e clique em **Conectar Google Agenda**. Se o erro persistir, registre a URL completa da aplicação (pode ocultar parâmetros) e confira se o hostname dela foi cadastrado exatamente em Authorized domains.

## Segurança
Não compartilhe chaves privadas, tokens OAuth ou segredos. A chave `apiKey` do Firebase que aparece na configuração web não substitui regras de autorização e deve ter restrições apropriadas no Google Cloud.
