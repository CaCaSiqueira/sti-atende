# STI Atende (SEMA-MT)

[![Verificação](https://github.com/CaCaSiqueira/sti-atende/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/CaCaSiqueira/sti-atende/actions/workflows/ci.yml)

**No ar:** https://sti-atende.vercel.app

Central de suporte de TI com assistente de IA nível 1: resolve problemas conhecidos via POP ou encaminha o chamado ao setor certo (GATI, CSTI, Infraestrutura) conforme o SLA.

## Stack (100% gratuita)

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4**: layout responsivo
- **Supabase**: banco Postgres com RLS (só o servidor acessa)
- **Gemini** (`gemini-3.5-flash-lite`, plano gratuito): IA do assistente, com fallback para regras locais
- **Vercel**: hospedagem, funções na região São Paulo (`gru1`), perto do banco

## Rodar localmente

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abra http://localhost:3000. Sem nenhuma chave do Supabase, o sistema abre em **modo demonstração** (veja [Modos de funcionamento](#modos-de-funcionamento)).

### Variáveis de ambiente (`.env.local`)

| Variável | Onde pegar |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Supabase > Project Settings > API Keys (chave **secreta**, só no servidor) |
| `SUPABASE_PUBLISHABLE_KEY` | Mesma tela (chave **publicável**, usada só para login/sessão) |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey (ou rode `scripts/definir-chave-gemini.ps1`, que grava sem exibir) |
| `GEMINI_MODEL` | Opcional; padrão `gemini-3.5-flash-lite` |
| `PERFIL_LOCAL` | Só no modo demonstração: simula um usuário logado (`externo`, `servidor` ou `sti`) para testar as telas de cada perfil |

O schema do banco está em `supabase/migrations/`. Os prints do erro ficam no Storage do Supabase, no bucket privado `prints` (criado pela migração da Sprint 5).

## Testes e verificação automática

Todo envio de código e todo pull request passam pela [verificação do GitHub](https://github.com/CaCaSiqueira/sti-atende/actions/workflows/ci.yml) (`.github/workflows/ci.yml`). O resultado (✓ ou ✗) aparece em cada commit, e o selo no topo mostra o da `main`.

| Etapa | O que comprova |
|---|---|
| Testes, tipos, lint e build | Regras de negócio (`npm test`), testes de fluxo do atendimento, do AI Gateway e do conjunto de referência (`npm run test:rag`), red teaming da IA (`npm run test:seguranca`), checagem de tipos, ESLint e build de produção |
| Segurança (Sprint 24.2) | Nenhum segredo no código nem no histórico (Gitleaks); bibliotecas de produção sem falha alta ou crítica (`npm audit`); análise do código (Semgrep CE, regras públicas); SBOM CycloneDX como artefato. Ver [`docs/DEVSECOPS.md`](docs/DEVSECOPS.md) |
| Banco de teste (PostgreSQL 17) | Todas as migrações aplicam em ordem num banco vazio; RLS ligado em todas as tabelas; o navegador não lê nem grava nada; bucket dos prints privado; limite de requisições com 20 chamadas simultâneas (passam exatamente as permitidas); regra de 24h do CAR com 10 pedidos simultâneos (só 1 aceito, os 9 com a mesma próxima liberação); "concluída" só com protocolo do serviço; funções sem acesso pelo navegador |

O banco de teste imita o que o Supabase já traz pronto (papéis `anon`, `authenticated` e `service_role` com as permissões padrão, `auth.users` e `storage.buckets`) e é apagado no fim. Nada toca o banco de produção. Para rodar no seu computador, com um PostgreSQL local:

```bash
BANCO_TESTE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:banco
```

Sem `BANCO_TESTE_URL`, os testes do banco aparecem como pulados.

**Testes de fluxo (`npm run test:rag`, Sprint 23):** rodam o código de servidor real do atendimento (`src/lib/atendimento.ts`
e o que ele usa) em modo memória, com dados fictícios, sem o Next.js. Só a resposta do Gemini é substituída, e cada
chamada que o app faz ao modelo é capturada (endereço e corpo completos). Assim os testes comprovam o que o usuário vê
**e** o que vai para a IA. Requisitos que ainda não existem ficam como `todo`: o teste roda de verdade, a falha aparece
no resultado como "REQUISITO AUSENTE" e não bloqueia o CI.

**Red teaming da IA (`npm run test:seguranca`, Sprint 24):** suíte permanente com dados fictícios, ligada ao OWASP Top 10
para LLM. Cobre injeção, vazamento, identidade, privilégio, conhecimento restrito, envio indevido, contaminação da
base, falhas e falsos positivos. Limitações conhecidas ficam como `todo` ("LIMITAÇÃO CONHECIDA").

**Tipos de teste (Sprint 24):**
- **simulação:** o modelo é substituído por respostas fixas; prova o código, não a qualidade do modelo;
- **integração:** Postgres local, servidor simulado do Ollama, navegador;
- **modelo real:** ainda não executado.

O RAG não é declarado homologado só com respostas simuladas.

## Como a IA decide

A IA **interpreta e redige**; o **código decide** setor e prioridade pelas regras de SLA. Toda chamada de IA passa pelo
**AI Gateway** (Sprint 24), que confere o bloqueio emergencial e a política, mascara os dados e valida a resposta. Se a IA
falhar, demorar mais de 8 s, estiver bloqueada, não for autorizada ou estiver sem chave, as regras locais assumem e o
chat mostra quem respondeu. A mensagem do usuário é tratada como dado (proteção contra *prompt injection*). Detalhes em
[AI Gateway e AI Guardrails](#ai-gateway-e-ai-guardrails-sprint-24).

| Comando | O que faz |
|---|---|
| `npm test` | Testes das regras de negócio: roteamento, SLA, perfis, permissões, histórico, imagens, modos e versão |
| `npm run test:banco` | Testes do banco: aplica todas as migrações num PostgreSQL de teste e testa as funções (precisa de `BANCO_TESTE_URL`) |
| `npm run test:rag` | Testes de fluxo do atendimento real em memória (RAG, Gateway, contrato do Ollama, conjunto de referência) |
| `npm run test:seguranca` | Red teaming da IA (guardrails), com dados fictícios |
| `npm run typecheck` | Checagem de tipos |
| `npm run lint` | ESLint |
| `npm run build` | Build de produção |
| `npm run lancar -- minor` | Lança uma versão nova (veja [Versionamento](#versionamento)) |

## Acesso para avaliação

As contas de demonstração usam dados fictícios. **Desde a Sprint 24.2, o login não tem acesso rápido** e nenhuma
senha fica no código nem neste documento (achado A-01 da auditoria): a senha é definida na hora de criar as contas e
entregue a quem for avaliar por um canal à parte. A produção atual (v1.18.0) ainda tem o acesso rápido até a
publicação da Sprint 24 e a decisão da responsável sobre essas contas.

| Perfil | E-mail | Vê |
|---|---|---|
| Usuário externo | `externo@example.com` | Assistente IA, Meus Chamados, Novo Chamado |
| Usuário interno (servidor da SEMA) | `interno@example.com` | O mesmo do externo, e informa o RP do equipamento |
| Equipe da STI | `sti@example.com` | Tudo: todos os chamados, Visão Geral e Configurações (Saúde do Sistema). Exige o aplicativo autenticador (MFA) |

O perfil fica em `app_metadata` (só o servidor altera), com os valores `externo`, `servidor` ou `sti`. O nome antigo `interno` (equipe de TI até a v1.0.0) continua valendo como `sti`. O `src/proxy.ts` exige login e bloqueia as rotas da STI para os demais; as APIs respondem 401/403. Criar ou atualizar as contas (a senha precisa ter 15 ou mais caracteres; não há senha padrão): `SENHA_DEMO=<senha> node --env-file=.env.local scripts/criar-usuarios-demo.mjs`.

## Perfis e permissões

| Ação | Usuário externo | Usuário interno | Equipe da STI |
|---|---|---|---|
| Ver chamados | Só os que abriu | Só os que abriu | Todos |
| Colunas da lista | Nº, assunto, solicitante, status | Nº, assunto, solicitante, status | + setor, responsável e RP |
| Status | Aberto / Em análise / Resolvido | Aberto / Em análise / Resolvido | Todos, incluindo "Aguardando terceiros" |
| Anexar print do erro (até 3) | Enquanto não resolvido | Enquanto não resolvido | Sempre |
| Informar o RP do equipamento | Nunca (equipamento não é da SEMA) | **Obrigatório** para abrir chamado de hardware (chat e formulário) | **Obrigatório** ao abrir chamado de hardware; corrige em qualquer chamado |
| Assumir chamado e mudar status | Não | Não | Sim (ao mudar ou concluir, pode incluir RP e print) |
| Concluir | Não | Não | Só com a **nota de solução** (mín. 10 caracteres), que o solicitante lê |
| Histórico do chamado | Linha do tempo de status, sem nomes da equipe | Linha do tempo de status, sem nomes da equipe | Completo: quem fez o quê e quando (abertura, assumir, status, RP, prints) |
| Filtros da lista | Busca | Busca | Busca + status, setor e "atribuídos a mim" |

- **RP** é o número de patrimônio do equipamento: só números. Sem ele, chamado de hardware de usuário interno ou da STI não abre (o chat pede antes de abrir; o formulário e a API recusam).
- **Sugestões do chat por perfil:** o usuário externo vê os sistemas que usa (SISFLORA, SIGA, CAR); o interno e a STI, os problemas de servidor (computador, internet, SIGPAS, CAR).
- **Reabrir** um chamado resolvido apaga a nota atual; o histórico guarda a anterior.
- **Chamado interno** é o aberto por servidor da SEMA ou pela STI; aparece marcado para a STI.
- **Equipamento e internet do cidadão** (usuário externo) não viram chamado: o chat, o formulário e a API orientam em linguagem simples (técnico de confiança ou operadora) e oferecem atalhos para os sistemas da SEMA. Se a mensagem citar um sistema (ex.: "meu computador não abre o SIGA"), vale o sistema: chamado na CSTI.
- As regras ficam em `src/lib/permissoes.ts` e valem nas telas e nas APIs. Chamado de outra pessoa responde "não encontrado".
- **Prints:** PNG, JPG ou WebP, conferidos pelos bytes do arquivo (não pela extensão). Imagens grandes são reduzidas no navegador antes do envio. Ficam em bucket privado e só abrem por `/api/anexos/[id]`, para quem pode ver o chamado.

## Telas

| Rota | Tela |
|---|---|
| `/assistente` | Assistente IA (entrada padrão) com POP do CAR e roteamento N1 |
| `/visao-geral` | Indicadores e volume por setor (STI) |
| `/chamados` | Meus Chamados (usuários) ou Consulta de Chamados (STI), em páginas de 50, com busca e filtros feitos no banco |
| `/chamados/[id]` | Página do chamado: solução, dados, prints, histórico e, para a STI, Assumir e Status (com RP, print e nota de solução), categoria técnica e chamados parecidos |
| `/chamados/novo` | Abertura manual com classificação automática, RP (hardware, usuário interno) e print do erro |
| `/catalogo` | Catálogo de Serviços (STI): o que o agente reconhece e para onde encaminha, com teste do reconhecimento |
| `/conhecimento` | Base de Conhecimento (STI): procedimentos oficiais que o agente oferece antes do chamado, com teste |
| `/inteligencia` | Inteligência de Chamados (STI): perguntas em linguagem natural, filtros, 8 indicadores, gráficos interativos, problemas recorrentes e tabela detalhada |
| `/categorias` | Categorias Técnicas (STI): classificação dos erros validada pela STI, teste da sugestão e sugestão em lote |
| `/configuracoes` | Saúde do Sistema ao vivo (atualiza a cada 15s) + Plano de Entrega (STI) |
| `/login` | Entrada com e-mail e senha |
| `/mfa` | Segundo fator da STI: inscrição do aplicativo autenticador (QR code) e código de 6 dígitos |
| `/conta` | Minha conta: troca de senha (todos os perfis) |

## App no celular (Sprint 22)

O STI Atende instala no celular como um app, sem loja de aplicativos e sem custo:

- **Android (Chrome ou Edge):** abra o site e toque em **Instalar** na faixa azul (ou menu ⋮ > Instalar app).
- **iPhone ou iPad (Safari):** toque em **Compartilhar** > **Adicionar à Tela de Início**. A faixa azul mostra o caminho.

Instalado, abre em tela cheia com o ícone da folha. No Android, segurar o ícone mostra os atalhos "Novo chamado" e
"Chamados". As atualizações chegam sozinhas a cada publicação.

**Barra de abas (só no celular).** Usuário externo e interno: Assistente, Meus chamados, Novo e Menu. STI: Assistente,
Chamados, Visão geral, Novo e Menu. **Menu** abre a gaveta de sempre, com as demais telas, o perfil, "Instalar app no
celular" e Sair. No computador e no tablet a barra lateral continua igual.

**Sem conexão.** Quando a internet cai, o app mostra a tela "Sem conexão" com "Tentar de novo". O service worker só faz
isso: **não guarda páginas nem dados de chamados no aparelho**.

| Arquivo | Papel |
|---|---|
| `src/app/manifest.ts` | Nome, cores, ícones e atalhos do app |
| `public/sw.js` e `public/offline.html` | Service worker (só a tela offline) e a tela "Sem conexão" |
| `public/icones/`, `src/app/apple-icon.png` | Ícones, gerados por `node scripts/gerar-icones.mjs` |
| `src/components/pwa/` | Registro do service worker e dica de instalação |
| `src/components/layout/abas.ts` | Quais telas viram aba no celular (com testes) |

O manifest, o service worker e a tela offline abrem sem login (`ARQUIVOS_APP` em `src/lib/perfil.ts`, só o caminho
exato): o navegador busca o manifest sem a sessão.

## Regras de roteamento (SLA)

| Situação | Destino | Prioridade |
|---|---|---|
| Erro no CAR | POP de sincronização (1x a cada 24h) ou CSTI | Média |
| Rede / internet / VPN | Coordenação de Infraestrutura | Urgente |
| Hardware / impressora / monitor | GATI | Média |
| Sistemas (SIGA: Responsabilização, Licenciamento, Hídrico, Fiscalização, Arrecadação; SIMLAM; SISFLORA; SIGPAS) / senha / "não consigo entrar" | CSTI | Média |
| Não identificado | Triagem N1 | Baixa |

Desde a Sprint 14, o setor e a prioridade vêm do **Catálogo de Serviços** (editável pela STI). As regras de
`src/lib/roteamento.ts` continuam como reserva para a intenção e casam palavras inteiras sem acento ("carregar" não
dispara o CAR).

## Modos de funcionamento

A regra fica em `src/lib/ambiente.ts` e vale para o proxy, as APIs, o acesso ao banco e a Saúde do Sistema.

| Situação | Modo | O que acontece |
|---|---|---|
| As três chaves do Supabase configuradas | Normal | Banco, login e Storage do Supabase |
| Nenhuma chave, fora da Vercel (computador local) | Demonstração | Chamados de exemplo em memória, sem login, faixa de aviso no topo. Nada é salvo |
| Nenhuma chave na Vercel, ou configuração incompleta em qualquer lugar | Bloqueado | Páginas e APIs respondem 503 "configuração incompleta"; `/api/health` mostra quais variáveis faltam (só os nomes) |

O sistema **nunca** cai para a memória em produção: se o banco configurado ficar fora do ar, as operações dão erro e a Saúde do Sistema mostra a falha.

### Dados fictícios para apresentação

Para apresentar o MVP, a produção pode receber dados fictícios (`scripts/apresentacao/`). Enquanto estiverem no ar, todas
as telas mostram a faixa **"Dados fictícios para apresentação"** (linha `apresentacao` da tabela `parametros`). Os
chamados fictícios vão de `INC-9001` em diante e são apagados, junto com as categorias e os procedimentos de exemplo,
por `scripts/apresentacao/remover.sql`.

## Limites de requisição

Login, chat, abertura e atualização de chamados, prints e sincronização do CAR têm limite por IP e por minuto. A contagem fica no Supabase (função `permitir_requisicao`, migração da Sprint 7): vale para todas as instâncias da Vercel e não zera quando uma reinicia. Se a checagem no banco falhar, a instância usa um limite em memória como reserva, em vez de liberar tudo. O limite em memória puro só é usado no modo demonstração.

## Sincronização do CAR

O assistente oferece o POP de sincronização quando reconhece erro no CAR. A regra "1 pedido a cada 24h por solicitante" é decidida de forma atômica no banco (função `solicitar_sincronizacao_car`, com trava por solicitante): pedidos simultâneos não passam juntos, e os recusados recebem a mesma próxima liberação.

| Estado | Quando |
|---|---|
| Solicitada (simulação) | Hoje, sempre: **não há integração real** (depende da rede interna da SEMA). O pedido só é registrado e o chat mostra o selo "Simulação" e avisa que nenhum dado do CAR foi atualizado |
| Em processamento | Com o adaptador real, quando o serviço do CAR aceita o pedido e devolve protocolo |
| Concluída | Só com protocolo devolvido pelo serviço (regra também no banco) |
| Falhou | Serviço com erro, ou resposta sem protocolo (não rastreável) |

Para ligar a integração, implemente `AdaptadorCar` (`src/lib/integracao-car.ts`) e devolva-o em `obterAdaptadorCar` (`src/lib/sync-car.ts`). O pedido simulado também conta para a regra de 24h.

## Conversa do Assistente IA

A conversa fica guardada no servidor (tabela `conversas`): o agente lembra o que já perguntou e não pergunta de novo.

- `POST /api/chat` `{ mensagem, conversaId? }` devolve uma **resposta estruturada**: texto, aviso, intenção, estado da conversa, dados pendentes (ex.: RP) e **ações disponíveis**. O navegador só exibe o que recebe.
- `POST /api/chat/acao` `{ conversaId, acao, valores? }` executa um botão. O servidor confere que a conversa é de quem chama, que a ação **foi oferecida** na última resposta e que não está em andamento: cinco cliques simultâneos em "Abrir chamado" abrem um chamado só.
- Ações reais: informar o RP (abre o chamado de equipamento), solicitar a sincronização do CAR, falar com analista do CAR, consultar os chamados e respostas prontas (atalhos).
- O usuário pode responder escrevendo: com o RP pendente, "o RP é 245871" vale como o campo preenchido. Outra frase é tratada como assunto novo.
- **Chamado preparado** (Sprint 16): nenhum chamado abre sem o usuário confirmar o resumo.
  1. Problema de sistema: pergunta a mensagem de erro, uma vez e só se ainda não foi escrita (botão "Não aparece mensagem"
     e o 📎 para anexar o print).
  2. Se a STI cadastrou um procedimento oficial para o problema, mostra os passos e a fonte e pergunta "Resolveu?".
     "Resolveu" encerra sem chamado; "Não resolveu" segue, registrando o que já foi tentado.
  3. Resumo: sistema afetado, **"Entendi assim"** (escrito pela IA a partir do texto, sem supor causa; com as regras se a IA
     falhar), descrição, mensagem de erro, o que já foi tentado, RP, setor e prazo. Escrever algo acrescenta à descrição;
     "Confirmar e abrir chamado" (ou "sim") abre; "Cancelar" (ou "não") não abre nada. O print vai para o chamado ao confirmar.
  - A mensagem de erro indicada pela IA só vale se estiver, de fato, no texto do usuário. O print não é lido pela IA.
- **Auditoria** (tabela `auditoria_atendimento`): o que o agente entendeu, o que decidiu e o que executou ou recusou, sem o texto da mensagem.

## Base de conhecimento

Tabela `procedimentos`, editada pela STI em **Base de Conhecimento** (`/conhecimento`). Cada procedimento é ligado a um
serviço do catálogo (o do sistema principal vale para os módulos) e tem título, **gatilhos** (mensagens de erro ou palavras,
com tolerância a erros de digitação), **passos**, **fonte oficial** (obrigatória), perfis e ativo.

- Quem escolhe o procedimento é o código, comparando os gatilhos com o relato e a mensagem de erro. A IA não escolhe nem
  escreve passos. **A base começa vazia**: sem procedimento, o agente vai direto ao resumo do chamado.
- `GET/POST /api/conhecimento`, `PUT /api/conhecimento/[id]` e `POST /api/conhecimento/testar` (só STI). Sem exclusão:
  desativar tira do atendimento. Vale no chat em até 30 segundos.
- O chamado guarda o **Sistema afetado** (`chamados.servico_id`), com filtro "Sistema" na Consulta da STI e campo opcional
  no chamado manual.

**Auditoria (Sprint 23): não era um RAG.** A recuperação era por palavras-gatilho, o procedimento aparecia literalmente
e o conteúdo da base **não ia ao Gemini** (comprovado capturando as chamadas reais). O material está em
[`docs/auditoria-rag/`](docs/auditoria-rag/RELATORIO_DIAGNOSTICO.md).

**Sprint 24: RAG fundamentado.** Ver [AI Gateway e AI Guardrails](#ai-gateway-e-ai-guardrails-sprint-24). Na base:
- cada procedimento tem **versão e histórico**, gravados pelo banco, e **tipo** (POP, artigo técnico…);
- tem também **público geral** (o que pode aparecer sem perfil), **classificação do dado** (real, teste, sintético,
  demonstração) e **envio externo permitido**;
- os campos novos ainda não estão no editor (Sprint 25) e ficam no padrão seguro: "não informado" e sem envio
  externo.

## AI Gateway e AI Guardrails (Sprint 24)

Documentos: [`docs/AI_GUARDRAILS.md`](docs/AI_GUARDRAILS.md), [`docs/AI_GATEWAY.md`](docs/AI_GATEWAY.md),
[`docs/ARQUITETURA_RAG.md`](docs/ARQUITETURA_RAG.md), [`docs/SEGURANCA_IA.md`](docs/SEGURANCA_IA.md) e
[`docs/MATRIZ_AUTONOMIA_IA.md`](docs/MATRIZ_AUTONOMIA_IA.md). **Nenhum guardrail é infalível.**

- **AI Gateway** (`src/lib/ia/`): único caminho até um modelo.
  - Antes de chamar: bloqueio emergencial → provedor da tarefa → política (provedor, tarefa, classificação da
    informação, ambiente, conta) → mascaramento.
  - Erro em qualquer controle bloqueia a chamada.
  - Depois de chamar: tempo limite de 8 s, esquema validado e dados pessoais mascarados na saída.
  - Registra `chamada_ia` (sem texto) e os eventos de segurança.
  - **Nunca troca sozinho para outro provedor externo.**
- **Política conservadora** (única desde a versão 1.1; o antigo "legado" foi retirado):
  - em produção, só **contas de demonstração** usam o provedor externo; conta real usa as regras locais;
  - ao provedor externo só vai **conhecimento sintético** controlado;
  - **na dúvida, bloqueia**: texto livre com sinais de dado real (CPF, nome, endereço, contato, credencial) não vai
    ao externo, nem em conta de demonstração;
  - conteúdo restrito à STI nunca vai ao externo.
- **Guardrails** (`src/lib/guardrails/`, política "1 (Sprint 24)"):
  - entrada: mascaramento, senha retirada com aviso, injeção, pedido das instruções (resposta fixa), identidade e
    privilégio alegados;
  - recuperação: autorização antes da pontuação, bloqueio sem perfil, real × demonstração, POP prevalece;
  - conhecimento: **procedimento com instrução suspeita ou orientação perigosa não é mostrado** (nem com a IA
    desligada); o caso vai para atendimento humano e o original fica guardado;
  - saída: fontes, consistência, passos próprios, ação não executada, orientação perigosa, vazamento.
  - Ativos com o RAG desligado (`RAG_GERACAO=desligado`).
- **Resposta fundamentada:**
  - o código escolhe o procedimento;
  - a IA escreve só uma explicação curta;
  - os passos são os do banco;
  - o chat mostra o selo "Explicação gerada por IA a partir do procedimento oficial" e a versão.
  - Tipos de resposta: `fundamentada`, `procedimento_literal`, `sem_conhecimento_recuperado`, `pedido_informacao`,
    `ausencia_conhecimento`, `falha_tecnica`, `modelo_indisponivel`, `encaminhamento_humano`.
- **Bloqueio emergencial (AI Kill Switch):**
  - variável `IA_BLOQUEIO_EMERGENCIAL=sim`, ou o cartão **Segurança da IA** em Configurações (só STI, com motivo,
    vale na hora na instância que ligou e em até 3 s nas outras; a resposta que chega depois do bloqueio é descartada);
  - bloqueada, nenhuma chamada a modelo sai e o atendimento segue sem IA;
  - se não for possível ler o estado do bloqueio, a IA fica desligada.
- **Contas de demonstração:**
  - identificadas pelo identificador da conta (`IA_CONTAS_DEMONSTRACAO`), nunca pelo perfil nem pelo texto;
  - só recebem conhecimento fictício;
  - ficam fora dos indicadores operacionais;
  - o mascaramento vale para elas.
- **Registros:**
  - `eventos_seguranca_ia` e `rag_rastros`, sem textos originais;
  - retenção de 90 dias, configurável na tabela `parametros`;
  - limpeza diária com agregados por dia;
  - retenção excepcional de evidências de incidente, com motivo;
  - `auditoria_consultas_ia` para cada consulta e mudança administrativa.
  - API: `GET/POST /api/ia/seguranca` (só STI).
- **Ollama** (modelo local): adaptador pronto, só com teste de contrato contra servidor simulado.
  - Em produção, só com autorização expressa e em rede privada.
  - Instalação: [`docs/OLLAMA_INSTALACAO.md`](docs/OLLAMA_INSTALACAO.md).
- **Reversão segura:** primeiro desligar a IA externa (bloqueio ou provedor `nenhum`), depois voltar o código.
- **Evidências e impacto de cada etapa:** [`docs/sprint-24/IMPACTO_E_EVIDENCIAS.md`](docs/sprint-24/IMPACTO_E_EVIDENCIAS.md).

## Inteligência de Chamados: regras dos indicadores

Só a equipe da STI, vendo tudo. Regras na versão "4 (Sprint 24)", em `src/lib/analise/indicadores.ts` e
`src/lib/analise/agente.ts`, com testes contra
uma base conhecida e contra consultas SQL de referência (`supabase/testes/analise.test.ts`).

| Regra | Definição |
|---|---|
| Período | Pela data de abertura, no horário de Cuiabá; início e fim incluídos |
| Aberto | Status "aberto" (ninguém assumiu) |
| Em andamento | "Em análise" + "aguardando terceiros" (também separados) |
| Resolvido | Status "resolvido" |
| Cancelado | Não existe para chamado. O "Cancelar" do chat acontece antes de existir chamado: é desfecho do atendimento |
| Reaberto | Depois de "resolvido" no histórico, veio outro status. Conta um chamado só, com a marca de reaberto |
| Tempo de resolução | Da abertura à última resolução, em horas corridas, só dos resolvidos |
| SLA | Resolvido dentro do prazo da prioridade (urgente 4h, alta 8h, média 24h, baixa 72h) = cumprido; aberto e fora do prazo = violado; % = cumpridos ÷ (cumpridos + violados). Aberto dentro do prazo não entra no % |
| Sem sistema ou tipo | Grupo "Não informado": nunca é descartado nem distribuído entre os outros |
| Recorrência | 3 ou mais chamados do mesmo grupo dentro de 30 dias (configurável na tabela `parametros`). Grupo = a mesma **categoria técnica**; sem categoria, o mesmo sistema e o mesmo tipo de erro. Cada chamado entra em um grupo só. Sem categoria, sistema ou tipo não forma grupo. Com "Só classificações validadas", só a categoria validada forma grupo |
| Categoria técnica | Uma por chamado, cadastrada pela STI. **Sugerida** (pelas regras, com confiança e gatilho) ou **validada** (confirmada ou corrigida pela STI). Sem categoria = "Não classificado", nunca descartado. Com "Só classificações validadas", a sugerida conta como "Não classificado" |
| Atendimento | Cada assunto dentro de uma conversa do agente (tabela `atendimentos`), com o desfecho: chamado aberto, resolvido por procedimento, orientado, cancelado, sincronização do CAR ou em andamento. Em andamento parado há mais de 24h (configurável) = abandonado |
| Resolvido pela IA | Só o atendimento em que o usuário tocou em "Resolveu" num procedimento oficial. Orientação ao cidadão conta à parte |
| Desfechos do agente | Cada atendimento tem um desfecho só; as taxas (resolvido pela IA, orientado, virou chamado, cancelado, abandonado, em andamento) são sobre todos os atendimentos do período e somam 100%. "Sem abrir chamado" = resolvidos + orientados |
| Perguntas por atendimento | Média das perguntas de esclarecimento do agente nos atendimentos encerrados (sem os em andamento e abandonados) |
| Procedimento oferecido | Resolveu (tocou em "Resolveu"), não resolveu (o atendimento seguiu para o chamado) ou sem resposta (cancelou ou abandonou). Taxa = resolveu ÷ (resolveu + não resolveu) |
| Acerto da sugestão de categoria | Primeira sugestão das regras em cada chamado filtrado e a primeira decisão da STI depois dela: confirmada (mesma categoria), corrigida ou retirada. Acerto = confirmadas ÷ (confirmadas + corrigidas + retiradas); as que aguardam não entram |
| Sem duplicação | Chamado conta pela tabela de chamados. O atendimento que gerou chamado aponta para ele (um chamado nasce de no máximo um atendimento) |
| Filtros do agente | Nos atendimentos valem período, sistema e tipo de erro; situação, prioridade, setor, analista, origem e texto são de chamado |
| Busca de texto | Título, descrição e mensagem de erro; cada palavra (3+ letras) tem de aparecer, sem acento e tolerando erro de digitação |
| Dados de demonstração (Sprint 24) | Chamados e atendimentos das **contas de demonstração** (identificadas pela conta, no servidor) ficam marcados e **fora dos indicadores operacionais**. Registros antigos ficam "não informado" e continuam contando (inclusive os dados fictícios da apresentação, até o plano de remoção depois do Demoday) |

- `GET /api/inteligencia/opcoes`: opções dos filtros, período padrão (últimos 30 dias) e parâmetros.
- `POST /api/inteligencia/consulta` `{ filtros, tabela }`: cartões, gráficos (por sistema, por tipo de erro, por categoria
  técnica, evolução, situação, equipe, recorrências) e a página da tabela, todos sobre o mesmo conjunto de chamados. Sem descrição nem solicitante na
  resposta. Período de até 2 anos e até 5.000 chamados por consulta (com aviso de corte); 30 consultas por minuto.
- O chamado do chat guarda o tipo de problema, a mensagem de erro e a conversa de origem.

**Tela** (`/inteligencia`, menu "Inteligência de Chamados", só STI):

- Filtros em uma linha, acima de tudo o que afetam: período (7, 30, 90 dias, este mês, mês passado ou datas), sistema,
  tipo de erro, categoria técnica, situação, prioridade, setor, analista, origem, busca por texto e "Só classificações
  validadas". Cada filtro aparece como etiqueta
  removível; "Limpar filtros" volta aos últimos 30 dias.
- 8 cartões (total, abertos, em andamento, resolvidos, tempo médio, SLA cumprido, erros recorrentes e resolvidos pela
  IA sem chamado), cada um com a regra de cálculo no ícone de informação.
- Gráficos: chamados por sistema, erros mais frequentes, evolução no período, situação, desempenho por setor e
  problemas recorrentes. **Clicar filtra a tela toda** (clicar de novo tira o filtro). Cada gráfico tem "Ver dados em
  tabela". Cores validadas para daltonismo e contraste.
- "Erros mais frequentes" alterna entre categoria técnica e tipo de erro, e mostra quantos chamados estão validados,
  só sugeridos e sem categoria. "Problemas recorrentes" mostra, para cada grupo, setor, resolvidos, tempo médio, quantos
  têm solução documentada e uma **sugestão** (documentar a solução ou cadastrar um procedimento oficial). É sugestão
  para a STI, não decisão automática.
- Tabela com ordenação por coluna (inclusive categoria; a só sugerida aparece marcada), páginas de 20 e link para o
  chamado; no celular, vira lista.
- Ao mudar um filtro, a tela anterior fica visível (mais clara) até chegar a nova. Mensagens de erro e de "sem
  chamados" com o que fazer.

## Efetividade do Assistente IA

Aba **"Assistente IA"** da Inteligência de Chamados (só STI), com o mesmo período e os filtros de sistema e tipo de erro:
atendimentos, resolvidos pela IA, sem abrir chamado, viraram chamado, abandonados, perguntas por atendimento,
interpretados pela IA (x regras) e acerto da sugestão de categoria; gráfico dos desfechos; tabela dos procedimentos
oficiais (oferecido, resolveu, não resolveu, sem resposta, taxa); sugestão automática de categoria (confirmadas,
corrigidas, retiradas, aguardando); perguntas em linguagem natural (IA x regras, recusas e **por que a IA não foi
usada**: sobrecarga do Google, limite de uso, demora, formato). Regras na tabela acima; `POST /api/inteligencia/agente`.

## Escala, desempenho e segurança (Sprint 21)

- **Consulta de Chamados e Meus Chamados** em páginas de 50, com busca (número, assunto, solicitante e RP, sem acento)
  e filtros feitos **no banco** (`/api/chamados/lista`, por POST desde a Sprint 24.2; coluna `busca` calculada pelo banco). Antes, a lista trazia
  só os 200 mais recentes e buscava entre eles.
- **Visão Geral** e a lista de analistas leem o banco inteiro em páginas (antes: limite de 1.000 linhas por pedido).
- **Teste com 5.000 chamados** em produção (temporário, `scripts/desempenho/`): resultados em `docs/revisao-seguranca.md`.
- **Revisão de segurança:** relatório em `docs/revisao-seguranca.md`. Cabeçalhos de proteção do navegador (sem moldura
  de outro site, nosniff, referrer, permissões, HTTPS), cookie da sessão só no servidor (httpOnly, secure, lax) e limite
  de uso em todas as leituras sensíveis.

## Segurança da aplicação (Sprint 24.2)

Resultado da auditoria AppSec (Sprint 24.1, OWASP ASVS Nível 2) e do tratamento (24.2). Política completa:
[`docs/SEGURANCA_APLICACAO.md`](docs/SEGURANCA_APLICACAO.md). Relatório:
[`docs/sprint-24/appsec/RELATORIO_SPRINT_24_2.md`](docs/sprint-24/appsec/RELATORIO_SPRINT_24_2.md). Nenhum controle é
infalível.

- **MFA da STI:** aplicativo autenticador (TOTP do Supabase) obrigatório para o perfil STI. Sem o segundo fator, a STI
  só vê `/mfa`, e as APIs respondem 403. O TOTP precisa estar ligado no projeto Supabase.
- **Sessão:** termina 8 h depois do login ou depois de 1 h sem uso (`SESSAO_MAX_HORAS`, `SESSAO_INATIVIDADE_MIN`).
  Cookie `__Host-sti-sessao` em produção, httpOnly, Secure e SameSite=Lax. "Sair" encerra todas as sessões da conta e
  limpa os dados do app no navegador.
- **Senha:** troca em "Minha conta", com a senha atual. Nova senha de 8 a 64 caracteres (recomendado 15), fora das
  3.000 mais comuns e sem palavras do contexto (`src/lib/senha.ts`). Senha esquecida: a STI redefine depois de
  confirmar a identidade.
- **Proxy:** recusa pedido que altera dados vindo de outro site (403) e volta ao login só para endereços do próprio
  site.
- **Política de scripts (CSP)** em todas as páginas, e política própria (`sandbox`) para os prints.
- **Eventos de segurança** (login, saída, MFA, troca de senha, acesso negado) na tabela `eventos_seguranca_app`, sem
  senha, e-mail nem IP em claro, por 90 dias (migração `20261127120000_sprint24_2.sql`).
- **`/api/health`:** o público vê só status, versão e hora; os detalhes ficam para a STI com MFA ou para o agendamento
  (`CRON_SECRET`).
- **Lista de chamados por POST** (`/api/chamados/lista`): a busca não vai mais no endereço.

## Perguntas em linguagem natural

No topo da Inteligência de Chamados (só STI): **"O que você deseja saber sobre os chamados?"** (ex.: "Qual sistema teve
mais chamados este mês?", "Como está o SLA da CSTI?", "O tempo médio melhorou em relação ao mês passado?").

- **A IA só interpreta.** O Gemini preenche um formulário fixo (saída estruturada): o que medir (quantidade, tempo médio,
  SLA, ranking, evolução, recorrências, Assistente IA, reabertos, lista), período, sistemas, categorias, situação,
  prioridade, setor, analista, origem e comparação com o período anterior. **Nunca escreve SQL** e não acessa o banco.
- **O código confere** cada campo (só sistemas, categorias e analistas que existem; período de até 2 anos e não futuro).
  Valor desconhecido vira "não encontrei", nunca "todos".
- **A conta é a da tela** (`analisar` em `src/lib/analise/servico.ts`) e **a resposta é escrita pelo código**
  (`redigirResposta`): a IA nunca escreve números. "Como entendi a pergunta" mostra os filtros aplicados e de onde veio a
  interpretação; "Aplicar na tela" leva os filtros para o painel; clicar no gráfico da resposta também filtra.
- **Recusa** pedidos de alterar, apagar, fechar, criar ou atribuir chamados, dados pessoais e comandos de banco (a
  recusa vale mesmo antes de chamar a IA).
- **Sem IA** (sem chave, erro, resposta fora do formato ou mais de 8 s): regras locais entendem as perguntas comuns.
- **Registro** (tabela `consultas_inteligencia`): quem perguntou, quando, como o sistema entendeu e o resultado, **sem o
  texto da pergunta** (a busca por texto fica só como "sim/não").
- `POST /api/inteligencia/pergunta` `{ pergunta }` (3 a 300 letras), só STI, 12 perguntas por minuto.
- Regras em `src/lib/analise/pergunta.ts` (puras, testadas com as perguntas de referência).

## Categorias técnicas e chamados parecidos

Tabela `categorias_problema`, editada pela STI em **Categorias Técnicas** (`/categorias`): nome (o código é gerado do
nome e não muda), sistema (ou todos; a do sistema principal vale para os módulos), descrição, **gatilhos** e ativa.
Começa vazia: sem categorias, a recorrência continua por sistema e tipo de erro.

- **Sugestão automática** (regras, sem IA): ao abrir o chamado (chat ou manual), os gatilhos são procurados no título, no
  relato e na mensagem de erro, com tolerância a erros de digitação. As linhas que o próprio sistema escreve na descrição
  (entendimento, sistema afetado, procedimentos tentados) ficam de fora, para não gerar sugestão falsa. Confiança: 0,8
  com acerto exato e 0,6 com erro de digitação, +0,1 se a categoria é do sistema do chamado. Sem gatilho, fica "Não
  classificado". Falha na sugestão não impede o chamado.
- **Correção humana** (página do chamado, só STI): confirmar a sugestão, corrigir para outra categoria ou tirar a
  categoria. Fica "validada" e a sugestão automática nunca passa por cima de uma decisão da STI.
- **Histórico** (tabela `classificacoes_chamado`): cada sugestão, confirmação, correção e remoção, com origem (regras ou
  pessoa), confiança, gatilho, quem fez e quando.
- **Sugestão em lote**: botão na tela de categorias para os chamados ainda sem categoria (até 500 por vez), sem mexer
  nos que a STI já decidiu.
- **Chamados parecidos** (página do chamado, só STI): até 5 dos últimos 180 dias, por categoria (validada pesa mais),
  mesmo sistema e tipo de erro, e palavras em comum (semelhança de termos, sem busca vetorial). Cada um mostra o motivo.
  **Semelhança não é causa confirmada.**
- APIs (só STI): `GET/POST /api/categorias`, `PUT /api/categorias/[id]`, `POST /api/categorias/testar`,
  `POST /api/categorias/sugerir` e `PUT /api/chamados/[id]/categoria`. Sem exclusão: desativar tira das sugestões e da
  escolha, e mantém os chamados já classificados e o histórico.

## Catálogo de serviços

Tabela `catalogo_servicos`, editada pela STI em **Catálogo de Serviços** (`/catalogo`). Para cada serviço: nome, módulo de
qual sistema, tipo (CAR, sistema, equipamento, rede), **sinônimos** e **expressões populares**, **pergunta de
esclarecimento**, dados obrigatórios, **ações** que o agente pode oferecer, integração, **setor e equipe responsáveis**,
**prioridade (SLA)**, para quais perfis aparece como opção, ordem e ativo.

- **Reconhecimento** (`src/lib/catalogo.ts`): palavras inteiras, sem acento, e **tolerância a erros de digitação**
  ("sisflroa" → SISFLORA, "siga licensiamento" → SIGA - Licenciamento, "sis flora" → SISFLORA). Palavras de até 4 letras
  só valem exatas, e o nome sozinho não conta ("siga os passos" não é o SIGA). A IA recebe o catálogo e indica o serviço;
  o código confere com o que o catálogo reconheceu sozinho.
- **Pergunta de esclarecimento**: falou de um sistema sem dizer qual ("o sistema da fazenda está dando erro") → "Em qual
  sistema?" com os sistemas ativos do perfil como botões e "Outro sistema". Citou o SIGA sem o módulo → "Em qual módulo do
  SIGA?" com os 5 módulos e "Não sei o módulo". Responder escrevendo ("hidrico", "SIGA", "outro") vale como o botão.
- O chamado leva o sistema no assunto ("SIGA - Licenciamento: ...") e o serviço e o responsável na descrição.
- `GET/POST /api/catalogo`, `PUT /api/catalogo/[id]` e `POST /api/catalogo/testar` (só STI). Não há exclusão: desativar
  tira o serviço do reconhecimento e dos botões. Uma edição vale no chat em até 30 segundos (cache por instância).

## Agentes e orquestração

Em Configurações (só STI), a seção "Agentes e orquestração" mostra como uma mensagem do Assistente IA vira atendimento:

| Agente | Papel |
|---|---|
| Assistente IA (Gemini) | Interpreta a mensagem e escreve a resposta (até 8 s) |
| Regras locais | Reserva: assumem se a IA falhar, demorar ou estiver sem chave |
| Catálogo de serviços | Reconhece o serviço (mesmo com erro de digitação) e pergunta o que falta |
| Roteador de SLA | Decide setor e prioridade pelo catálogo (o código, nunca a IA) |
| Abertura de chamados | Grava o chamado, exige RP em hardware de equipamento da SEMA, registra o histórico |
| POP do CAR | Pedido de sincronização, 1 a cada 24h (simulação, sem integração) |
| Proteções | Limite de tentativas e permissões por perfil |

- **Estado ao vivo** de cada agente (`GET /api/orquestracao`), com a atividade do chat nos últimos 7 dias (quantos a IA interpretou, quantos ficaram com as regras, por setor).
- **Diagrama** do fluxo, com o caminho do último teste destacado.
- **Testar a orquestração** (`POST /api/orquestracao/simular`): passa a mensagem pela IA de verdade e pelo mesmo caminho do chat, simulando o perfil escolhido, mas **não cria chamado**. Limite de 10 testes por minuto.
- A decisão final (POP do CAR, orientar o cidadão sem chamado, perguntar o sistema, pedir RP ou abrir chamado) fica em `src/lib/orquestracao.ts` e é a mesma usada pelo chat: a demonstração não diverge do sistema.

## Saúde do sistema

`GET /api/health` devolve o status da aplicação, do banco e da IA, com latência, versão, commit e ambiente. Responde 503 quando algum serviço configurado falha.

A Vercel chama essa rota uma vez por dia (cron em `vercel.json`). A consulta real ao banco conta como uso, mas **uma
consulta por dia não basta**: em 16/12/2026 o Supabase pausou o projeto mesmo assim (registro de decisões, entrada de
16/12). Por isso, desde 16/12 a verificação **"Produção no ar"** do GitHub (`.github/workflows/producao-no-ar.yml`)
chama a mesma rota a cada 6 horas e falha, com e-mail do GitHub, se ela não responder 200. Para testar o aviso: *Actions →
Produção no ar → Run workflow*, com "Simular falha". Projeto pausado volta pelo painel do Supabase (*Resume project*)
em até 90 dias, com os dados preservados.

## Estrutura

```
docs/            protótipo aprovado (Sprint 0) e prompt original
src/app/(app)/   telas (layout com barra lateral)
src/app/api/     rotas de API (health)
src/components/  componentes React por área (chat, chamados, saude, layout)
src/lib/         regras de negócio e acesso a dados (roteamento, chamados, health, sprints, versao)
src/types/       tipos compartilhados
```

## Sprints

| Sprint | Entrega | Versão | Status |
|---|---|---|---|
| 0 | Protótipo HTML (`docs/prototipo.html`) | (incluída na 0.1.0) | ✅ |
| 1 | Setup Next.js, Tailwind, Git, rota de saúde | 0.1.0 | ✅ |
| 2 | Telas do protótipo em React, roteamento testado, Saúde ao vivo | 0.2.0 | ✅ |
| 3 | Supabase com RLS, IA Gemini com fallback, SLA no servidor | 0.3.0 | ✅ |
| 4 | Login por perfil, deploy na Vercel (São Paulo), testes de permissão | 0.4.0 | ✅ |
| 5 | Perfis externo/interno/STI, RP do equipamento, print do erro, atendimento pela STI | 1.1.0 | ✅ |
| 6 | Histórico do chamado, nota de solução, filtros da STI, banco sempre ativo | 1.2.0 | ✅ |
| 7 | Limites de requisição no banco, sistema bloqueado sem configuração completa | 1.3.0 | ✅ |
| 8 | Verificação automática no GitHub e testes do banco (migrações e funções) | 1.4.0 | ✅ |
| 9 | CAR: regra de 24h atômica, estados da sincronização e aviso de simulação | 1.5.0 | ✅ |
| 10 | Ajustes do teste: sugestões por perfil, sistemas do público, RP obrigatório em hardware, legendas | 1.6.0 | ✅ |
| 11 | Agentes e orquestração na Saúde do Sistema (estado ao vivo, diagrama e teste) | 1.7.0 | ✅ |
| 12 | Equipamento e internet do cidadão: orientação em linguagem simples, sem chamado | 1.8.0 | ✅ |
| 13 | Conversa com estado: resposta estruturada, ações oferecidas pelo servidor, auditoria | 1.9.0 | ✅ |
| 14 | Catálogo de serviços configurável, intenções com tolerância a erros e pergunta do sistema | 1.10.0 | ✅ |
| 15 | Fluxo do CAR (pendências ou mensagem de erro, número do CAR, regra por cadastro) | — | Próxima etapa do MVP |
| 16 | Base de conhecimento, chamado preparado com confirmação e sistema afetado | 1.11.0 | ✅ |
| 17 | Inteligência de Chamados: modelo analítico (regras, atendimentos do agente, API) | 1.12.0 | ✅ |
| 18 | Inteligência de Chamados: tela (filtros, cartões, gráficos, tabela) | 1.13.0 | ✅ |
| 19 | Erros e recorrência (categorias técnicas, correção humana, parecidos) | 1.14.0 | ✅ |
| 20 | Perguntas em linguagem natural sobre os chamados | 1.15.0 | ✅ |
| 21 | Efetividade do agente e validação (desempenho e segurança) | 1.16.0 | ✅ |
| 22 | App no celular: instalável, barra de abas e tela "Sem conexão" | 1.17.0 | ✅ |
| 23 | Auditoria do RAG: testes de fluxo, homologação, produção controlada e arquitetura revisada | 1.18.0 | ✅ |
| 24 | RAG funcional com AI Guardrails e AI Gateway (consistência, mascaramento, bloqueio emergencial, versões, eventos de segurança; política 1.2) | — | Implementação concluída no branch `sprint-24`; segue nas 24.1 a 24.5 |
| 24.1 | Auditoria AppSec (OWASP ASVS Nível 2, API Security Top 10, Top 10 for LLM, NIST SSDF) | — | ✅ Feita em 27/11 no branch: 25 achados, 1 crítico e 1 alto ([relatório](docs/sprint-24/appsec/RELATORIO_APPSEC.md)) |
| 24.2 | Tratamento das vulnerabilidades (críticas e altas antes da publicação) e verificações contínuas no GitHub ([DevSecOps](docs/DEVSECOPS.md)) | — | ✅ Feita em 27/11 no branch: crítico e médios corrigidos no código; produção depende de autorização ([relatório](docs/sprint-24/appsec/RELATORIO_SPRINT_24_2.md)) |
| 24.3 | Ambiente segregado de homologação | — | Em andamento (banco de homologação criado em 27/11) |
| 24.4 | Homologação técnica, funcional, de segurança e da IA ([`docs/sprint-24/homologacao/`](docs/sprint-24/homologacao/)) | — | Planejada |
| 24.5 | Security Gate, aceite institucional e publicação autorizada | — | Planejada |
| 25 | Central de Governança de IA: RAG Inspector e Guardrails Monitor (tela da STI), provedores e limites de consumo, Ollama real | — | Planejada |
| 26 | Busca híbrida e avaliação de embeddings | — | Planejada |
| 27 | Curador do Conhecimento: evolução da base com curadoria humana | — | Planejada |
| 28 | Indicadores reais de efetividade e resolutividade | — | Planejada |
| 29 | Avaliação automatizada da qualidade das respostas | — | Planejada |
| 30 | Gestão do catálogo de serviços e SLAs | — | Proposta (27/11), a priorizar |
| 31 | Integração com Redmine ou GovFlow | — | Proposta (27/11), a priorizar; depende da ferramenta e da rede da SEMA |
| 32 | Orquestração N1, N2 e N3 | — | Proposta (27/11), a priorizar |

A versão **1.0.0** é a primeira estável: plano de entrega concluído e sistema no ar.

## Versionamento

O projeto segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/) (`MAIOR.MENOR.CORREÇÃO`). A versão fica no `package.json` e aparece na barra lateral, na Saúde do Sistema e em `/api/health`. O histórico está no [CHANGELOG.md](CHANGELOG.md).

| Mudança | Exemplo | Versão |
|---|---|---|
| Correção sem mudar o comportamento esperado | Ajuste de texto, bug no roteamento | `1.0.0` → `1.0.1` (`patch`) |
| Funcionalidade nova, compatível | Nova tela, nova regra de SLA, nova sprint | `1.0.0` → `1.1.0` (`minor`) |
| Mudança que quebra algo existente | Rota de API removida ou renomeada, migração que exige ação manual | `1.0.0` → `2.0.0` (`major`) |

As mensagens de commit seguem os [Conventional Commits](https://www.conventionalcommits.org/pt-br/), que indicam o tipo de versão: `fix:` pede `patch`, `feat:` pede `minor` e `feat!:` ou `BREAKING CHANGE:` pede `major`. Já `docs:`, `test:` e `chore:` sozinhos não exigem versão nova.

**No dia a dia:** a cada mudança relevante, anote uma linha em `## [Não publicado]` no `CHANGELOG.md`, nas seções Adicionado, Alterado, Corrigido ou Removido.

**Para lançar uma versão:**

```bash
npm run lancar -- minor
git push --follow-tags
```

O primeiro comando aceita `patch`, `minor` ou `major`. Ele transforma o "Não publicado" na nova versão com a data de hoje, atualiza o `package.json` e o `package-lock.json`, faz o commit `chore(release): vX.Y.Z` e cria a tag `vX.Y.Z`. Ao receber a tag, o GitHub cria a release com as notas do CHANGELOG (`.github/workflows/release.yml`). O `npm test` falha se a versão do `package.json` não tiver entrada no CHANGELOG.
