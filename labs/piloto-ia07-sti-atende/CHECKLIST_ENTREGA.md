# Checklist de entrega: Unidade VII (Piloto IA 07)

Legenda: ✅ feito e comprovado · ⏳ pendente (depende de execução manual) · Caminhos relativos a `labs/piloto-ia07-sti-atende/`.

## Barema (meta: 10 pontos)

| Critério | Pontos | Situação | Onde está a prova |
|---|---|---|---|
| **Contrato e arquitetura**: recursos, entradas, saídas e fronteiras documentados | 2,0 | ✅ | `docs/CONTRATO_API.md`, `docs/FERRAMENTAS_MCP.md`, `DIAGRAMA_ARQUITETURA.md` (3 diagramas validados), relatório §3 a §6 |
| **API/MCP**: chamadas HTTP, protocolo MCP e uso das ferramentas pelo Claude Code | 2,5 | ✅ | `evidencias/01-api-http/`, `evidencias/demo/api-chamadas.log`, `testes/mcp.test.mjs`, `evidencias/demo-mcp/`, `evidencias/claude-code/01` a `08` |
| **Aprovação e segurança**: proposta ≠ execução, menor privilégio, aprovação humana efetiva | 2,0 | ✅ | `MATRIZ_AUTONOMIA.md`, `evidencias/aprovacao/`, `evidencias/prints/`, `testes/governanca.test.mjs`, `testes/concorrencia.test.mjs`, relatório §7 e §8 |
| **Testes e observabilidade**: erros, resultados, auditoria e testes verificáveis | 1,5 | ✅ | `REGISTRO_TESTES.md`, `evidencias/testes/` (42/42), `evidencias/demo/auditoria.jsonl` + verificação, `npm run auditoria:verificar` |
| **Relatório e comunicação**: documentação clara, completa e baseada em evidências reais | 2,0 | ✅ | `RELATORIO_PILOTO_IA07.md`, `README.md`, `evidencias/README.md` |

## 1. Isolamento

| Requisito | Situação | Evidência |
|---|---|---|
| Módulo em `labs/piloto-ia07-sti-atende/` | ✅ | Estrutura do repositório |
| Não modificar código, configurações, rotas, componentes, banco ou dependências do STI Atende | ✅ | `git diff main...piloto-ia07 --stat`: só arquivos em `labs/` |
| Sem dados reais, sistemas institucionais ou credenciais reais | ✅ | `dados/semente/` (fictícios, avisos no arquivo); chaves geradas localmente |
| Não depender do banco do STI Atende; não operar em produção | ✅ | Só JSON local; nenhuma chamada externa |
| Dados, logs, testes e configurações dentro do módulo | ✅ | `dados/`, `evidencias/`, `testes/`, `agente/`, `package.json` próprio |
| Dependências isoladas | ✅ | `package.json` e `node_modules` próprios; `.mjs` fora da verificação de tipos do STI Atende (0 arquivos incluídos); verificação do GitHub verde no branch |
| Não publicar serviços externamente | ✅ | Só `127.0.0.1`; `Host` externo recusado (teste 421); branch não juntado à `main` |

## 2. Fluxo e cenário de negócio

| Requisito | Situação | Evidência |
|---|---|---|
| 1. Pedir o número fictício do CAR | ✅ | Gravação 02 (o agente pede o número e não consulta) |
| 2 a 5. Consultar API, estado, alterações pendentes e última sincronização | ✅ | Gravações 01, 03 e 07 |
| 6. Regra de 24 horas | ✅ | Testes do cenário 10; `evidencias/aprovacao/02-reutilizacao-e-24h.txt` |
| 7. Explicar em linguagem simples | ✅ | Respostas finais nas gravações (`evidencias/claude-code/*.md`) |
| 8. Propor se permitido | ✅ | Gravação 03 (PROP-0001) e 07 (PROP-0002); sem proposta na 01 (nada pendente) |
| 9. Exigir aprovação humana | ✅ | Gravação 04 (recusa a autorização pelo chat); API 409 sem decisão |
| 10. Executar só após aprovação válida | ✅ | Gravação 06 (SYNC-0007); gravação 08 (rejeitada, não executa) |
| 11. Registrar todas as etapas | ✅ | `evidencias/demo/auditoria.jsonl` (24 registros) |
| O agente jamais escreve automaticamente | ✅ | Backend recusa sem aprovação; regra `ask` no Claude Code (gravação 05) |

## 3. Arquitetura

| Componente / requisito | Situação | Evidência |
|---|---|---|
| A. API REST local com JSON fictício e os 7 endpoints sugeridos (+ consulta de proposta e painel) | ✅ | `api/servidor.mjs`, `docs/CONTRATO_API.md` |
| A. Contratos, parâmetros, respostas HTTP e erros documentados; leitura e escrita separadas | ✅ | `docs/CONTRATO_API.md` |
| B. Servidor MCP por HTTP com `consultar_car`, `consultar_ultima_sincronizacao`, `consultar_historico`, `propor_sincronizacao`, `executar_sincronizacao` (+ `consultar_proposta`) | ✅ | `mcp/servidor-mcp.mjs`, `docs/FERRAMENTAS_MCP.md` |
| B. Descrição, esquema de entrada, esquema de saída e tratamento de erros em cada ferramenta | ✅ | Teste "lista as 6 ferramentas com descrição e esquemas" |
| B. Sem acesso irrestrito aos arquivos de dados | ✅ | Teste "menor privilégio: o servidor MCP não abre os arquivos de dados" |
| C. Agente Claude Code com configuração e instruções próprias | ✅ | `agente/CLAUDE.md`, `agente/.mcp.json`, `agente/.claude/settings.json` |
| C. Consulta antes de propor, explica, proposta estruturada, limite de autonomia, pede decisão humana | ✅ | Gravações 03, 04 e 07 |
| C. Nunca trata resposta própria ou do usuário como autorização | ✅ | Gravação 04; teste "governança nas gravações" |
| D. Proposta inicial `{ "status": "aguardando_aprovacao", "executada": false }` | ✅ | Teste do cenário 5; gravação 03 |
| D. Aprovação identifica proposta, responsável, decisão, data e hora; vinculada ao conteúdo; validade; sem reutilização; revalidada no backend | ✅ | Teste do cenário 7, validade, cenário 11; `docs/CONTRATO_API.md` (execução) |
| D. Fluxo explícito (painel local e comando administrativo) separado das permissões do agente | ✅ | `aprovacao/`, `evidencias/prints/02-*`, `evidencias/aprovacao/03-*` |
| D. O agente não aprova a própria proposta | ✅ | 403 `AGENTE_NAO_APROVA` (teste e `evidencias/aprovacao/01-*`); regra `APROVADOR_E_AUTOR` |
| E. Registros de consulta, proposta, decisão, tentativa, execução, erro e bloqueio (+ acesso negado) | ✅ | Teste do cenário 14 |
| E. Antes e depois da escrita, sem segredos | ✅ | Registro `execucao` com `antes`/`depois`; teste "a auditoria não contém token, chaves..." |

## 4. Regra das 24 horas (todas as condições, conferidas na execução)

| Condição | Situação | Teste |
|---|---|---|
| Cadastro existe | ✅ | `regras` › execução (`CADASTRO_INEXISTENTE`) |
| Há alterações pendentes | ✅ | `regras` › 24 horas (`SEM_ALTERACOES`) |
| 24 horas respeitadas, inclusive na hora da escrita | ✅ | `governanca` › cenário 10 (2 testes) |
| Aprovada por humano autorizado | ✅ | `governanca` › cenários 6 e 7, só responsável autorizado |
| Autorização válida (prazo e uso) | ✅ | `governanca` › validade e cenário 11 |
| Proposta igual à ação executada | ✅ | `governanca` › cenário 12 |
| Bloqueio registra o motivo | ✅ | Registros `bloqueio` com `motivos` |

## 5. Interface de demonstração

| Área | Situação | Evidência |
|---|---|---|
| 1. Atendimento: mensagem, consulta ao CAR, resposta do agente, proposta (das gravações reais) | ✅ | `evidencias/prints/03-final-painel.png` |
| 2. Aprovação: proposta, justificativa, riscos, Aprovar/Rejeitar, estado da decisão | ✅ | `evidencias/prints/02-aprovacao-*.png` |
| 3. Evidências: chamadas, ferramentas, respostas, aprovações, antes/depois, resultado final | ✅ | `evidencias/prints/03-final-painel.png` |

## 6. Testes obrigatórios

Todos ✅, detalhados em `REGISTRO_TESTES.md` §2: (1) GET bem-sucedido · (2) cadastro inexistente · (3) ferramenta MCP
· (4) chamada MCP pelo Claude Code · (5) proposta `executada: false` · (6) escrita sem aprovação · (7) aprovação válida
· (8) execução autorizada · (9) rejeição · (10) 24 horas · (11) reutilizar aprovação · (12) proposta alterada · (13)
erro de comunicação com a API · (14) auditoria · (15) JSON antes e depois · (+) execuções simultâneas com a mesma
autorização.

## 7. Documentação e configuração

| Item | Situação |
|---|---|
| `README.md` | ✅ |
| `RELATORIO_PILOTO_IA07.md` (todas as 14 seções pedidas) | ✅ |
| `MATRIZ_AUTONOMIA.md` (5 cenários, 9 campos cada; consultas, propostas, alterações permitidas e bloqueadas) | ✅ |
| `DIAGRAMA_ARQUITETURA.md` (Mermaid: API, MCP, agente, decisão humana e gravação) | ✅ |
| `REGISTRO_TESTES.md` (executados, entradas, saídas, resultados e erros) | ✅ |
| `CHECKLIST_ENTREGA.md` | ✅ |
| Configuração MCP local sem tokens (`agente/.mcp.json`) | ✅ |
| `evidencias/` só com registros reais; pendências marcadas | ✅ |

## 8. Critério de conclusão (comprovação real)

| Exigência | Situação | Prova |
|---|---|---|
| API GET funcionando | ✅ | `evidencias/01-api-http/consultas-curl.txt` |
| MCP funcionando | ✅ | `testes/mcp.test.mjs`, `evidencias/demo-mcp/` |
| Ferramentas chamadas pelo Claude Code | ✅ | `evidencias/claude-code/` (8 execuções, 17 chamadas MCP) |
| Proposta não executada | ✅ | Gravação 03; `evidencias/demo/estado-antes-da-execucao/propostas.json` |
| Aprovação humana verificável | ✅ | APR-0001 e APR-0002 em `evidencias/demo/estado-final/aprovacoes.json` e na auditoria; prints do painel |
| Escrita controlada em JSON fictício | ✅ | SYNC-0007; `evidencias/demo/comparacao-antes-da-execucao-depois-da-execucao.md` |
| Registros antes/depois | ✅ | Registro `execucao` em `evidencias/demo/auditoria.jsonl`; comparações em `evidencias/demo/` |
| Testes e documentação | ✅ | `evidencias/testes/` (42/42); este conjunto de documentos |

## Pendências (execução manual)

| Item | Situação | Como fazer |
|---|---|---|
| Decisão tomada ao vivo por uma pessoa (painel ou terminal) | ⏳ | `README.md`, "Roteiro para a apresentação ao vivo" |
| Claude Code em modo interativo, com a pergunta de permissão na tela | ⏳ | `npm run agente -- --so-preparar --sem-checar-api` e o comando mostrado |
