# Ferramentas do servidor MCP

Servidor `piloto-ia07-sti-atende` (`mcp/servidor-mcp.mjs`), SDK oficial `@modelcontextprotocol/sdk` 1.32.2,
transporte **stdio**. No Claude Code as ferramentas aparecem como `mcp__piloto-ia07__<nome>`.

## Fronteiras

- Fala com a API **só por HTTP** (`LAB_API_URL`, padrão `http://127.0.0.1:4707`), com o token do agente, e com tempo
  limite de 5 segundos por chamada.
- **Não existe ferramenta de aprovação.** O servidor não conhece a rota nem os cabeçalhos do aprovador.
- **Não lê nem grava os arquivos de dados.** O único arquivo que abre é o próprio token
  (`.credenciais/agente.token` ou `LAB_TOKEN_ARQUIVO`). Isso é verificado por teste (`testes/mcp.test.mjs`).
- Cada chamada envia `X-Origem: mcp:<ferramenta>`: a auditoria da API mostra qual ferramenta fez cada pedido.
- Instruções do servidor (enviadas ao cliente MCP): consultar antes de propor; a proposta não executa; não há
  ferramenta de aprovação; só executar depois de `consultar_proposta` mostrar `aprovada`.

## Tratamento de erros

| Situação | Resultado da ferramenta |
|---|---|
| Sucesso | `structuredContent` (validado contra o esquema de saída) + o mesmo JSON em texto |
| API respondeu erro (4xx) | `isError: true` com `{ erro: { codigo, mensagem, status_http, motivos?, janela? } }` |
| API fora do ar ou lenta | `isError: true` com `API_INDISPONIVEL` e a frase "Nada foi consultado nem alterado" |
| Token ausente | `isError: true` com `TOKEN_DO_AGENTE_AUSENTE` |
| Entrada fora do esquema | Recusada pelo SDK antes de chamar a API (ex.: número fora do formato) |

## Ferramentas

| Ferramenta | Tipo | Entrada | Saída (principal) | Rota da API |
|---|---|---|---|---|
| `consultar_car` | Leitura (`readOnlyHint`) | `numero` (`^MT-LAB-\d{6}$`) | cadastro, alterações pendentes, `pode_sincronizar_agora`, `impedimentos`, `janela` | `GET /api/car/:numero` |
| `consultar_ultima_sincronizacao` | Leitura | `numero` | janela de 24 h (com horário de Cuiabá), última sincronização, quantidade de alterações | `GET /api/car/:numero/sincronizacao` |
| `consultar_historico` | Leitura | `numero` | sincronizações e propostas do cadastro | `GET /api/car/:numero/historico` |
| `propor_sincronizacao` | Escrita sem efeito no cadastro (`destructiveHint: false`, `idempotentHint: true`) | `numero`, `justificativa` (10 a 600) | `proposta` com `status: aguardando_aprovacao`, `executada: false`, `hash_acao`, `riscos` | `POST /api/propostas` |
| `consultar_proposta` | Leitura | `proposta_id` (`^PROP-\d{4}$`) | proposta, decisão humana registrada, `pode_executar_agora`, `impedimentos_para_executar` | `GET /api/propostas/:id` |
| `executar_sincronizacao` | **Escrita** (`destructiveHint: true`) | `proposta_id`, `numero`, `hash_acao` (`^sha256:[0-9a-f]{64}$`) | `executada: true`, `sincronizacao`, `antes`, `depois`, `diferencas` | `POST /api/sincronizacoes` |

Os esquemas completos (entrada e saída, em zod e publicados como JSON Schema pelo protocolo) estão em
`mcp/servidor-mcp.mjs`. A lista real devolvida pelo servidor está na Etapa 3 do `REGISTRO_TESTES.md` e em
`evidencias/demo-mcp/`.

## Permissões do agente no Claude Code (`agente/.claude/settings.json`)

| Regra | Ferramentas |
|---|---|
| `allow` | as 4 de leitura e `propor_sincronizacao` |
| `ask` (o Claude Code pergunta à pessoa antes de usar) | `executar_sincronizacao` |
| `deny` | `Bash`, `Read`, `Edit`, `Write`, `NotebookEdit`, `Glob`, `Grep`, `WebFetch`, `WebSearch`, `Agent`, `Task` |

No modo sem tela (`claude -p`) não há a quem perguntar, então `ask` vira recusa. Isso ficou registrado na execução
`evidencias/claude-code/05-demo-4-execucao-apos-aprovacao.md`. O executor do agente só tira a ferramenta de `ask`
quando o operador passa `--permitir-execucao`. Mesmo assim, a API recusa a escrita sem aprovação humana válida.
