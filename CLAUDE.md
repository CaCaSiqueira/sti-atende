# STI Atende (SEMA-MT): instruções para o Claude Code

Central de suporte de TI da SEMA-MT com um agente de IA de nível 1: atende em linguagem natural, orienta, oferece
procedimentos oficiais e abre chamados roteados pelo SLA. Produção: https://sti-atende.vercel.app

@AGENTS.md

Leia também: `README.md` (funcionalidades, APIs e **regras dos indicadores**), `CHANGELOG.md`, `src/lib/sprints.ts`
(Plano de Entrega) e `docs/prompt_claude.md` (prompt original do projeto, Sprints 0 a 4).

Memória compartilhada: `/carregar-contexto` resume o estado (só leitura); `/atualizar-contexto` registra decisões e o
estado no lugar certo. Ver `.claude/skills/`.

---

## 1. Regras de trabalho (combinadas com a responsável pelo projeto)

1. **Planeje antes de implementar.** Para pedido novo: diagnóstico do que existe, plano em sprints com critérios de
   aceite e as decisões que dependem dela. **Só implemente depois da aprovação explícita** ("pode continuar", "sim").
2. **Trabalhe por sprints.** Uma sprint = um branch `sprint-N`, testes, documentação, publicação e conferência no ar.
3. **Mostre o script do banco antes de aplicar.** Toda migração é apresentada (SQL completo) e só é aplicada com o ok.
   Alteração de dados em produção (ex.: cadastrar um procedimento de teste) só quando ela pedir.
4. **Nunca apresente simulação como resultado de produção** e nunca invente resultado de consulta, integração ou
   procedimento. Se algo é simulado (ex.: sincronização do CAR), diga claramente.
5. **Não substitua funcionalidades existentes sem necessidade.** Reaproveite componentes, regras e serviços.
6. **Mostre evidências.** Ao fim de cada fase, diga o que foi testado e onde: no ambiente local, nos testes
   automatizados ou em produção. O que não foi conferido em produção tem de ser dito.
7. **Conferência em produção sem abrir chamados de verdade:** vá até o resumo e cancele; confira no banco (auditoria,
   atendimentos) com consultas só de leitura.
8. **Comunicação em português do Brasil, simples e direta.** A responsável não é da área técnica: explique o impacto,
   evite jargão e traga recomendação junto com as opções.
9. **Privacidade:** não coloque nome, e-mail ou dado pessoal de ninguém em commits, URLs ou serviços externos. Commits
   usam o e-mail noreply do GitHub. Consultas ao banco de produção: só os campos necessários, sem dados pessoais.
10. **Não contorne bloqueios.** Ex.: o envio de tags pelo ambiente remoto é bloqueado; passe o comando para a
    responsável rodar no GitHub Codespaces (uma tag por envio, para o GitHub criar a Release de cada versão).
11. **Decisões de negócio não se presumem** (regras de acesso, formato do número do CAR, conteúdo de POP, prazos):
    pergunte e registre a resposta.
12. **Segurança contínua (DevSecOps, desde 27/11/2026):** toda sprint tem análise de ameaças curta no plano,
    teste de segurança junto com o de função e o checklist do OWASP ASVS (Nível 2) dos capítulos tocados. Toda
    publicação passa por um **Security Gate**: nenhuma vulnerabilidade crítica ou alta confirmada em aberto. Ver
    `docs/DEVSECOPS.md`.

## 2. Regras de negócio (o código garante; não quebre)

**Perfis** (`src/lib/perfil.ts`, perfil em `app_metadata`, que só a chave secreta altera):

| Perfil | Quem é | Pode |
|---|---|---|
| `externo` | Público de fora da SEMA | Abrir e acompanhar os próprios chamados. **Nunca informa RP** (o equipamento não é da SEMA) |
| `servidor` | Usuário interno (servidor da SEMA) | Como o externo, e informa o RP do equipamento nos chamados de hardware |
| `sti` | Equipe da STI | Vê todos os chamados, assume, muda status, Visão Geral, Configurações, Catálogo, Base de Conhecimento e Inteligência de Chamados (vendo tudo) |

Perfis como gestor, coordenador e analista **não existem**: dependem das regras oficiais de acesso da SEMA.

**Atendimento do agente** (`src/lib/atendimento.ts`):
- **A IA interpreta e redige; o código decide** setor, prioridade e ação (`decidirAcao` em `src/lib/orquestracao.ts`,
  a mesma usada pelo "Testar a orquestração"). Se a IA falha ou demora (8 s), as regras locais assumem.
- **Catálogo de serviços** (`src/lib/catalogo.ts`, tabela `catalogo_servicos`, editado pela STI): reconhece sistemas por
  sinônimos e expressões, tolera erro de digitação, define setor e prioridade. "SIGA" sozinho também é verbo: só conta
  com contexto. Sistema não dito → "Em qual sistema?"; SIGA sem módulo → "Em qual módulo do SIGA?".
- **Equipamento e internet do cidadão (externo) não viram chamado**: orientação em linguagem simples.
- **RP obrigatório** em chamado de equipamento de `servidor` e `sti`; só números.
- **Nenhum chamado do chat abre sem o usuário confirmar o resumo** (sistema afetado, "Entendi assim", descrição,
  mensagem de erro, o que já foi tentado, RP, setor e prazo). "Cancelar" não abre nada.
- Problema de sistema: pergunta a **mensagem de erro** uma vez (só se ainda não foi escrita). A mensagem indicada pela
  IA só vale se estiver no texto do usuário. **O print não é lido pela IA** (vai anexado ao chamado ao confirmar).
- **Base de conhecimento** (`src/lib/conhecimento.ts`, tabela `procedimentos`): procedimento oficial com **fonte
  obrigatória**; quem escolhe é o código (gatilhos), nunca a IA. Começa vazia. "Resolveu" encerra sem chamado.
- **Ações do chat** só executam se foram oferecidas na última resposta, para o dono da conversa, com trava contra
  clique duplo (update condicional em `conversas`). Tudo vai para `auditoria_atendimento`, **sem o texto da mensagem**.
- **CAR:** o pedido de sincronização é **simulado** (só registra), 1 a cada 24h por solicitante, decidido no banco
  (`solicitar_sincronizacao_car`). A Sprint 15 (fluxo do CAR) aguarda duas decisões: formato oficial do número do CAR e
  o que fazer sem integração (recomendação feita: tirar a simulação do ar).

**SLA:** horas corridas; urgente 4h, alta 8h, média 24h, baixa 72h (`src/lib/sla.ts`). Fuso de Cuiabá (UTC-4).

**Inteligência de Chamados:** regras versionadas em `src/lib/analise/indicadores.ts` e descritas no README
("Regras dos indicadores"). Mudou uma regra? Atualize a versão, o README e os testes de referência. Pontos-chave:
"não informado" nunca é descartado; reaberto conta uma vez; resolvido pela IA = só "Resolveu" num procedimento
oficial; um chamado nasce de no máximo um atendimento (sem contagem dupla); recorrência e abandono ficam na tabela
`parametros`. Exportação ficou para depois. Busca vetorial só com mais de 500 chamados ou se a semelhança por termos
não bastar.

**Categorias técnicas** (Sprint 19, `src/lib/analise/classificacao.ts`, tabelas `categorias_problema` e
`classificacoes_chamado`): cadastradas pela STI; uma por chamado. As **regras** (gatilhos, nunca a IA) sugerem ao abrir o
chamado e ficam "sugerida" com confiança e gatilho; a STI confirma, corrige ou tira (fica "validada") e a sugestão nunca
passa por cima disso. Tudo vai para o histórico. A recorrência agrupa pela categoria (sem ela, sistema + tipo). Chamados
parecidos (`semelhanca.ts`) mostram o motivo: **semelhança não é causa confirmada**. Classificação e parecidos: só STI.

**Perguntas em linguagem natural** (Sprint 20, `src/lib/analise/pergunta.ts`): a IA só preenche um formulário fixo
(`EsquemaPergunta`, saída estruturada com as listas permitidas), **nunca SQL**; o código confere (`resolverPergunta`),
calcula com `analisar` (a mesma conta da tela) e **escreve a resposta** (`redigirResposta`): número nunca vem da IA.
Pedidos de alterar/apagar, dados pessoais e comandos de banco são recusados antes da IA. Registro em
`consultas_inteligencia` **sem o texto da pergunta**. Só STI.

## 3. Stack e mapa do código

Next.js 16 (App Router, Turbopack, `proxy.ts`), React 19, Tailwind, Supabase (Postgres, Auth, Storage), Gemini
(`@google/genai`, modelo em `GEMINI_MODEL`), zod e lucide-react. Tudo em camadas gratuitas; publicado na Vercel.

| Onde | O quê |
|---|---|
| `src/app/(app)/` | Telas: `assistente`, `visao-geral`, `chamados` (lista, `[id]`, `novo`), `catalogo`, `conhecimento`, `inteligencia`, `categorias`, `configuracoes` |
| `src/app/api/` | APIs: `chat` e `chat/acao`, `chamados` (e `[id]/categoria`), `anexos`, `catalogo`, `conhecimento`, `inteligencia`, `categorias`, `orquestracao`, `health`, `auth`, `eu` |
| `src/proxy.ts` | Login obrigatório, rotas só da STI (`ROTAS_STI` em `perfil.ts`) e bloqueio quando falta configuração |
| `src/lib/atendimento.ts` | Orquestrador da conversa (mensagem → interpretação → decisão → etapa → chamado preparado) |
| `src/lib/conversa.ts` | Tipos da resposta estruturada (`RespostaAgente`) e regras puras das etapas |
| `src/lib/conversas.ts` / `atendimentos.ts` | Conversa e trava no banco; auditoria; atendimentos e desfechos |
| `src/lib/ia.ts` | Análise da mensagem (com catálogo) e "Entendi assim", pelo AI Gateway; reserva pelas regras |
| `src/lib/ia/` | **AI Gateway** (`gateway.ts`, único caminho até um modelo), política (`politica.ts`, puro), bloqueio emergencial, eventos de segurança, rastros do RAG, resposta fundamentada, administração (API `/api/ia/seguranca`) e provedores (`provedores/gemini.ts`, o único que importa o SDK; `ollama.ts`) |
| `src/lib/guardrails/` | Regras puras dos AI Guardrails: catálogo e versão da política (`regras.ts`), mascaramento, entrada e saída |
| `src/lib/roteamento.ts` | Regras locais de intenção (reserva da IA) |
| `src/lib/catalogo*.ts` / `conhecimento*.ts` | Regras puras, repositório (banco ou memória, cache de 30 s) e entrada das APIs |
| `src/lib/chamado-preparado.ts` | Resumo do chamado, tipo do problema, mensagem de erro, descrição em partes |
| `src/lib/chamados.ts` | Acesso a chamados, prints (bucket privado `prints`), histórico, leitura para a análise e `buscarChamados` (lista em páginas, busca na coluna `busca` do banco) |
| `src/lib/analise/` | Indicadores, classificação, semelhança e pergunta (puros), parâmetros, `classificar.ts` (sugestão, correção, parecidos), `perguntas.ts` + `pergunta-ia.ts` (linguagem natural) e serviço da Inteligência de Chamados |
| `src/lib/categorias-repo.ts` / `categorias-api.ts` | Categorias técnicas e histórico de classificação (banco ou memória) e entrada das APIs |
| `src/lib/permissoes.ts` | Quem vê, gerencia, anexa e informa RP |
| `src/lib/ambiente.ts` / `supabase.ts` / `auth.ts` | Modo do sistema, cliente com chave secreta, sessão |
| `src/lib/sprints.ts` | Plano de Entrega (aparece em Configurações) |
| `src/components/` | `chat`, `chamados` (inclui `PainelClassificacao`), `catalogo`, `conhecimento`, `categorias`, `inteligencia` (filtros, gráficos em HTML, tabela), `saude`, `layout`, `ui` (`Cabecalho`, `Badge`, `Esqueleto`) |

**Modos** (`src/lib/ambiente.ts`): `normal` (Supabase configurado), `demonstracao` (sem nenhuma chave e fora da Vercel:
dados de exemplo em memória, `PERFIL_LOCAL=externo|servidor|sti` simula o login) e `bloqueado` (configuração incompleta
ou Vercel sem chaves: nada abre, exceto `/api/health`). **Em produção a memória nunca substitui o banco.**

## 4. Next.js 16: armadilhas já encontradas

- Leia a documentação em `node_modules/next/dist/docs/` antes de usar API nova (ver `AGENTS.md`).
- `params` é `Promise`. Em rota de API use `RouteContext<"/api/x/[id]">`; os tipos vêm do `next typegen`
  (`npm run typecheck`). Rota nova sem typegen dá erro de tipo no `tsc` puro.
- Páginas com dados do banco chamam `await connection()` (sem pré-render); com `cacheComponents`, use `loading.tsx`.
- O antigo middleware é `src/proxy.ts`.
- Módulos de servidor começam com `import "server-only"`. Não importe esses módulos em componente de cliente nem em teste.
- `next dev` reescreve o `AGENTS.md`: não apague o bloco dele.

## 5. Banco de dados (Supabase)

- **RLS ligado e sem políticas em todas as tabelas**: o navegador não lê nada direto. Só o servidor, com a chave
  secreta (`SUPABASE_SECRET_KEY`), lê e grava. Funções sensíveis têm `revoke` de `anon` e `authenticated`.
- Migrações em `supabase/migrations/AAAAMMDDHHMMSS_sprintN.sql`, em ordem, só adicionando (preserve os dados).
  Não preencha campos de registros antigos por suposição: use "não informado".
- Toda migração tem teste em `supabase/testes/` (aplica todas as migrações num banco vazio). Se mudar o catálogo
  inicial, o teste confere que o seed é igual a `CATALOGO_PADRAO`. Tabela nova entra na lista de `migracoes.test.ts`.
- Aplicação em produção: Supabase MCP (`apply_migration`), **só depois do ok**, e então confira a tabela e os
  avisos de segurança (`get_advisors`). O aviso "RLS enabled no policy" é esperado (é o padrão do projeto).
- Tabelas (mais as da Sprint 24: `procedimentos_versoes`, `rag_rastros`, `eventos_seguranca_ia` e agregados,
  `auditoria_consultas_ia`; e da 24.2: `eventos_seguranca_app`): `chamados`, `chamado_eventos`, `chamado_anexos`, `car_sincronizacoes`, `limites_requisicao`, `conversas`,
  `auditoria_atendimento`, `catalogo_servicos`, `procedimentos`, `atendimentos`, `parametros`, `categorias_problema`,
  `classificacoes_chamado`, `consultas_inteligencia`.
- Cabeçalhos de segurança em `next.config.ts` e cookie da sessão `httpOnly` (`OPCOES_COOKIE_SESSAO` em `auth.ts`,
  repetido no `proxy.ts`). Relatório da revisão: `docs/revisao-seguranca.md`.
- A API do Supabase devolve no máximo **1.000 linhas por pedido**. Leitura que pode passar disso usa `lerEmPaginas`
  (`src/lib/supabase.ts`) com ordem fixa e desempate pelo id.

## 6. Como rodar e testar

```bash
npm install
npm run dev          # sem .env.local = modo demonstração
npm test             # regras puras (node --test, TypeScript nativo)
npm run typecheck    # next typegen + tsc
npm run lint
npm run build
BANCO_TESTE_URL=postgres://usuario@localhost:5432/postgres npm run test:banco   # qualquer Postgres vazio
npm run test:rag     # testes de fluxo: atendimento real em memória, chamadas ao modelo capturadas (Sprints 23 e 24)
npm run test:seguranca  # red teaming da IA (guardrails, OWASP Top 10 para LLM), dados fictícios (Sprint 24)
```

- Os testes rodam TypeScript direto no Node: módulos importados por teste usam **extensão `.ts` nos imports**
  (ex.: `import { normalizar } from "./roteamento.ts"`) e não podem ser `server-only`. Mantenha as regras em módulos
  puros e o acesso ao banco em módulos de servidor.
- **Exceção, só em `testes/rag/` e `testes/seguranca/`:** os testes de fluxo importam módulos `server-only` de propósito. O comando
  `npm run test:rag` roda com `--conditions=react-server` (o `server-only` vira vazio) e com o gancho
  `testes/apoio/ganchos-servidor.mjs` (acha `./x.ts` nas importações sem extensão). Ali o Gemini é substituído
  (`testes/rag/apoio.ts`), mas cada chamada é capturada para conferir o que o app envia. Requisito ainda não
  implementado vira teste com `todo` ("REQUISITO AUSENTE (Sprint N)"); quando a sprint entregar, tire o `todo`.
- O GitHub roda tudo a cada envio (`.github/workflows/ci.yml`: app + banco de teste com Postgres 17).
- **Testes no navegador (Playwright, já instalado no ambiente remoto):** suba um servidor por perfil e por suíte:
  `rm -rf .next/dev; PERFIL_LOCAL=sti ./node_modules/.bin/next dev -p 4800`. No fim, encerre
  (`pkill -f "next dev -p 4800"; pkill -f next-server`). Não rode várias suítes no mesmo servidor: o limite de
  15 mensagens por minuto no chat (por IP) derruba as últimas. Os scripts de e2e não estão no repositório.
- Ao testar fluxos do chat, lembre: o chamado só abre depois de "Confirmar e abrir chamado" (ou "sim").

## 7. Publicação de uma sprint

1. Branch `sprint-N` a partir da `main`; commits em português (`feat: Sprint N com ...`), com as linhas de atribuição.
2. Documente: README (seção da funcionalidade e tabela de Sprints), `CHANGELOG.md` em "Não publicado" (citando a
   migração exigida) e `src/lib/sprints.ts`.
3. `npm test`, `typecheck`, `lint`, `build` e `test:banco`; e2e nos perfis afetados e regressão das suítes anteriores.
   Mais as verificações de segurança de `docs/DEVSECOPS.md` e o **Security Gate** antes de publicar.
4. Envie o branch e espere a verificação do GitHub ficar verde.
5. Apresente os resultados e o SQL da migração; **espere o ok**; aplique e confira no banco.
6. `npm run lancar -- minor` (CHANGELOG vira a versão, ajusta o `package.json`, faz o commit e a tag). Se o commit
   precisar das linhas de atribuição, use `--amend` e recrie a tag.
7. **Desde 26/11/2026 não envie direto à `main`** (decisão dela, substitui a autorização anterior): envie só o branch
   da sprint; a ida para a `main` e para produção é por PR, **só com autorização expressa** dela. Antes, confira que a
   `main` remota está contida no branch (`git merge-base --is-ancestor origin/main HEAD`).
8. Espere `/api/health` mostrar a versão nova; confira em produção sem abrir chamados; confira no banco; espere a
   verificação do GitHub na `main`.
9. Passe à responsável o comando da tag para o Codespaces:
   `git tag -a vX.Y.Z <commit> -m "vX.Y.Z" && git push origin vX.Y.Z`.

## 8. Contas e acesso

- Contas de demonstração: `externo@example.com`, `interno@example.com` e `sti@example.com`. O script cria ou atualiza
  as três **com a senha de `SENHA_DEMO`** (15+ caracteres, fora do GitHub; não há senha padrão desde a Sprint 24.2):
  `node --env-file=.env.local scripts/criar-usuarios-demo.mjs`.
- **Desde a Sprint 24.2, o login não tem acesso rápido** e nenhuma senha vai no código do navegador (achado A-01). A
  produção (v1.18.0) ainda tem o acesso rápido e a senha antiga até a publicação e a decisão dela.
- **STI exige MFA** (aplicativo autenticador) e a sessão dura até 8 h, com saída após 1 h sem uso
  (`docs/SEGURANCA_APLICACAO.md`). Sem a conta da STI em produção, as telas e APIs só da STI não podem ser conferidas
  no ar: diga isso no relatório.
- Teste ponta a ponta com login real: Supabase local em Docker (`supabase start`, com TOTP ligado no `config.jsonc`
  local), migrações aplicadas lá e `next build && next start` com as chaves locais. Encerre também o `next-server`
  entre execuções.
- Variáveis de ambiente: ver `.env.example`. Nenhuma usa `NEXT_PUBLIC_`: todas ficam no servidor.

## 9. Estado e próximos passos

Confira o estado atual em `src/lib/sprints.ts` e no README (tabela de Sprints). Em 24/11/2026:
- **16/12/2026:** o Supabase pausou o banco de produção por pouca atividade (o agendamento diário não bastou);
  reativado com autorização dela, sem perda de dados. Prevenção decidida e na `main`: a verificação "Produção no ar"
  (`.github/workflows/producao-no-ar.yml`, a cada 6 h) chama `/api/health` e falha (com e-mail do GitHub) se não
  vier 200. Registro de decisões, entrada de 16/12. O HML também pausa: reativar só na hora de testar.
- Publicado até a v1.17.0 (Sprint 22: app no celular, instalável, com barra de abas e tela "Sem conexão"; ver a
  seção "App no celular" do README). A v1.16.1 (Sprint 21) trouxe a aba Assistente IA, a busca no banco em páginas,
  a revisão de segurança e o teste com 5.000 chamados. O plano da Inteligência de Chamados (Sprints 17 a 21) está
  concluído. Conferência no ar e desempenho: seção 11 de `docs/revisao-seguranca.md`.
- App no celular: o service worker (`public/sw.js`) só mostra a tela offline; não coloque cache de páginas ou de dados
  nele sem decisão dela (são dados por usuário). Arquivos públicos do app: `ARQUIVOS_APP` em `perfil.ts`.
- Ao paginar com `.range()`, lembre: pedir além do total faz o banco recusar (PGRST103), não devolver lista vazia.
- **Sprint 23 (auditoria do RAG, v1.18.0):** o atendimento **não é um RAG**. Recupera procedimentos por gatilho e os
  mostra literalmente; o conteúdo da base não vai ao Gemini. Diagnóstico, evidências e a arquitetura das Sprints 24 a
  29 (aprovação pendente para as mudanças estruturais) estão em `docs/auditoria-rag/`. Decisões dela já tomadas:
  - perguntas originais no Inspector, mascaradas, só STI, retenção de 90 dias;
  - procedimentos versionados;
  - registro das chamadas ao Gemini, minimizado e mascarado;
  - chamados resolvidos só viram conhecimento por curadoria com aprovação humana (agente Gestor do Conhecimento,
    separado e sem escrita em `procedimentos`);
  - só desativar procedimento, sem exclusão;
  - testes controlados em produção com contas de demonstração.
- **Sprint 24 implementada no branch `sprint-24`** (26/11/2026). **Não publicada.** A migração
  `20261126120000_sprint24.sql` foi testada só no Postgres local. Publicar exige autorização expressa depois do
  Demoday, com a migração antes do código. A política conservadora (versão 1.2, de 27/11) é a única: **em produção,
  nenhuma conta usa o Gemini**, nem as de demonstração, até a validação institucional.
  Evidências e impacto por etapa: `docs/sprint-24/IMPACTO_E_EVIDENCIAS.md`. Testes com modelo real ainda não foram
  feitos (sem chave no ambiente): **não declare o RAG homologado só com respostas simuladas**.
  - **Estado em 27/11:** etapas 0 a 13 no branch. Etapa 13 = homologação final, em
    [`docs/sprint-24/homologacao/`](docs/sprint-24/homologacao/): plano, ambiente HML, UAT, rastreabilidade,
    checklist, termo e parecer preliminar (**Reprovado, por homologação incompleta**).
    - **Produção atual (v1.18.0) com o Gemini configurado** (risco R22): bloquear exige tirar a chave da produção ou
      publicar a S24, as duas com autorização.
    - HML proposto (Supabase gratuito novo, prévia do branch com variáveis só do branch, chave de teste sem
      faturamento, ambiente de nuvem que só alcança o Gemini): `docs/sprint-24/homologacao/AMBIENTE_HML.md`.
    - Migração revisada: [`docs/sprint-24/REVISAO_MIGRACAO.md`](docs/sprint-24/REVISAO_MIGRACAO.md).
    - Bloqueio emergencial validado (até 3 s entre instâncias).
    - Matriz de riscos: `docs/MATRIZ_RISCOS_IA.md`.
    - PR em rascunho só depois do Demoday: `docs/sprint-24/PROPOSTA_PR.md`.
    - **Falta a homologação com modelo real e o UAT por pessoas.** A chave de teste (só de homologação, nunca a de
      produção) é cadastrada pela responsável como segredo de rede do ambiente HML (host
      `generativelanguage.googleapis.com`, cabeçalho `x-goog-api-key`). Depois:
      `MODELO_REAL=sim npm run homologar:modelo-real` (casos críticos ×3, evolução em 10 passos, comparativo).
    - Sprint 25 (Central de Governança de IA): só planejar depois da homologação da 24. Roteiro S30 a S32 proposto
      em 27/11, a priorizar.
  - **Reorganização de 27/11 (auditoria AppSec obrigatória):** o caminho até a publicação é 24.1 Auditoria AppSec
    (ASVS L2, API Security Top 10, LLM Top 10, NIST SSDF) → 24.2 Tratamento (críticas e altas antes de publicar) →
    24.4 Homologação → 24.5 Security Gate, aceite e publicação. A 24.3 (HML) corre em paralelo.
    - Plano: `docs/sprint-24/PLANO_SPRINTS_24_1_A_24_5.md` (aprovado em 27/11).
    - **24.1 feita em 27/11** (`docs/sprint-24/appsec/`): 25 achados.
      - **A-01, crítico:** contas de demonstração com senha no código do navegador e acesso rápido, inclusive
        STI. Na produção, qualquer visitante entra como STI.
      - **A-23, alto:** Gemini ligado na produção v1.18.0 (R22).
      - Médios: A-02, A-03, A-04, A-05, A-07 e A-10.
      - Checklist ASVS L2 gerado por `scripts/appsec/avaliacao_asvs.py`.
      - **24.2 feita em 27/11** ("com as recomendações"): A-01 e as médias corrigidos no código, com MFA da STI, sessão
        de 8 h (1 h sem uso), troca e política de senha, CSP, `eventos_seguranca_app` e a etapa "Segurança" no GitHub.
        Ponta a ponta com login real (Supabase local): 36 de 36. Relatório:
        `docs/sprint-24/appsec/RELATORIO_SPRINT_24_2.md`.
      - A-01 e A-23 seguem **abertos na produção** até a autorização dela. A migração `20261127120000_sprint24_2.sql`
        não foi aplicada no HML nem na produção.
    - 24.3 em andamento: **projeto Supabase de homologação criado** (vazio). Migrações e base sintética lá só com o ok
      dela.
    - Testes controlados em paralelo não são interrompidos pela auditoria.
    - **Não alterar a produção nem iniciar a Sprint 25 sem autorização.**
  - A Vercel cria uma prévia a cada envio do branch. Sem `IA_AMBIENTE`, o código trata toda implantação na Vercel como
    produção.
- **AI Guardrails são requisito permanente** (26/11/2026): controles determinísticos no backend, independentes do
  modelo e ativos mesmo com o RAG desligado. Ver `docs/AI_GUARDRAILS.md`, `docs/SEGURANCA_IA.md`,
  `docs/MATRIZ_AUTONOMIA_IA.md`, `docs/ARQUITETURA_RAG.md` e `docs/AI_GATEWAY.md`.
  - Toda chamada de IA passa pelo AI Gateway (`src/lib/ia/`). Um teste garante que só `provedores/gemini.ts` importa o
    SDK. Erro em qualquer controle bloqueia a chamada (falha fechada).
  - Bloqueio emergencial: `IA_BLOQUEIO_EMERGENCIAL=sim` ou o cartão "Segurança da IA" em Configurações (só STI).
  - Contas de demonstração só por `IA_CONTAS_DEMONSTRACAO` (ids), nunca pelo perfil; ficam fora dos indicadores.
  - Mudou uma regra de guardrail? Atualize `VERSAO_POLITICA`, `docs/AI_GUARDRAILS.md` §3 e `testes/seguranca/`.
  - Política em 5 dimensões: provedor, finalidade e tarefa, classificação, ambiente, conta.
  - Gemini só com dados fictícios ou sintéticos até a validação institucional; a desativação para atendimento real é
    ativada em produção **só com autorização dela**.
  - Reversão segura: desligar a IA externa antes de voltar código; nunca voltar à v1.18.0 com a chave ativa.
  - Nenhum guardrail é infalível: diga isso nos relatórios.
- **Diretrizes da Sprint 24 (26/11/2026):** registradas em `docs/decisoes/REGISTRO_DE_DECISOES.md` (fonte das decisões
  de negócio e arquitetura). Plano v2 **aprovado com ajustes**: `docs/sprint-24/PLANO_SPRINT_24.md`. Pontos-chave:
  - RAG integrado com passos sempre literais do banco;
  - AI Gateway dentro do backend, com política de provedores e **sem fallback automático para provedor externo**;
  - meta de R$ 0 em APIs externas; avaliar modelos locais (Ollama: Llama, Qwen, Gemma, DeepSeek);
  - Gemini só nos fluxos autorizados (Decisão 4 pendente de validação institucional; até lá, só dados fictícios ou
    sintéticos nos fluxos de IA externa não autorizados);
  - papel **Curador do Conhecimento** (Sprint 27);
  - Demoday em 27/11/2026: dados fictícios mantidos até lá; depois, plano de remoção controlada, sem excluir nada em
    produção sem autorização expressa.
- Pendências: Sprint 15 (CAR), POPs da CSTI, exportação, e as recomendações de `docs/revisao-seguranca.md` (senhas
  vazadas, cadastro aberto no Supabase, duração da sessão).
- Gráficos: siga o guia de visualização (barras finas, uma cor por série, "Ver dados em tabela", cores validadas para
  daltonismo). Não há biblioteca de gráficos: são componentes HTML em `src/components/inteligencia/graficos.tsx`.
- Sprint 15 (fluxo do CAR) e os POPs da CSTI ficaram para a próxima etapa do MVP.
- Tags de versão: a responsável cria pelo Codespaces (o envio de tags é bloqueado no ambiente remoto).
- **Dados fictícios de apresentação** (`scripts/apresentacao/`, LEIA-ME lá): quando carregados, a produção tem chamados
  `INC-9001`+, 8 categorias e 3 procedimentos de exemplo e a faixa "Dados fictícios". Não os trate como dados reais
  e só aplique `remover.sql` quando a responsável pedir. A cópia dos testes antigos fica no schema `copia_testes`.
