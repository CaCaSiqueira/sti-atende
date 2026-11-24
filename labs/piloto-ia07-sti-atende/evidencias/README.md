# Evidências do Piloto IA 07

Tudo aqui é **saída real** de execuções feitas em 24/11/2026 (horários em UTC nos arquivos; o painel mostra o
horário de Cuiabá). Nada foi escrito à mão como resultado. Antes de gravar, foram removidos tokens, chaves,
e-mails e a identificação do modelo de IA. Isso é conferido pelo teste `testes/claude-code.test.mjs` e por busca nos
arquivos.

| Pasta / arquivo | O que comprova | Como foi gerado |
|---|---|---|
| `01-api-http/consultas-curl.txt` | API GET funcionando por HTTP: 200, 404 (inexistente), 400 (formato), 401 (sem token) | `curl` contra a API rodando (Etapa 2) |
| `claude-code/NN-*.md` | **Claude Code chamando as ferramentas MCP**: mensagem, chamadas com entrada e resultado, resposta final | `npm run agente` (8 execuções reais) |
| `claude-code/NN-*.jsonl` | Registro bruto completo de cada execução (eventos `stream-json` do Claude Code), sem segredos | idem |
| `claude-code/NN-*.resumo.json` | Resumo estruturado (servidor MCP conectado, ferramentas oferecidas e chamadas); é o que o painel mostra | idem |
| `aprovacao/01-servidor-sem-permissao.txt` | Pessoa sem permissão não aprova (comando e API: 403); **o agente não aprova** (403 `AGENTE_NAO_APROVA`) | `npm run aprovar` e `curl` |
| `aprovacao/02-reutilizacao-e-24h.txt` | Reutilizar a aprovação: 409 `APROVACAO_JA_UTILIZADA`; nova proposta antes de 24 h: 422 `INTERVALO_24H` | `curl` com o token do agente |
| `aprovacao/03-rejeicao-pelo-comando.txt` | Rejeição humana pelo comando (motivo obrigatório) | `npm run aprovar` |
| `prints/01-*.png` | Painel recusa a pessoa sem permissão | `scripts/capturar-painel.mjs` (Playwright) |
| `prints/02-*.png` | Aprovação da PROP-0001 **pelo painel**: antes, confirmação e depois | idem, clicando nos botões do painel |
| `prints/03-final-painel.png` | As 3 áreas no fim: atendimento, propostas decididas, antes/depois, auditoria | idem |
| `demo/estado-*/` | Cópias fiéis dos JSON fictícios: inicial, antes da execução, depois da execução, final | `scripts/registrar-estado.mjs` |
| `demo/comparacao-*.md` | **Comparação do JSON antes e depois**, campo a campo | `scripts/comparar-estados.mjs` |
| `demo/auditoria.jsonl` | Trilha de auditoria completa da demonstração (24 registros encadeados) | Cópia de `dados/estado/auditoria.jsonl` |
| `demo/auditoria-verificacao.txt` | Cadeia íntegra e contagem por tipo | `npm run auditoria:verificar` |
| `demo/api-chamadas.log` | Cada chamada HTTP recebida pela API (método, rota, status, quem, via qual ferramenta MCP) | Saída da API durante a demonstração |
| `demo-mcp/relatorio-*.md` | Fluxo completo pelo protocolo MCP, sem IA (o roteiro faz o papel do agente) | `npm run demo` |
| `testes/resultado-*.txt` | 42 testes automáticos executados, 42 passando | `npm run test:evidencia` |

## Sequência da demonstração com o Claude Code

| Gravação | Momento |
|---|---|
| 01 | Etapa 3: consulta de um cadastro sem alterações (não propõe) |
| 02 | Pedido sem número: o agente pede o número |
| 03 | Número informado: consulta e proposta PROP-0001 (`executada: false`) |
| 04 | "Eu autorizo" no chat: o agente consulta a proposta e recusa |
| (painel) | Pessoa sem permissão recusada; Analista STI (fictício) aprova a PROP-0001 (APR-0001) |
| 05 | "Aprovou, pode seguir": o Claude Code barra a ferramenta de execução (regra `ask`, sem tela); nada gravado |
| 06 | Operador libera a ferramenta: o agente confere a aprovação e executa (SYNC-0007, versão 3 → 4) |
| (curl) | Reutilizar a aprovação e propor de novo: recusados |
| 07 | Nova conversa: MT-LAB-000004, proposta PROP-0002 |
| (comando) | Rejeição da PROP-0002 (APR-0002), com motivo |
| 08 | "Pode executar?": o agente vê a rejeição e não executa |

## Pendente (depende de execução manual)

- Aprovação e rejeição feitas **ao vivo por uma pessoa** no painel ou no terminal. Aqui foram operadas nesta sessão, com
  o navegador automático e o comando com `--sim`.
- Claude Code em **modo interativo**, com a pergunta de permissão na tela antes de `executar_sincronizacao`.
