# Changelog

Todas as mudanças relevantes do STI Atende ficam registradas aqui, da mais nova para a mais antiga.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o
[Versionamento Semântico](https://semver.org/lang/pt-BR/). Veja a seção "Versionamento" do README.

## [Não publicado]

Sprint 24: RAG funcional com AI Gateway e AI Guardrails. **Exige a migração
`supabase/migrations/20261126120000_sprint24.sql`** (só acrescenta; aplicar ANTES de publicar o código). A política
conservadora é o comportamento padrão. **Na versão 1.2, em produção, nenhuma conta usa o Gemini**, nem as de
demonstração (classificação, "Entendi assim" e explicação passam às regras locais e ao procedimento literal).

**Sprint 24.2 (segurança da aplicação, auditoria AppSec): exige também a migração
`supabase/migrations/20261127120000_sprint24_2.sql`** (só acrescenta; aplicar depois da 24 e antes do código). Ao
publicar:
- **todos entram de novo**, porque o cookie da sessão mudou de nome;
- a STI configura o MFA no primeiro acesso;
- configurar `CRON_SECRET` e, no Supabase, ligar o MFA por TOTP.

### Segurança (Sprint 24.2)

- **Login sem contas expostas (A-01):** sem acesso rápido nem senha de conta de demonstração no código do navegador; o
  script das contas exige `SENHA_DEMO`. O README não traz mais a senha.
- **MFA da STI (A-03):** aplicativo autenticador (TOTP do Supabase) obrigatório para o perfil STI, na tela `/mfa`.
- **Sessão (A-04):** termina 8 h depois do login ou depois de 1 h sem uso. O cookie da sessão vale até 8 h, usa o
  prefixo `__Host-` (A-09) e "Sair" envia `Clear-Site-Data` (A-12).
- **Minha conta (A-05, A-06):** troca de senha com a senha atual, política de 8 a 64 caracteres, recusa das 3.000
  senhas mais comuns e de palavras do contexto, e encerramento das outras sessões.
- **Registros de segurança (A-10):** tabela `eventos_seguranca_app` com login, saída, MFA, troca de senha e acesso
  negado, sem dado pessoal (IP pseudonimizado).
- **Navegador:**
  - política de scripts completa (A-07);
  - CSP `sandbox` própria dos prints (A-08);
  - pedidos que alteram dados só da própria origem (A-19);
  - retorno depois do login só para o próprio site (A-02).
- **APIs:**
  - `/api/health` público só com status, versão e hora (A-11);
  - lista de chamados por POST, com a busca fora do endereço (A-25);
  - `/api/eu` sempre dinâmica (A-14).
- **DevSecOps:** etapa "Segurança" no GitHub (Gitleaks, npm audit, Semgrep CE e SBOM CycloneDX).
- **Documentos:** `docs/SEGURANCA_APLICACAO.md` (A-22) e `docs/DEVSECOPS.md`.

### Adicionado

- **AI Gateway** (`src/lib/ia/`): toda chamada de IA passa por ele. Ele confere o bloqueio emergencial e a política
  (provedor, tarefa, classificação da informação, ambiente e conta), mascara, aplica o tempo limite, valida a saída e
  registra. Falha em qualquer controle bloqueia a chamada. Não há troca automática de provedor.
- **AI Guardrails** (`src/lib/guardrails/`):
  - mascaramento de CPF, CNPJ, CAR, e-mail, telefone, CEP, endereço com número, senhas, tokens e chaves;
  - detectores de injeção, de pedido das instruções internas, de identidade e de privilégio alegados;
  - validação da saída: fontes, consistência com o conteúdo recuperado, passos próprios, ação não executada,
    orientação perigosa e vazamento.
  - Política versionada "1 (Sprint 24)".
- **Resposta fundamentada (RAG):** a IA explica por que o procedimento oficial se aplica; os passos são sempre os do
  banco. O chat mostra o selo da explicação por IA, a versão do procedimento e o aviso quando não há procedimento.
- **Recuperação com autorização antes da pontuação:** perfil, bloqueio sem perfil e real × demonstração. O POP
  prevalece em conflito.
- **Versões e histórico dos procedimentos**, gravados pelo banco.
- **Bloqueio emergencial da IA:** variável do servidor ou botão da STI em Configurações (cartão "Segurança da IA").
- **Registros:**
  - eventos de segurança e rastro da recuperação, sem textos originais, com retenção de 90 dias (configurável),
    agregados anonimizados e retenção excepcional;
  - auditoria das consultas administrativas e evento `chamada_ia` na auditoria do atendimento;
  - API `/api/ia/seguranca` (só STI).
- **Contas de demonstração** pelo identificador da conta (`IA_CONTAS_DEMONSTRACAO`), com indicadores separados dos
  operacionais.
- **Adaptador Ollama** (só teste de contrato com servidor simulado).
- **Testes:**
  - conjunto de referência v1 (32 perguntas fictícias);
  - suíte de red teaming (`npm run test:seguranca`, no CI);
  - testes de banco da migração.

- **Proteção da base:** procedimento com instrução suspeita ou orientação perigosa não é mostrado (nem com a IA
  desligada). O caso vai para atendimento humano, a STI vê o aviso na Base de Conhecimento e o original fica guardado.
- **Mascaramento ampliado:** nomes de pessoas (por pista e por prenomes comuns), endereço sem número, propriedade
  rural, RG, CNH, matrícula, IP, servidor interno, cadeias de conexão, e-mail escrito por extenso, e CPF, CNPJ e
  celular com separadores fora do comum.
- **Roteiro de homologação com modelo real** (`npm run homologar:modelo-real`, manual, fora do CI). Na homologação
  final (27/11), ganhou:
  - 22 cenários extras (relevância, segurança, pedidos legítimos e continuidade);
  - repetição ×3 dos casos críticos;
  - registro da configuração do modelo;
  - consistência entre repetições;
  - falsos positivos;
  - evolução do conhecimento em 10 passos;
  - comparativo com a simulação.
- **Teste de evolução do conhecimento em 10 passos** (`testes/rag/evolucao-conhecimento.test.ts`): prova o contexto
  enviado ao modelo e a versão usada em cada etapa.
- **Ambiente de homologação (HML):**
  - base sintética com trava contra banco com chamados (`scripts/homologacao/base-sintetica.sql`, teste no banco);
  - senha própria para as contas fictícias (`SENHA_DEMO` em `scripts/criar-usuarios-demo.mjs`);
  - documentos em `docs/sprint-24/homologacao/`.

### Alterado

- **Política conservadora como padrão e única** (versão 1.1 da política). O "legado" foi retirado. Ao provedor
  externo só vão texto sem sinais de dado real e conhecimento sintético.
- **Política 1.2 (27/11):** em produção, o provedor externo fica bloqueado para todas as contas até a validação
  institucional (evento `OPE-EXTERNO`, motivo `producao_aguarda_validacao_institucional`). Fora de produção, só em
  ambiente segregado, com dados fictícios.
- O CAR deixa de mostrar o texto livre do modelo e não afirma procedimento que não está na base.
- As perguntas da Inteligência enviam apelidos no lugar dos nomes dos analistas.
- Os rótulos da tela não citam mais o provedor ("Respondido com apoio da IA").
- Regras dos indicadores na versão "4 (Sprint 24)": contas de demonstração ficam fora dos operacionais.
- **Revisão da migração (27/11):**
  - funções com `search_path` vazio; só a retenção excepcional é `SECURITY DEFINER`;
  - limpeza atômica e com trava, e chave dos agregados com todas as dimensões;
  - retenção excepcional só por pessoa da STI;
  - auditoria de parâmetros por gatilho; auditoria administrativa só aceita inserção;
  - `revoke` explícito das tabelas novas.
- **Bloqueio emergencial:**
  - janela de até 3 s entre instâncias (antes 15 s);
  - a resposta do modelo é descartada se o bloqueio for ligado durante a chamada;
  - parâmetro ausente conta como bloqueado.
- **Prévias da Vercel** sem `IA_AMBIENTE` são tratadas como produção pela política.
- `scripts/apresentacao/remover.sql` apaga também o histórico dos procedimentos de exemplo.

## [1.18.0] - 2026-11-25

Sprint 23: auditoria do RAG. Não exige migração e não muda o comportamento do atendimento.

### Adicionado

- **Testes de fluxo do atendimento** (`npm run test:rag`, também no CI): rodam o código de servidor real em modo
  memória, com dados fictícios, e capturam cada chamada ao Gemini. 29 testes: 18 aprovados e 11 requisitos ainda
  ausentes, registrados como falhas reais (`todo`) com a sprint que vai resolvê-los.
- **Relatório de diagnóstico** e **arquitetura revisada** das Sprints 24 a 29 em `docs/auditoria-rag/`, com as
  evidências: testes, homologação no navegador e teste controlado em produção (sem abrir chamados).
- Plano de Entrega com as Sprints 23 (concluída) e 24 a 29 (planejadas).

### Alterado

- `.gitignore` da raiz passa a ignorar dependências, dados em uso e chaves locais de qualquer laboratório em `labs/`.

## [1.17.0] - 2026-11-24

Sprint 22: app no celular. Não exige migração.

### Adicionado

- **App instalável no celular** (Android e iPhone): ícone da folha, abertura em tela cheia e atalhos "Novo chamado" e
  "Chamados" no Android. Faixa "Use o STI Atende como app" (pode ser fechada) e item "Instalar app no celular" no Menu.
- **Barra de abas no celular**: Assistente, Chamados (ou Meus chamados), Visão geral (só STI), Novo e Menu. O Menu abre
  a gaveta de sempre, com as demais telas, o perfil e Sair. Computador e tablet sem mudança.
- **Tela "Sem conexão"** quando a internet cai. Nenhuma página ou dado de chamado fica guardado no aparelho.

### Alterado

- Margens seguras para o notch e a barra de baixo do iPhone no app instalado (cabeçalho, gaveta, abas e login).
- Manifest, service worker e tela offline abrem sem login (só o caminho exato).

## [1.16.1] - 2026-11-22

Não exige migração.

### Corrigido

- Consulta de Chamados e Meus Chamados: pedir uma página além da última (ex.: depois de outra pessoa resolver
  chamados) dava erro; agora mostra a última página que existe.

### Documentação

- Relatório de segurança com a conferência em produção (30 de 30 verificações OK) e o resultado do teste de
  desempenho com 5.000 chamados temporários (todas as metas atingidas; os chamados de teste foram apagados).

## [1.16.0] - 2026-11-22

Sprint 21: efetividade do agente e validação. Exige a migração `supabase/migrations/20261123150000_sprint21.sql`.

### Adicionado

- Aba **"Assistente IA"** na Inteligência de Chamados: desfechos dos atendimentos, perguntas por atendimento, IA x
  regras, efetividade de cada procedimento oficial, acerto da sugestão de categoria e perguntas em linguagem natural
  (com o motivo de a IA não ter sido usada). Regras dos indicadores na versão 3.
- Consulta de Chamados e Meus Chamados em páginas, com busca e filtros feitos no banco.
- Relatório da revisão de segurança (`docs/revisao-seguranca.md`) e scripts do teste de desempenho com 5.000 chamados.

### Alterado

- Cabeçalhos de proteção do navegador em todas as páginas; cookie da sessão só lido pelo servidor; limite de uso nas
  leituras de prints, opções da Inteligência e orquestração.
- Perguntas como "quantos a Ana resolveu" contam só os resolvidos também quando a IA interpreta.

### Corrigido

- A Visão Geral e a lista de analistas ficavam incompletas acima de 1.000 chamados (limite por pedido do Supabase).
- A Consulta de Chamados só encontrava chamados entre os 200 mais recentes.

## [1.15.1] - 2026-11-22

Ajustes da Sprint 20 vistos na conferência em produção. Não exige migração.

### Corrigido

- Plural na resposta sobre o Assistente IA ("70 viraram chamado").

### Adicionado

- O registro das perguntas guarda por que valeram as regras e não a IA (código do erro, campo fora do formato ou valor
  desconhecido), sem o texto da pergunta.

## [1.15.0] - 2026-11-22

Sprint 20: perguntas em linguagem natural. Exige a migração `supabase/migrations/20261123120000_sprint20.sql`.

### Adicionado

- **"O que você deseja saber sobre os chamados?"** no topo da Inteligência de Chamados (só STI). A IA só preenche um
  formulário fixo (nunca SQL); o sistema confere, calcula com as mesmas regras da tela e escreve a resposta, com gráfico,
  "Como entendi a pergunta", "Aplicar na tela" e comparação com o período anterior.
- Perguntas por analista, ranking, evolução, recorrências, Assistente IA, reabertos e lista de chamados.
- Recusa de pedidos de alterar ou apagar, de dados pessoais e de comandos de banco; regras locais quando a IA não responde.
- Registro das perguntas (`consultas_inteligencia`): quem, quando, como foi entendida e o resultado, sem o texto.

## [1.14.1] - 2026-11-22

Preparação para a apresentação do MVP. Não exige migração.

### Adicionado

- Faixa "Dados fictícios para apresentação" no topo de todas as telas, ligada pela linha `apresentacao` da tabela
  `parametros` (sem ela, nada aparece).
- `scripts/apresentacao/`: cópia e limpeza dos dados de teste, carga de dados fictícios coerentes (chamados, histórico,
  classificação, atendimentos do agente, categorias e procedimentos de exemplo) e remoção, com validação em banco local.

## [1.14.0] - 2026-11-22

Sprint 19: erros e recorrência. Exige a migração `supabase/migrations/20261122230000_sprint19.sql`.

### Adicionado

- **Categorias técnicas** (`categorias_problema`), cadastradas pela STI na nova tela **Categorias Técnicas**: nome,
  sistema, descrição, gatilhos e ativa, com "Testar a sugestão". Começa vazia.
- **Sugestão automática** de categoria ao abrir o chamado (chat ou manual), pelas regras e sem IA, marcada como
  "sugerida", com confiança e gatilho. Botão para sugerir aos chamados antigos sem categoria.
- **Correção humana** na página do chamado (só STI): confirmar, corrigir ou tirar a categoria, com **histórico de
  classificação** (`classificacoes_chamado`) mostrando quem fez e quando. A sugestão nunca passa por cima da STI.
- **Chamados parecidos** na página do chamado (só STI), com o motivo de cada um e o aviso de que semelhança não é causa.
- Inteligência de Chamados: filtro por categoria técnica, "Só classificações validadas", "Erros mais frequentes" por
  categoria ou tipo, coluna de categoria na tabela e problemas recorrentes com setor, resolvidos, tempo médio, solução
  documentada e sugestão de procedimento.

### Alterado

- Regras dos indicadores na versão 2: a recorrência agrupa pela categoria técnica (sem ela, por sistema e tipo de erro).

### Corrigido

- As leituras da Inteligência de Chamados passam a vir em páginas de 1.000 linhas (o limite por pedido do Supabase).
  Antes, acima de 1.000 chamados ou eventos no período, os números sairiam incompletos sem aviso.

## [1.13.0] - 2026-11-22

Sprint 18: tela Inteligência de Chamados. Não exige migração.

### Adicionado

- Tela **Inteligência de Chamados** (menu da STI): filtros de período, sistema, tipo de erro, situação, prioridade,
  setor, analista, origem e texto; 8 cartões com a regra de cada um; gráficos por sistema, erros mais frequentes,
  evolução, situação, desempenho por setor e problemas recorrentes (clicar filtra a tela toda); "Ver dados em tabela";
  tabela detalhada com ordenação, páginas e link para o chamado; versão para celular.

### Adicionado

- `CLAUDE.md`: regras de trabalho combinadas, regras de negócio, mapa do código, banco, testes e processo de publicação
  para o Claude Code.

## [1.12.0] - 2026-11-22

Sprint 17: Inteligência de Chamados, modelo analítico. Exige a migração `supabase/migrations/20261122210000_sprint17.sql`.

### Adicionado

- Regras dos indicadores (período em Cuiabá, situação, reabertura, tempo de resolução, SLA, recorrência, "não informado",
  resolvidos pela IA) documentadas no README e testadas contra consultas SQL de referência.
- Atendimentos do agente (`atendimentos`): cada assunto da conversa com o desfecho (chamado aberto, resolvido por
  procedimento, orientado, cancelado, sincronização do CAR, em andamento ou abandonado).
- O chamado do chat guarda o tipo de problema, a mensagem de erro e a conversa de origem; a página do chamado mostra o tipo.
- Parâmetros das regras (`parametros`): recorrência (3 chamados em 30 dias) e abandono (24 horas).
- API da Inteligência de Chamados para a STI: `GET /api/inteligencia/opcoes` e `POST /api/inteligencia/consulta`.
- Sprints 18 a 21 planejadas no Plano de Entrega.

### Alterado

- Pelas regras (sem a IA), um relato com mensagem de erro e sem outra pista passa a ser do tipo "Erro ao usar o sistema".

## [1.11.0] - 2026-11-21

Sprint 16: base de conhecimento e chamado preparado. Exige a migração `supabase/migrations/20261122180000_sprint16.sql`.

### Adicionado

- Chamado preparado: nenhum chamado aberto pelo chat sem o usuário ver e confirmar o resumo (sistema afetado, "Entendi
  assim", descrição, mensagem de erro, o que já foi tentado, RP, setor e prazo). "Cancelar" não abre nada; escrever algo
  acrescenta à descrição.
- Problema de sistema: o agente pergunta a mensagem de erro (uma vez, só se ainda não foi escrita).
- "Entendi assim": a IA resume o problema pelo texto, sem supor causa (com as regras como reserva). O print não é lido pela IA.
- Base de conhecimento (`procedimentos`) e a tela **Base de Conhecimento** (STI): procedimentos oficiais com gatilhos, passos
  e fonte obrigatória; o agente pergunta "Resolveu?" antes do chamado. Começa vazia.
- Print pelo chat (📎): anexado ao chamado quando o usuário confirma.
- Sistema afetado no chamado (`chamados.servico_id`): na página do chamado, na lista e no filtro "Sistema" da STI, e como
  campo opcional no chamado manual.
- Agente "Base de conhecimento" e os passos "Procedimento oficial" e "Resumo para confirmar" na Saúde do Sistema.

### Alterado

- O chamado não abre mais na hora: sistema, equipamento (depois do RP), rede, triagem, "Outro sistema" e "Falar com
  analista" do CAR passam pelo resumo. O botão do RP passa a se chamar "Continuar".
- A descrição do chamado do chat vem em partes (relato, mensagem de erro, entendimento, tentativas e responsável).

## [1.10.0] - 2026-11-21

Sprint 14: catálogo de serviços e intenções. Exige a migração `supabase/migrations/20261122150000_sprint14.sql`.

### Adicionado

- Catálogo de serviços (`catalogo_servicos`) com os 12 serviços iniciais: CAR, SIGA e seus 5 módulos, SIMLAM, SISFLORA,
  SIGPAS, equipamento e rede. Para cada um: sinônimos, expressões populares, pergunta de esclarecimento, dados
  obrigatórios, ações, integração, setor e equipe responsáveis, prioridade (SLA) e perfis que o veem como opção.
- Tela **Catálogo de Serviços** (STI): editar, criar, desativar e testar o reconhecimento de uma frase.
- Reconhecimento com tolerância a erros de digitação ("sisflroa", "siga licensiamento", "sis flora").
- Pergunta de esclarecimento: "Em qual sistema?" quando o usuário não diz qual, e "Em qual módulo do SIGA?" quando falta o
  módulo, com botões do catálogo; a resposta escrita vale como o botão.
- Agente "Catálogo de serviços" e o passo "Perguntar o sistema" na Saúde do Sistema.

### Alterado

- Setor e prioridade passam a vir do catálogo (antes, só da intenção). A IA recebe o catálogo e indica o serviço; o código
  confere e decide.
- Problema de sistema sem o nome do sistema (ou o SIGA sem o módulo) pergunta antes de abrir o chamado. Antes, abria
  direto na CSTI.
- O chamado de sistema leva o nome do sistema no assunto e o serviço e o responsável na descrição.

## [1.9.0] - 2026-11-21

Sprint 13: conversa com estado. Exige a migração `supabase/migrations/20261122120000_sprint13.sql`.

### Adicionado

- Conversa guardada no servidor: o agente lembra o que já perguntou (ex.: "o RP é 245871" escrito no chat vale como o
  campo preenchido) e trata outra frase como assunto novo.
- Resposta estruturada do `/api/chat` (texto, aviso, intenção, estado, pendências e ações) e `/api/chat/acao`, que só
  executa ações oferecidas naquela conversa, ao dono dela, com trava contra clique duplo.
- "Ver meus chamados" no chat (também por mensagem: "meus chamados", "status do meu chamado").
- Auditoria das decisões e operações do agente (`auditoria_atendimento`).
- Sprints 14, 15 e 16 planejadas no Plano de Entrega.

### Alterado

- O chat exibe apenas o que o servidor devolve; só a última resposta tem botões ativos (uma pergunta por vez).

### Removido

- Rota `/api/car/sync`: o pedido de sincronização passa só pelo atendimento (`/api/chat/acao`), com conferência e
  auditoria.

## [1.8.0] - 2026-11-21

Sprint 12: equipamento e internet do cidadão. Sem migração.

### Alterado

- Usuário externo com problema no próprio equipamento ou na própria internet não abre chamado: o sistema orienta em
  linguagem simples (técnico de confiança ou operadora) e oferece atalhos para SIGA, SISFLORA, SIMLAM e CAR. Vale no
  chat, no formulário (sem as categorias de hardware e rede para o externo) e na API.
- O nome de um sistema da SEMA (SIGA, SIMLAM, SISFLORA, SIGPAS) vence palavras de hardware e de rede: "meu computador
  não abre o SIGA" vai para a CSTI.
- Orquestração: nova ação "Orientar, sem chamado" no diagrama e no teste; exemplo do campo do chat por perfil.

## [1.7.0] - 2026-11-21

Sprint 11: agentes e orquestração na Saúde do Sistema. Sem migração.

### Adicionado

- Seção "Agentes e orquestração" em Configurações (só STI): os 6 agentes com estado ao vivo, diagrama do fluxo e
  atividade do chat nos últimos 7 dias.
- "Testar a orquestração": a mensagem passa pela IA de verdade e pelo mesmo caminho do chat, simulando o perfil
  escolhido, com o passo a passo e o caminho destacado no diagrama. Não cria chamado; limite de 10 testes por minuto.

### Alterado

- A decisão final do chat (POP do CAR, pedir RP ou abrir chamado) passou para `lib/orquestracao.ts`, compartilhada com
  o teste da orquestração.

## [1.6.0] - 2026-11-21

Sprint 10: ajustes do teste com usuários. Sem migração.

### Adicionado

- Sugestões do chat por perfil: o usuário externo vê "SISFLORA não funciona", "Não consigo entrar no SIGA" e "Erro no CAR".
- Sistemas do público reconhecidos e enviados à CSTI: SIGA (Responsabilização, Licenciamento, Hídrico, Fiscalização,
  Arrecadação), SIMLAM e SISFLORA, além de "não consigo entrar/acessar/logar". "Siga" como verbo não conta.
- Chat com link "Ver chamado #…" e "Meus Chamados" para usuários.
- Legenda em cada card da Visão Geral (ex.: o que é "SLA violado" e os prazos por prioridade).

### Alterado

- RP obrigatório para abrir chamado de hardware de usuário interno e da STI: o chat pede o RP antes de abrir; o
  formulário e a API recusam sem ele. O usuário externo nunca informa RP.
- Saúde do Sistema: "Integração SEMA (CAR e SIGA)", as integrações previstas (não há integração com o SIGPAS).

## [1.5.0] - 2026-11-21

Sprint 9: sincronização do CAR confiável e transparente. Exige a migração `supabase/migrations/20261122000000_sprint9.sql`.

### Corrigido

- Regra de 24h do CAR sujeita a corrida: consulta e registro eram chamadas separadas, e pedidos simultâneos podiam passar
  juntos (reproduzido no banco de teste: de 5 a 10 de 10 aceitos). Agora a função `solicitar_sincronizacao_car` decide
  com trava por solicitante: só 1 é aceito, e os demais recebem a mesma próxima liberação.
- O chat dizia "Sincronização do CAR iniciada com sucesso" sem que nada fosse enviado ao CAR. Agora mostra o selo
  "Simulação" e avisa que nenhum dado foi atualizado. A recusa diz "já existe um pedido", e não "já foi feita".

### Adicionado

- Estados do pedido de sincronização (solicitada, em processamento, concluída, falhou), marca de simulação e protocolo do
  serviço; "concluída" só com protocolo e fora de simulação (regra também no banco).
- Ponto de encaixe do adaptador da integração real (`AdaptadorCar`), com testes da máquina de estados.
- Testes do banco para a regra de 24h com 10 pedidos simultâneos.

## [1.4.0] - 2026-11-21

Sprint 8: prova de execução dos testes. Sem migração nova.

### Adicionado

- Verificação automática no GitHub (`.github/workflows/ci.yml`) em todo envio de código e pull request: testes, tipos,
  lint e build de produção. Selo com o resultado no README.
- Testes do banco (`npm run test:banco`) num PostgreSQL de teste: todas as migrações aplicam em ordem; RLS em todas as
  tabelas; o navegador não lê nem grava nada; bucket dos prints privado; limite de requisições com 20 chamadas
  simultâneas e sem acesso pelo navegador.

## [1.3.0] - 2026-11-21

Sprint 7: proteções de produção. Exige a migração `supabase/migrations/20261121220000_sprint7.sql` no banco.

### Alterado

- Limites de requisição (login, chat, chamados, prints, CAR) contados no Supabase: valem para todas as instâncias da
  Vercel e não zeram quando uma reinicia. Se a checagem falhar, a instância usa o limite em memória como reserva.
- Sistema bloqueado (503, tela "indisponível") quando a configuração do Supabase está incompleta, ou ausente na Vercel.
  Antes, nesses casos, ele abria sem login e com chamados em memória. `/api/health` mostra quais variáveis faltam.
- Modo demonstração (memória, sem login) só sem nenhuma chave e fora da Vercel, com faixa de aviso no topo.

### Corrigido

- README dizia que os dados de exemplo entram quando o banco cai; na verdade o sistema mostra erro, e agora isso é a regra.

### Planejado

- Sprints 8 (prova de execução dos testes) e 9 (sincronização do CAR confiável) no Plano de Entrega, a partir dos
  apontamentos da ficha técnica.

## [1.2.0] - 2026-11-21

Sprint 6: histórico e solução. Exige a migração `supabase/migrations/20261121190000_sprint6.sql` no banco.

### Adicionado

- Histórico do chamado: abertura, assumir, mudanças de status, RP e prints, com quem fez e quando. A STI vê tudo; o
  solicitante vê só a linha do tempo de status, sem nomes da equipe.
- Nota de solução, obrigatória para concluir. O solicitante vê a solução na página do chamado.
- Filtros na Consulta de Chamados da STI: status (inclui "Não resolvidos"), setor e "Atribuídos a mim", com contador.
- Cron diário da Vercel em `/api/health`, para o Supabase do plano gratuito não pausar por inatividade.

### Alterado

- Reabrir um chamado resolvido apaga a nota de solução atual (o histórico guarda a anterior).
- Chamados que já existiam começam o histórico pela abertura e, se resolvidos, pela resolução.

## [1.1.1] - 2026-11-21

### Corrigido

- Os prints do erro não ficam mais no cache do navegador (antes ficavam 10 minutos), para não sobrarem depois do
  "Sair" num computador compartilhado.

## [1.1.0] - 2026-11-21

Sprint 5: atendimento por perfil. Exige a migração `supabase/migrations/20261121150000_sprint5.sql` no banco.

### Adicionado

- Três perfis: usuário externo, usuário interno (servidor da SEMA) e equipe da STI, com a conta de demonstração `sti@example.com`.
- Página do chamado (`/chamados/[id]`) com dados, prints do erro e painel de atendimento.
- STI: botão "Assumir chamado" (um chamado aberto passa a "Em análise") e seletor de status; ao mudar ou concluir, pode
  informar o RP e anexar prints.
- RP do equipamento (número de patrimônio, só números): o usuário interno informa nos chamados de hardware; a STI, em
  qualquer chamado.
- Print do erro: até 3 imagens por chamado, escolhidas, arrastadas ou coladas com Ctrl+V; imagens grandes são reduzidas
  no navegador. Ficam em bucket privado e só abrem para quem pode ver o chamado.
- Busca pelo RP na Consulta de Chamados.
- `PERFIL_LOCAL` para testar as telas de cada perfil sem Supabase.

### Alterado

- Usuários veem na lista só número, assunto, solicitante e status simplificado (Aberto, Em análise, Resolvido).
- O perfil `interno` (equipe de TI) passa a se chamar `sti`; o nome antigo continua aceito. A conta `interno@example.com`
  passa a ser de usuário interno (servidor da SEMA).

## [1.0.0] - 2026-11-21

Primeira versão estável: todas as sprints do plano de entrega concluídas e o sistema no ar.

### Adicionado

- Esquema de versionamento: SemVer, este CHANGELOG, tags `vX.Y.Z` e releases no GitHub criadas automaticamente.
- Comando `npm run lancar -- patch|minor|major` para lançar uma versão sem passos manuais.
- Versão do sistema exibida na barra lateral.
- Teste que garante que o CHANGELOG e o `package-lock.json` acompanham a versão do `package.json`.

### Corrigido

- A versão exibida na Saúde do Sistema e em `/api/health` dependia de `npm_package_version`, que só existe quando o
  servidor é iniciado pelo npm; na Vercel caía no valor fixo `0.1.0`. Agora vem do `package.json`.

## [0.4.0] - 2026-11-13

Sprint 4: refinamento e deploy.

### Adicionado

- Login com Supabase Auth (sessão em cookies) e perfis externo e interno; o perfil fica em `app_metadata`.
- `proxy.ts` exige login e bloqueia Visão Geral e Configurações para o perfil externo; as APIs respondem 401/403.
- Usuário externo vê só os próprios chamados.
- Tela de login com acesso rápido às contas de demonstração e script para recriá-las.
- Menu por perfil, nome do usuário e botão Sair.
- Testes de permissão (15 testes no total).

### Alterado

- Limite de 24h da sincronização do CAR passa a valer por usuário logado.
- Funções da Vercel na região São Paulo (`gru1`), perto do banco.

## [0.3.0] - 2026-11-13

Sprint 3: cérebro do agente (back-end).

### Adicionado

- Banco Supabase com RLS: só o servidor (chave secreta) acessa.
- Assistente com Gemini: a IA interpreta e redige, o código decide setor e prioridade; regras locais assumem em
  falha, demora ou sem chave.
- APIs `/api/chat`, `/api/chamados` e `/api/car/sync`, com o limite de 24h do CAR aplicado no servidor.
- Validação de entrada com zod e limite de requisições por IP.
- SLA violado por prioridade e "resolvidos hoje" no fuso de Cuiabá.
- Script para gravar a chave do Gemini no `.env.local` sem exibi-la.
- Esqueletos de carregamento e testes de SLA.

### Alterado

- Saúde do Sistema com consulta real ao banco e status da última chamada à IA; o painel fica só em Configurações.
- Pedidos fora de TI (móveis, material de escritório) vão para a triagem.

## [0.2.0] - 2026-11-13

Sprint 2: front-end responsivo.

### Adicionado

- Telas do protótipo em React: Assistente IA, Visão Geral, Consulta e Abertura de Chamados, Configurações.
- Barra lateral fixa no desktop e gaveta no celular.
- POP do CAR (limite de 24h) e roteamento N1 por palavra inteira, sem acento, com testes.
- Saúde do Sistema ao vivo (atualiza a cada 15s) e Plano de Entrega.

## [0.1.0] - 2026-11-13

Sprint 1: setup. Inclui o protótipo aprovado na Sprint 0 em `docs/`.

### Adicionado

- Projeto Next.js com TypeScript e Tailwind, paleta do protótipo e idioma pt-BR.
- Rota `GET /api/health` com status, latência, versão e ambiente.
- `.env.example`, script `typecheck` e README em português.
