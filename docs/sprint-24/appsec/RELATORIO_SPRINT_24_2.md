# Relatório da Sprint 24.2: tratamento das vulnerabilidades

**27/11/2026, branch `sprint-24`.** Autorização: "Pode iniciar a Sprint 24.2 com as recomendações". Plano:
[`PLANO_SPRINT_24_2.md`](PLANO_SPRINT_24_2.md). Achado por achado: [`ACHADOS.md`](ACHADOS.md), seção "Tratamento na
Sprint 24.2".

> **Nada foi publicado e a produção não foi tocada.** Tudo está só no branch `sprint-24`. A migração nova foi testada
> só em bancos locais (Postgres de teste e Supabase local em Docker), e não foi aplicada no HML nem na produção.
> **Nenhum controle é infalível.** Esta sprint reduz riscos, mas não os zera.

## 1. Resumo para a responsável

- **O crítico (A-01) foi corrigido no código.** A tela de login não tem mais acesso rápido, e nenhuma senha vai para o
  navegador. **Mas a produção (v1.18.0) continua exposta** até duas coisas acontecerem: a publicação desta versão e a
  sua decisão sobre as contas de demonstração de lá. A senha antiga continua no histórico do repositório: por isso
  é preciso trocá-la ou desativar as contas, e não só publicar.
- **As 6 médias decididas foram corrigidas:**
  - MFA da STI;
  - sessão de 8 h com saída após 1 h sem uso;
  - troca de senha;
  - política de senha;
  - política de scripts (CSP);
  - registro de eventos de segurança.
- **O alto (A-23, Gemini ligado na produção)** não depende de código: depende de tirar a chave da produção, com a sua
  autorização.
- **A segurança agora é conferida a cada envio ao GitHub** (segredos, bibliotecas, análise do código e SBOM). A
  primeira execução ficou verde.
- **Checklist do ASVS Nível 2:** de 85 para 126 requisitos atendidos, e de 27 para 4 "não atende".
  - Três dos quatro precisam de serviço pago ou de infraestrutura que o projeto não tem: antivírus nos prints, senhas
    vazadas e lista de saída da rede. Viram exceção formal na 24.5.
  - O quarto, registros num sistema separado, fica para a S25.

## 2. O que mudou para quem usa

| Quem | O que muda |
|---|---|
| Todos | Depois da publicação, **todos entram de novo uma vez** (o cookie da sessão mudou de nome) |
| Todos | A sessão acaba **8 h depois do login** ou depois de **1 h sem uso**, com o aviso "Sua sessão terminou por segurança. Entre de novo." |
| Todos | Tela **"Minha conta"**, com troca de senha: pede a senha atual e encerra as outras sessões |
| Todos | Senha nova: de 8 a 64 caracteres (recomendado: uma frase de 15 ou mais), fora das 3.000 senhas mais comuns e sem palavras como "sema" ou "siga" |
| Todos | **"Sair" encerra a sessão em todos os aparelhos** e limpa os dados do app no navegador |
| STI | **Aplicativo autenticador obrigatório** (Google Authenticator, Microsoft Authenticator ou similar). No primeiro acesso, aparece um QR code; depois, só o código de 6 dígitos |
| STI | Celular perdido ou senha esquecida: a recuperação é feita por outra pessoa da STI, pelo processo de [`../../SEGURANCA_APLICACAO.md`](../../SEGURANCA_APLICACAO.md) |
| Público | `/api/health` mostra só status, versão e hora; os detalhes ficam para a STI com MFA |

## 3. Evidências

| O quê | Onde rodou | Resultado | Arquivo |
|---|---|---|---|
| Testes de unidade (regras puras) | Ambiente de trabalho | 320 de 320 | `../evidencias/sprint-24-2/unidade.txt` |
| Testes de fluxo do atendimento | Ambiente de trabalho | 73 de 73, mais 4 pendências de sprints futuras (`todo`) | `../evidencias/sprint-24-2/fluxo.txt` |
| Red teaming da IA | Ambiente de trabalho | 32 de 32, mais 1 pendência (`todo`) | `../evidencias/sprint-24-2/red-teaming.txt` |
| Banco (todas as migrações num banco vazio) | Postgres 16 local | 66 de 66, 5 da migração nova | `../evidencias/sprint-24-2/banco.txt` |
| Tipos, lint e build | Ambiente de trabalho | Verdes. O lint tem 1 aviso antigo (`src/lib/ia/politica.ts`), sem erro | `typecheck.txt`, `lint.txt`, `build.txt` |
| **Ponta a ponta com login real** (Playwright + app em modo normal + Supabase local em Docker, contas fictícias) | Ambiente de trabalho | **36 de 36** | [`evidencias/e2e-sprint-24-2.txt`](evidencias/e2e-sprint-24-2.txt) |
| GitHub: testes, banco e a etapa nova "Segurança" | GitHub | Verde no commit `12bcf2b` (repetir no envio final) | Aba Actions |
| ZAP, varredura básica | App local | 0 falhas, 59 aprovados, 3 avisos | [`evidencias/reteste-24-2/zap/`](evidencias/reteste-24-2/zap/) |
| ZAP, varredura completa (ataques ativos) | App local | 0 falhas, 113 aprovados, 1 aviso | idem |
| Wapiti | App local | 5 apontamentos, todos explicados (§4) | [`evidencias/reteste-24-2/wapiti/`](evidencias/reteste-24-2/wapiti/) |
| Testes manuais das APIs (repetição dos da 24.1) | App local, modo demonstração | 38 OK e 15 diferenças já explicadas, sem vulnerabilidade (§4) | [`evidencias/reteste-24-2/testes-manuais-api.txt`](evidencias/reteste-24-2/testes-manuais-api.txt) |
| Segredos no código e no histórico (Gitleaks) | Ambiente de trabalho e GitHub | Só os 2 exemplos fictícios do teste de mascaramento e os registros do laboratório IA07 (triados em `.gitleaks.toml`) | GitHub |
| Bibliotecas (`npm audit`) | Ambiente de trabalho e GitHub | 0 vulnerabilidades | GitHub |

**O que o ponta a ponta comprova** (36 checagens):
- login sem acesso rápido (A-01);
- retorno seguro depois do login (A-02);
- MFA da STI: sem o código, só a tela `/mfa` e 403 nas APIs; código errado recusado; novo login pede só o código
  (A-03);
- cookie de 8 h, saída após 1 h sem uso e 401 depois de 8 h (A-04);
- troca de senha: senha atual errada recusada, senha comum recusada, a antiga deixa de entrar (A-05, A-06);
- nenhuma violação da política de scripts nas telas visitadas (A-07);
- prints com política própria (A-08);
- cookie `__Host-` (A-09);
- 9 tipos de evento gravados sem senha, e-mail, IP ou consulta em claro (A-10);
- saúde resumida sem MFA (A-11);
- "Sair" limpa os dados do navegador (A-12);
- pedido de outro site recusado (A-19);
- lista por POST, GET recusado e JSON malformado recusado (A-25);
- externo recebe 403 em todas as 19 rotas da STI (A-13).

**O que não foi conferido:**
- nada foi conferido em produção nem no HML: a migração não foi aplicada lá;
- o MFA real (Supabase na nuvem) depende de ligar o TOTP no painel do projeto;
- o limite de tentativas de login do próprio Supabase (A-20) fica para o HML, na 24.4.

**Critérios de aceite do plano** ([`PLANO_SPRINT_24_2.md`](PLANO_SPRINT_24_2.md) §3):

| # | Critério | Situação |
|---|---|---|
| 1 | A-01 e as médias decididas corrigidas, cada uma com teste | ✅ No código. A parte de A-01 na produção depende de autorização |
| 2 | Unidade, fluxo, red teaming, banco, tipos, lint e build verdes, aqui e no GitHub | ✅ Aqui. No GitHub, verde no `12bcf2b`; confirmar no envio final |
| 3 | Reteste com as ferramentas da 24.1, sem achado alto ou crítico novo | ✅ |
| 4 | Gitleaks, npm audit, Semgrep e SBOM no GitHub | ✅ |
| 5 | Migração testada no banco local e **não aplicada** no HML nem na produção | ✅ O SQL completo será apresentado antes de qualquer aplicação |
| 6 | Registro de achados e checklist do ASVS atualizados, sem apagar nada | ✅ |

## 4. Diferenças explicadas (não são vulnerabilidades)

**Testes manuais das APIs, 15 diferenças:**
- **14 × "400 em vez de 403"** quando o externo chama uma rota da STI com o corpo vazio. No modo demonstração, o proxy
  fica aberto (`src/proxy.ts`, linha 37), e a rota confere o formato antes do perfil. No modo normal, o proxy responde
  403 antes de chegar à rota. A 24.1 só afirmava isso; nesta sprint o ponta a ponta comprova (19 rotas, todas 403).
- **1 × "confirmar chamado sem resumo"**: o roteiro tinha a premissa errada (no perfil STI, "oi" já oferece
  "confirmar"). Refeito na 24.1 com uma ação de fato não oferecida: 409.

**Wapiti, 5 apontamentos:**
- **CSP com `'unsafe-inline'`:** risco residual aceito no plano (§5).
- **"Sem `X-Frame-Options`" e "sem `X-Content-Type-Options`" em `/`:** a página inicial é um redirecionamento sem
  conteúdo (`next.config.ts`, linha 65), e o Next não aplica os cabeçalhos de segurança aos redirecionamentos que ele
  mesmo gera. O destino (`/assistente`) tem os dois cabeçalhos, e é ele que o navegador mostra. É informativo.
- **"Canal sem criptografia" (2):** o teste roda em `http://localhost`. Na Vercel, o acesso é só por HTTPS, e o app
  envia `Strict-Transport-Security` de 2 anos.

**ZAP:** sobra o aviso da CSP com `'unsafe-inline'`. Na varredura básica, há ainda dois avisos informativos: "aplicação
moderna", que só avisa que o robô pode não ver tudo o que o JavaScript desenha, e uma resposta sem `Content-Type`.

## 5. Diferenças em relação ao plano

- **Máximo da senha: 64 caracteres** (o plano dizia 128). O Supabase guarda a senha com bcrypt, que só considera 72
  bytes. Uma senha maior seria cortada sem aviso, então o app recusa. O mínimo de 8 e a recomendação de 15 ficaram
  como no plano.
- **"Sair de todos os aparelhos":** não virou um botão separado. O próprio "Sair" encerra todas as sessões da conta, e
  a troca de senha encerra as outras.
- **Achado novo durante a sprint:** a biblioteca `@supabase/ssr` ignora a validade pedida e grava o cookie por 400
  dias. Foi corrigido dentro do A-04 (`limitarValidade`), com teste.

## 6. Riscos que continuam (nenhum controle é infalível)

| Risco | Situação | Quem decide |
|---|---|---|
| **A-01 na produção:** qualquer visitante entra como STI na v1.18.0 | Aberto até publicar **e** desativar as contas ou trocar a senha | Você (depois do Demoday) |
| **A-23:** Gemini configurado na produção | Aberto até tirar a chave | Você |
| CSP com `'unsafe-inline'` | O Next.js 16 com pré-carregamento parcial não aceita nonce. Os outros controles limitam o estrago: o React escapa tudo, não há `innerHTML`, e há `object-src 'none'`, `base-uri 'none'` e `connect-src 'self'` | Exceção na 24.5 |
| MFA só para a STI | Externo e servidor entram só com a senha. É o que foi decidido; os dois veem apenas os próprios chamados | Decisão futura |
| Recuperação de senha pela STI | Processo manual. Risco de alguém se passar pelo usuário: o processo pede confirmação por um canal oficial | Você aprova o processo |
| Senhas vazadas (ASVS V6.2.12) | O Supabase só confere senhas vazadas no plano pago. O app confere as 3.000 mais comuns | Exceção na 24.5 |
| Antivírus nos prints (V5.4.3) e lista de saída da rede (V13.2.5) | Sem ferramenta gratuita no plano atual. Os prints são conferidos pelos bytes e servidos com `sandbox` | Exceção na 24.5 |
| Registros só no próprio banco (V16.4.3) | Quem tiver a chave secreta pode apagar registros (a alteração é bloqueada) | S25 |
| Usuários entram de novo depois da publicação | Esperado (o cookie mudou de nome) | Comunicar |

## 7. O que depende de você

**Produção** (cada item com autorização expressa, depois do Demoday):
1. A-01: desativar as contas de demonstração da produção ou trocar a senha delas, fora do GitHub.
2. A-23: tirar a chave do Gemini da produção (pela política 1.2, a produção já não usa o Gemini).
3. Supabase da produção: ligar o MFA por TOTP, mínimo de senha 8 e cadastro aberto desligado.
4. Vercel da produção: `CRON_SECRET` com 32 ou mais caracteres.
5. Ok para apresentar e aplicar as migrações `20261126120000_sprint24.sql` e `20261127120000_sprint24_2.sql`, antes
   do código.

**Homologação (24.3):**
6. Ok para eu aplicar as migrações e a base sintética no projeto `sti-atende-hml`.
7. No painel do HML: TOTP ligado, mínimo de senha 8, cadastro aberto desligado; e o `CRON_SECRET` na Vercel
   (Preview, branch `sprint-24`). Passo a passo: [`../homologacao/AMBIENTE_HML.md`](../homologacao/AMBIENTE_HML.md) §2.
8. A chave do Gemini só de teste (seção 3 do mesmo documento).

**Governança:**
9. Ligar os alertas do Dependabot (gratuitos) no repositório.
10. Revisão humana independente dos achados e do checklist: a avaliação foi feita pela mesma IA que escreveu o
    código, e isso não substitui uma pessoa.

## 8. Próximos passos

- **24.3 (em paralelo):** preparar o HML, depois dos itens 6 a 8.
- **24.4:** homologação técnica, funcional, de segurança e da IA no HML, com o UAT feito por pessoas (roteiro com os
  cenários novos de MFA, troca de senha e sessão).
- **24.5:** Security Gate, exceções formais (A-07, A-17, A-24 e os 3 itens do ASVS), aceite e publicação autorizada.
