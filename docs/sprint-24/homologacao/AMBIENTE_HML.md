# Ambiente de homologação permanente: "STI Atende HML"

**Situação em 27/11/2026:** em andamento. Esta é a **Sprint 24.3**
([`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md)).
- **Já criados:** o projeto Supabase de homologação (vazio) e o ambiente de nuvem "STI Atende HML (IA)".
- **Pendentes:** os passos marcados com 👤 dependem de você.
- **Nada foi alterado** na produção, na Vercel nem no Google.

**Princípios** (item 1 da homologação final):
- nada copiado da produção, só dados fictícios;
- credenciais próprias e chave do Gemini só de teste;
- acesso restrito;
- camadas gratuitas, sem contratação paga.

## 1. Desenho

| Peça | Proposta (gratuita) | Por quê | Alternativa |
|---|---|---|---|
| Código | Branch `sprint-24` | É o que está em homologação | — |
| Aplicação | **Prévia do branch na Vercel**, protegida pelo login da Vercel, com variáveis de "Preview" **restritas ao branch `sprint-24`** | Já existe, é gratuita e já está protegida (conferido em 27/11). As variáveis por branch separam o HML da produção sem projeto novo | Projeto Vercel separado. Mas, no plano gratuito, o domínio de produção de um projeto fica **público** (a proteção padrão cobre só as prévias), e qualquer pessoa entraria pelo acesso rápido do login |
| Banco | **Projeto Supabase novo e gratuito** (`sti-atende-hml`), com todas as migrações e só a base sintética | Banco exclusivo, sem dados reais. A organização está no plano gratuito com 1 projeto ativo, e o plano permite 2 ativos | Postgres local (já usado nos testes do banco), mas sem o login do Supabase: não serve para o UAT por perfil |
| IA | Chave do Gemini **só de homologação**, num projeto do Google **sem faturamento** (§3) | Exigência do item 4 | Sem chave: o UAT roda sem IA e o teste com modelo real fica pendente |
| Testes automáticos com modelo real | **Ambiente de nuvem do Claude separado** ("STI Atende HML (IA)"), que só alcança o Gemini, com a chave de teste como segredo de rede | Isola a homologação da produção: este ambiente não chega ao banco nem ao site de produção | Usar o ambiente atual (que também alcança a produção): não recomendado |
| Contas | 3 contas fictícias (externo, servidor, STI), com **senha própria** (`SENHA_DEMO`), diferente da senha pública do repositório | Acesso restrito | — |
| Indicadores | Ficam separados naturalmente: banco próprio | — | — |

**Configuração do HML na Vercel** (Preview, só o branch `sprint-24`):

| Variável | Valor no HML | Observação |
|---|---|---|
| `IA_AMBIENTE` | `homologacao` | Libera o Gemini só com dados fictícios. Sem ela, a prévia conta como produção e o Gemini fica bloqueado |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | As do projeto **`sti-atende-hml`** | Nunca as de produção |
| `GEMINI_API_KEY` | A chave **de homologação** (§3) | Marcar como "Sensitive" |
| `IA_CONTAS_DEMONSTRACAO` | Ids das 3 contas fictícias do HML | Necessário para essas contas verem a base sintética (a regra separa conhecimento real de fictício). Os chamados dessas contas ficam fora dos indicadores, o que o UAT confere de propósito |
| `RAG_GERACAO`, `IA_BLOQUEIO_EMERGENCIAL` | vazias | Ligadas só nos cenários de UAT que pedem |
| `CRON_SECRET` | 32+ caracteres aleatórios, só do HML | Sprint 24.2: a limpeza e os detalhes da saúde só para o agendamento ou a STI com MFA |
| `SESSAO_MAX_HORAS`, `SESSAO_INATIVIDADE_MIN` | vazias (8 h e 1 h) | Sprint 24.2 |
| `IA_PROVEDOR`, `OLLAMA_*` | vazias | Ollama real fica para a S25 |

## 2. Passo a passo (cada passo com a sua autorização)

1. ✅ **Projeto `sti-atende-hml` no Supabase criado em 27/11/2026**, com a sua autorização.
   - Plano gratuito, região São Paulo, sem cobrança.
   - Começou vazio: sem tabelas e sem migrações (conferido).
   - Atenção: com 2 projetos ativos, a organização fica no limite do plano gratuito. Para reativar outro projeto
     pausado, seria preciso pausar um.
   - O projeto gratuito pausa depois de cerca de 7 dias sem uso. As prévias não rodam o cron que mantém a produção
     ativa: retome pelo painel quando for testar.
2. **Migrações no HML** (eu faço, com o seu ok): aplicar todas as migrações, em ordem, inclusive a da Sprint 24.
   - É um banco novo e vazio. A produção não é tocada.
   - Conferir as tabelas e os avisos de segurança.
3. **Base sintética** (eu faço, com o seu ok): rodar [`scripts/homologacao/base-sintetica.sql`](../../../scripts/homologacao/base-sintetica.sql).
   - Carrega os 7 procedimentos fictícios do conjunto de referência e tira os 5 chamados de exemplo da migração
     inicial, que têm nomes de pessoas.
   - **Trava:** recusa rodar num banco com chamados ou com conhecimento que não seja sintético (teste
     `supabase/testes/homologacao.test.ts`).
4. 👤 **Contas fictícias:** rodar o script com as chaves do HML e uma senha própria.
   - Comando: `SENHA_DEMO=<senha com 15+ caracteres> node --env-file=.env.hml scripts/criar-usuarios-demo.mjs`.
   - O arquivo `.env.hml` fica só no seu computador ou no Codespaces, nunca no GitHub (`.env*` já está no
     `.gitignore`).
   - Depois, me passe só os **ids** das contas (não são segredo) para `IA_CONTAS_DEMONSTRACAO`.
5. 👤 **Chave do Gemini de homologação** (§3).
6. 👤 **Vercel:** cadastrar as variáveis da tabela acima em *Settings → Environment Variables*.
   - Marque **só "Preview"** e escolha o branch **`sprint-24`**.
   - Confira que as chaves de produção **não** estão em "Preview" ([`VERIFICACAO_PREVIAS_VERCEL.md`](VERIFICACAO_PREVIAS_VERCEL.md)).
   - Depois, um envio novo do branch (eu faço) publica a prévia com o HML.
7. **Ambiente de nuvem do Claude para os testes com modelo real:** "STI Atende HML (IA)" foi **criado em 27/11/2026**,
   com a sua aprovação. É pessoal, só alcança `generativelanguage.googleapis.com` e tem `IA_AMBIENTE=homologacao`;
   não alcança o banco nem o site de produção.
   - 👤 Cadastrar nele a chave de teste como **segredo de rede**: host `generativelanguage.googleapis.com`,
     cabeçalho `x-goog-api-key`. O cadastro é nas configurações do ambiente, **nunca no chat**.
   - Abrir uma sessão nesse ambiente e pedir `MODELO_REAL=sim npm run homologar:modelo-real`.
7a. 👤 **Supabase do HML (Sprint 24.2):**
   - em *Authentication → Multi-Factor*, ligar o **TOTP** (inscrição e verificação), porque o MFA da STI depende disso;
   - em *Authentication → Sign In / Providers → Email*, mínimo de senha **8**;
   - "Allow new users to sign up" **desligado** (as contas são criadas pela STI).
8. **Conferência do HML** (eu faço):
   - `/api/health` da prévia (com o login da Vercel, por você) mostra o banco do HML e o Gemini configurado;
   - o painel de "Segurança da IA" mostra o ambiente de homologação;
   - nenhum dado da produção aparece.

## 3. Chave do Gemini só de homologação (item 4)

**Como criar** (no seu navegador; eu não vejo nem recebo a chave):
1. Entre no Google AI Studio (`aistudio.google.com`), de preferência com uma conta usada só para testes.
2. Em *Get API key → Create API key*, escolha **criar num projeto novo** do Google Cloud, com um nome como
   `sti-atende-hml`.
3. **Não vincule conta de faturamento** a esse projeto. Sem faturamento, fica só a camada gratuita, sem cobrança.
   - Se o AI Studio pedir faturamento para o modelo escolhido, pare e me avise: aí é contratação, e depende de
     autorização.
4. No Google Cloud Console, em *APIs e serviços → Credenciais*, **restrinja a chave** à "Generative Language API".
5. Anote o projeto e a data de criação no registro de decisões, **sem a chave**.

**Onde a chave pode ficar:**
- variável `GEMINI_API_KEY` do HML na Vercel (Preview, branch `sprint-24`, "Sensitive");
- segredo de rede do ambiente "STI Atende HML (IA)".

**Onde a chave nunca pode ficar:** GitHub, código, chat, prompts, evidências, logs ou frontend. O roteiro grava as
evidências sem chave nem cabeçalhos, e o app nunca expõe variáveis ao navegador (nenhuma usa `NEXT_PUBLIC_`).

**Limites e termos** (a conferir por você antes de usar; mudam com frequência):
- **Limites da camada gratuita:** veja, no AI Studio, a página de limites de uso (requisições por minuto e por dia do
  modelo `gemini-3.5-flash-lite`).
  - O roteiro espera 4,5 s entre chamadas (cerca de 13 por minuto) e faz por volta de 170 chamadas por rodada.
  - Se o limite diário for menor, rode em duas partes (`REPETICOES=1` primeiro).
- **Termos (Gemini API Additional Terms):** na camada gratuita, o Google pode usar o conteúdo enviado para melhorar
  os produtos dele. Por isso, **só dados sintéticos** (decisão 4, pendente de validação institucional). O
  `store: false` do app não garante que nada fique retido.
- **Depois da homologação:** apague ou troque a chave (*Credenciais → Excluir*) e registre a data.

## 4. Acesso restrito

- **Prévia:** login da Vercel (só membros da conta ou equipe) e, depois, login do app com as contas fictícias de
  senha própria.
- **Supabase HML:** só a responsável pelo projeto no painel; a chave secreta fica só na Vercel.
- **Ambiente de nuvem HML:** pessoal, sem acesso à produção.
- **Não criar** links de compartilhamento nem "Protection Bypass" na Vercel sem decisão sua.

## 5. Encerramento ou manutenção

O HML é permanente (pedido do item 1):
- fica para as próximas sprints (S25 em diante);
- se não for usado, pode ser pausado no painel do Supabase sem perder dados;
- excluir o HML só com a sua autorização.
