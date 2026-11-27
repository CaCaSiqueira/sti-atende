# Registro de vulnerabilidades (achados) da auditoria AppSec

**Sprint 24.1, 27/11/2026.** Código auditado: branch `sprint-24`. A produção atual (v1.18.0) entra só quando o achado
existe nela também. **Nenhum achado é apagado:** quando for corrigido, aceito ou descartado, a linha recebe a decisão
e a data.

**Severidade** ([plano](../PLANO_SPRINTS_24_1_A_24_5.md) §4):
- **Crítica e Alta:** tratamento obrigatório antes da publicação.
- **Média:** corrigir ou aceitar com prazo (decisão da responsável).
- **Baixa e Informativa:** lista de pendências.

"Confirmado" quer dizer reproduzido com evidência.

## Resumo

| Severidade | Quantos | Achados |
|---|---|---|
| **Crítica** | 1 | A-01 |
| **Alta** | 1 | A-23 (produção atual, fora do código auditado) |
| **Média** | 6 | A-02, A-03, A-04, A-05, A-07, A-10 |
| **Baixa** | 12 | A-06, A-08, A-09, A-11, A-12, A-17, A-18, A-19, A-21, A-22, A-24, A-25 |
| **Informativa** | 4 | A-13, A-14, A-15, A-16 |
| **A confirmar na 24.4** | 1 | A-20 |

**Sem achado de injeção (SQL, comandos, XSS), de vazamento de segredo no Git ou de falha de autorização entre
usuários (BOLA/BFLA)** nos testes feitos. Nenhum teste é infalível: a auditoria rodou no app local, em modo de
demonstração. Os pontos que dependem do login real e da Vercel ficam para o HML (24.4).

## Lista

| # | Achado | Severidade | Situação | Referências | Tratamento proposto | Sprint |
|---|---|---|---|---|---|---|
| A-01 | **Contas de demonstração com senha pública e acesso rápido, inclusive a do perfil STI.** A senha está no código que vai para o navegador (`FormLogin.tsx`, linhas 8 a 27, e no pacote `.next/static`), e a tela de login entra com um clique. Na produção, qualquer visitante pode entrar como STI e então: ver todos os chamados; editar catálogo e base de conhecimento; mudar status; e, com a S24, mexer no bloqueio emergencial da IA | **Crítica** para uso institucional. Hoje é um recurso **intencional da avaliação** (Demoday), com dados fictícios | Confirmado no código e no pacote do navegador; **não testado na produção** (sem login lá) | ASVS V6.3.2, V6.4.1, V8.2.1; API2, API5 | Tirar o acesso rápido e a senha do código do navegador. Contas de demonstração só no HML, com senha própria (`SENHA_DEMO`). Na produção: desativar as contas de demonstração ou trocar a senha, **com autorização** (decisão sua sobre a avaliação) | 24.2 |
| A-02 | **Redirecionamento aberto depois do login.** O parâmetro `voltar` aceita `/\site` e `/<tab>/site`, e o navegador leva a pessoa a outro domínio (`FormLogin.tsx`, `destinoSeguro`) | Média | Confirmado no Chromium (`evidencias/` e relatório §3) | ASVS V3.7.2 | Validar com `new URL(voltar, origem)` e aceitar só a mesma origem, com caminho começando por `/` e sem `\` nem caracteres de controle; teste automatizado | 24.2 |
| A-03 | **Sem autenticação de dois fatores (MFA)**, inclusive no perfil STI, que vê todos os chamados | Média | Confirmado (não existe no código) | ASVS V6.3.3 (Nível 2) | MFA por aplicativo (TOTP) do Supabase, gratuito; no mínimo para a STI. Decisão sua: todos os perfis ou só a STI | 24.2 (decisão) |
| A-04 | **Sessão longa:** cookie de até 400 dias e renovação automática, sem tempo de inatividade, sem duração máxima, sem política documentada e sem o usuário ver as próprias sessões | Média | Confirmado (configuração padrão do `@supabase/ssr`; pendência da S21) | ASVS V7.1.1, V7.1.2, V7.3.1, V7.3.2, V7.4.5, V7.5.2 | Duração máxima e inatividade no próprio app (o proxy confere a hora do último login e encerra a sessão). **Prazos são decisão sua**; recomendo 8 h de duração máxima e 1 h de inatividade, como ponto de partida | 24.2 (decisão) |
| A-05 | **Sem troca de senha nem recuperação de senha no app** (as contas são criadas pela STI) | Média | Confirmado | ASVS V6.2.2, V6.2.3, V6.4.3 | Troca de senha com a senha atual (Supabase) e um processo documentado de recuperação pela STI; ou exceção formal enquanto não houver usuários reais | 24.2 (decisão) |
| A-06 | **Política de senha abaixo do ASVS:** mínimo de 6 caracteres, sem lista de senhas comuns, sem palavras do contexto (SEMA, STI...) e sem checagem de senhas vazadas | Baixa (as senhas são definidas pela STI) | Confirmado | ASVS V6.1.2, V6.2.1, V6.2.4, V6.2.11, V6.2.12 | Mínimo de 8 (recomendado 15) no Supabase e no app; lista local de senhas comuns quando houver troca de senha. A checagem de vazadas no Supabase é de plano pago | 24.2 |
| A-07 | **Política de scripts (CSP) incompleta:** sem `default-src` e `script-src` | Média | Confirmado (ZAP, 9 a 12 ocorrências; Wapiti) | ASVS V3.4.3 | CSP com `nonce` gerado no proxy (recomendação do Next.js), testando todas as telas | 24.2 |
| A-08 | **A proteção `sandbox` dos prints é sobrescrita** pela CSP geral do `next.config.ts`; a resposta também não define `Content-Disposition` | Baixa (o tipo já é conferido pelos bytes e vai com `nosniff`) | Confirmado (cabeçalhos no teste manual) | ASVS V3.2.1, V5.4.1 | Tirar `/api/anexos` da CSP geral, ou definir a CSP da rota no `next.config.ts`; `Content-Disposition: inline; filename="print.png"` | 24.2 |
| A-09 | **Cookie da sessão sem prefixo `__Host-`** | Baixa | Confirmado | ASVS V3.3.1, V3.3.3 | Nome `__Host-...` nas opções do cookie (`OPCOES_COOKIE_SESSAO` e `proxy.ts`), conferindo o login no HML | 24.2 |
| A-10 | **Registros de segurança incompletos:** não registra login (sucesso e falha) nem acesso negado (403/404); não há inventário de registros; os logs da Vercel ficam pouco tempo e não vão para um sistema separado | Média | Confirmado | ASVS V16.1.1, V16.3.1, V16.3.2, V16.3.3, V16.4.2, V16.4.3; NIST SSDF RV.1 | Eventos de autenticação e de acesso negado numa tabela própria (sem dado pessoal além do id), inventário dos registros e retenção. Envio a um sistema separado: avaliar opção gratuita | 24.2 (parte) e S25 |
| A-11 | **`/api/health` público mostra detalhes** (versão, commit, memória, modelo de IA) e **faz a limpeza dos registros num GET** | Baixa | Confirmado | ASVS V13.4.5, V3.5.3 | Público só com o status; detalhes só para a STI ou com um token do cron. Limpeza num caminho próprio chamado pelo cron | 24.2 |
| A-12 | **"Sair" não envia `Clear-Site-Data`** | Baixa | Confirmado | ASVS V14.3.1 | `Clear-Site-Data: "cache", "storage"` na resposta do logout | 24.2 |
| A-13 | **Rotas validam o formato antes do perfil**, e quem não tem acesso vê nomes de campos | Informativa (na produção, o proxy barra antes) | Confirmado no app local | ASVS V8.2.1, V16.5.1 | Conferir o perfil antes da validação nas rotas da STI | 24.2 (se couber) |
| A-14 | **`/api/eu` é gerada uma vez no build** quando o sistema roda sem banco (modo de demonstração). Na produção ela é dinâmica, mas é frágil | Informativa | Confirmado no build local (`○ /api/eu`) | ASVS V14.2.2 | `await connection()` na rota | 24.2 |
| A-15 | **TRACE responde 500** (genérico) em vez de 405 | Informativa | Confirmado no app local | ASVS V13.4.4 | Opcional | — |
| A-16 | **JSON sem o parâmetro `charset`** | Informativa (JSON é UTF-8 por definição) | Confirmado | ASVS V4.1.1 | Opcional | — |
| A-17 | **Prints sem antivírus** | Baixa (só imagens conferidas pelos bytes, servidas com `nosniff`) | Confirmado | ASVS V5.4.3 | Exceção formal recomendada; antivírus no servidor não é gratuito na Vercel | 24.5 (exceção) |
| A-18 | **O adaptador do Ollama aceita `http://`** | Baixa (não usado; fica para a S25) | Confirmado no código | ASVS V12.3.1, V12.3.3 | Exigir `https://` em produção quando o Ollama real entrar | S25 |
| A-19 | **Proteção contra requisição forjada (CSRF) só pelo `SameSite=Lax`**: as rotas não conferem `Origin` nem `Content-Type` | Baixa | Confirmado | ASVS V3.5.1 | Conferir `Origin` no proxy para métodos que alteram dados e exigir `Content-Type: application/json` | 24.2 |
| A-20 | **IP dos limites vem de `X-Forwarded-For`.** Se a Vercel não sobrescrever o cabeçalho, alguém poderia burlar o limite de tentativas de login | A confirmar (seria Média) | Não confirmado | ASVS V4.1.3, V15.3.4; API4 | Teste no HML (24.4) com cabeçalho forjado; se passar, usar o cabeçalho próprio da Vercel | 24.4 |
| A-21 | **7 vulnerabilidades moderadas nas ferramentas de desenvolvimento** (`minimatch`, via `typescript-eslint`); nenhuma nas de produção | Baixa | Confirmado (npm audit) | ASVS V15.2.1 | Atualizar o `typescript-eslint` | 24.2 |
| A-22 | **Documentação de segurança exigida pelo ASVS incompleta:** regras de validação, upload, defesa do login, sessão, chaves e inventário criptográfico, comunicações e allowlist de saída, classificação de dados e retenção dos chamados, funções pesadas | Baixa | Confirmado | ASVS V2.1.x, V5.1.1, V6.1.1, V7.1.x, V11.1.x, V13.1.1, V13.2.4/5, V14.1.x, V14.2.4, V15.1.3 | Um documento de segurança da aplicação, reaproveitando o que existe | 24.2 |
| A-23 | **Gemini ligado na produção atual (v1.18.0)**, que não tem a política nova: as mensagens das contas reais vão ao Gemini como antes da S24 | **Alta** (produção; fora do código auditado) | Confirmado pela saúde pública do sistema (27/11); é o risco R22 | ASVS V14.2.3; OWASP LLM02; LGPD art. 33 | Tirar `GEMINI_API_KEY` da produção (**autorização**), ou publicar a S24 depois do Gate | Decisão sua |
| A-24 | **O servidor usa a chave com acesso total ao banco** (RLS sem políticas, por desenho) | Baixa | Confirmado (arquitetura) | ASVS V13.2.2 | Exceção formal (padrão do projeto), ou papéis menores no banco numa sprint futura | 24.5 (exceção) |
| A-25 | **O termo de busca de chamados vai na URL** (`/api/chamados/lista?busca=`) e pode ser nome ou RP; fica nos logs | Baixa | Confirmado | ASVS V14.2.1 | Busca por POST, ou não registrar a query nos logs | 24.2 |

## Falsos positivos descartados (com o motivo)

- **Gitleaks:**
  - 929 apontamentos no histórico são o campo `api_message_id` nas transcrições de evidência do laboratório IA07
    (identificador de mensagem, não segredo);
  - 1 é o token fictício do teste de mascaramento;
  - nos arquivos atuais, os apontamentos estão no `.next` (build, ignorado pelo Git) e num arquivo fictício do
    laboratório que não está no Git.
- **Semgrep, 17 apontamentos não estéticos:**
  - 3 regex dinâmicas: escapadas ou feitas só com constantes;
  - 2 HTML em texto: página fixa de indisponível e gerador de ícones;
  - 1 JWT: fictício, de teste;
  - os demais são de estilo ou de logs.
  - Os 355 apontamentos de estilo (texto sem tradução, formatação) não são de segurança.
- **Wapiti:**
  - falta de HTTPS: é o `localhost` (na produção há HSTS);
  - `X-Frame-Options` e `nosniff` ausentes na `/`: a resposta é um redirecionamento, sem conteúdo.
- **Teste manual:** "confirmar chamado sem resumo" tinha premissa errada. No perfil STI, o "oi" já leva ao resumo do
  chamado de triagem. Refeito com uma ação de fato não oferecida: recusada (409).
