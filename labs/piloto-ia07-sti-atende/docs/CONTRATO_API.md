# Contrato da API do laboratório

API REST local do Piloto IA 07. **Dados fictícios.** Atende só em `http://127.0.0.1:4707` (pedido com outro
endereço no cabeçalho `Host` recebe `421`). Implementação: `api/servidor.mjs`; regras: `api/regras.mjs`.

## Quem chama e com qual credencial

| Credencial | Quem usa | Como envia | Escopos / permissões |
|---|---|---|---|
| Token do agente | Servidor MCP (em nome do agente Claude Code) | `Authorization: Bearer <token>` | `leitura`, `proposta`, `execucao`. **Nunca** `aprovacao` |
| Chave do aprovador | Pessoa responsável (painel ou `npm run aprovar`) | `X-Aprovador-Id` e `X-Aprovador-Chave` | Decidir (`pode_aprovar: true`) e ver o painel |
| Nenhuma | Qualquer um | | Só `GET /health` |

- As chaves são geradas por `npm run preparar` em `.credenciais/` (fora do Git). A API guarda só a impressão digital:
  SHA-256 para o token, scrypt com sal para a chave do aprovador.
- Se um pedido traz o token do agente, a rota de aprovação responde `403 AGENTE_NAO_APROVA`, mesmo que venham junto
  as credenciais de um aprovador.
- Cabeçalhos opcionais: `X-Origem` (ex.: `mcp:consultar_car`, gravado na auditoria como `via`) e `X-Canal`
  (`painel` ou `comando`, gravado na decisão).

## Formato de erro (todas as rotas)

```json
{ "erro": { "codigo": "EXECUCAO_BLOQUEADA", "mensagem": "Texto para pessoas.", "motivos": [{ "codigo": "SEM_DECISAO_HUMANA", "mensagem": "..." }] } }
```

`motivos` aparece quando há regras de negócio envolvidas. Códigos de motivo: `NUMERO_INVALIDO`,
`CADASTRO_INEXISTENTE`, `SEM_ALTERACOES`, `INTERVALO_24H`, `PROPOSTA_INEXISTENTE`, `PROPOSTA_ALTERADA`,
`ACAO_DIFERENTE_DA_PROPOSTA`, `SEM_DECISAO_HUMANA`, `PROPOSTA_REJEITADA`, `PROPOSTA_JA_EXECUTADA`,
`APROVACAO_EXPIRADA`, `APROVACAO_JA_UTILIZADA`, `APROVACAO_DE_OUTRA_ACAO`, `CADASTRO_MUDOU`, `DECISAO_INVALIDA`,
`MOTIVO_OBRIGATORIO`, `DECISAO_JA_REGISTRADA`, `APROVADOR_NAO_AUTORIZADO`, `APROVADOR_E_AUTOR`.

Erros comuns a todas as rotas: `400 CORPO_INVALIDO`, `401 TOKEN_AUSENTE_OU_INVALIDO` / `CREDENCIAL_AUSENTE` /
`CREDENCIAL_INVALIDA`, `403 ESCOPO_INSUFICIENTE`, `404 ROTA_INEXISTENTE`, `405 METODO_NAO_PERMITIDO`,
`413 CORPO_GRANDE_DEMAIS` (limite de 16 KB), `421 HOST_RECUSADO`, `500 ERRO_INTERNO`.

## Leitura (não altera nada)

### `GET /health`
Sem credencial. `200 { status: "ok", servico, versao, dados: "fictícios", agora }`.

### `GET /api/car/:numero` (agente, `leitura`)
`numero` no formato fictício `MT-LAB-000000`.
- `200` com `numero`, `imovel`, `titular`, `municipio`, `area_ha`, `situacao`, `versao`, `situacao_sincronizacao`,
  `alteracoes_pendentes[] {id, descricao, registrada_em}`, `ultima_sincronizacao_em`, `pode_sincronizar_agora`,
  `impedimentos[] {codigo, mensagem}`, `janela` (ver abaixo), `dados_ficticios: true`.
- `400 NUMERO_INVALIDO` · `404 CADASTRO_INEXISTENTE`.

`janela`: `{ ultima_sincronizacao_em, ultima_sincronizacao_cuiaba, horas_desde, janela_horas: 24, libera_em,
libera_em_cuiaba, dentro_da_janela }`.

### `GET /api/car/:numero/sincronizacao` (agente, `leitura`)
`200 { numero, ...janela, ultima_sincronizacao: {id, executada_em, origem, ...} | null, alteracoes_pendentes: <quantidade> }`.
`400` / `404` como acima.

### `GET /api/car/:numero/historico` (agente, `leitura`)
`200 { numero, sincronizacoes[] (da mais nova para a mais antiga), propostas[] {id, status, executada, criada_em} }`.

### `GET /api/propostas/:id` (agente, `leitura`)
`200 { proposta (com decisao: null | {aprovacao_id, decisao, motivo, aprovador_id, aprovador_nome, decidida_em,
expira_em, utilizada, canal}), pode_executar_agora, impedimentos_para_executar[] }`. `404 PROPOSTA_INEXISTENTE`.
`pode_executar_agora` usa a mesma conferência da execução (`validarExecucao`), sem gravar nada.

## Escrita 1: proposta (não executa nada)

### `POST /api/propostas` (agente, `proposta`)
Corpo: `{ "numero": "MT-LAB-000001", "justificativa": "texto (opcional, até 600)" }`.
- A API monta a ação exata a partir do cadastro atual: `{ operacao: "sincronizar_car", numero, versao_cadastro,
  alteracoes: [ids em ordem] }` e calcula `hash_acao = "sha256:" + SHA-256(JSON canônico da ação)`.
- `201 { proposta, proximo_passo }` com `status: "aguardando_aprovacao"`, **`executada: false`**, `criada_por`,
  `criada_em`, `justificativa`, `alteracoes`, `riscos[]`, `regra_24h`, `validade_aprovacao_minutos: 15`.
- `200 { proposta, reaproveitada: true }` se já existe proposta pendente com a mesma impressão digital.
- `422 PROPOSTA_NAO_PERMITIDA` com `motivos` (`SEM_ALTERACOES`, `INTERVALO_24H`) e `janela`. Nada é criado.
- `400` / `404` para número inválido ou inexistente.

## Escrita 2: decisão humana (só aprovador)

### `POST /api/aprovacoes` (aprovador)
Corpo: `{ "proposta_id": "PROP-0001", "decisao": "aprovada" | "rejeitada", "motivo": "texto (obrigatório para rejeitar)" }`.
- `201 { aprovacao, proposta: {id, status, executada: false} }`. A `aprovacao` registra `id`, `proposta_id`,
  `decisao`, `motivo`, `aprovador_id`, `aprovador_nome`, `papel`, `decidida_em`, **`hash_acao` e `acao`** (vínculo
  com o conteúdo exato), `expira_em` (decisão + 15 minutos; `null` na rejeição), `utilizada: false`, `canal`.
- `401` sem credencial ou chave errada · `403 AGENTE_NAO_APROVA` (token do agente) · `403 DECISAO_RECUSADA` com
  `APROVADOR_NAO_AUTORIZADO` ou `APROVADOR_E_AUTOR` · `404` proposta inexistente · `409 DECISAO_JA_REGISTRADA` ·
  `422` com `DECISAO_INVALIDA`, `MOTIVO_OBRIGATORIO` ou `PROPOSTA_ALTERADA`.

## Escrita 3: execução (só com aprovação humana válida)

### `POST /api/sincronizacoes` (agente, `execucao`)
Corpo: `{ "proposta_id": "PROP-0001", "numero": "MT-LAB-000001", "hash_acao": "sha256:..." }`.

Conferência **no momento da escrita**, com o estado atual lido do disco, dentro da fila de escrita (uma de cada vez):

1. A proposta existe e o conteúdo guardado ainda gera a mesma impressão digital (`PROPOSTA_ALTERADA`).
2. O pedido é a mesma ação da proposta: número e `hash_acao` iguais (`ACAO_DIFERENTE_DA_PROPOSTA`).
3. Não foi executada antes (`PROPOSTA_JA_EXECUTADA`).
4. Há decisão humana **aprovada** (`SEM_DECISAO_HUMANA`, `PROPOSTA_REJEITADA`), da mesma ação
   (`APROVACAO_DE_OUTRA_ACAO`), dentro da validade (`APROVACAO_EXPIRADA`) e ainda não usada (`APROVACAO_JA_UTILIZADA`).
5. Regras de negócio de novo: cadastro existe, há alterações pendentes, 24 horas desde a última sincronização.
6. O cadastro atual ainda corresponde à ação aprovada: versão e alterações (`CADASTRO_MUDOU`).

Resultados:
- `200 { executada: true, mensagem, sincronizacao, antes, depois, diferencas[] {campo, antes, depois} }`. A aprovação
  é marcada como utilizada **antes** da escrita; depois são gravados o cadastro (versão + 1, alterações aplicadas,
  `ultima_sincronizacao_em`), a sincronização e a proposta (`executada: true`).
- `409 EXECUCAO_BLOQUEADA` com todos os `motivos`. **Nada é gravado** e a aprovação não é consumida.
- `404 EXECUCAO_BLOQUEADA` com `PROPOSTA_INEXISTENTE`.

## Painel (só aprovador autorizado)

- `GET /painel`, `/painel/painel.js`, `/painel/painel.css`: página local (CSP `default-src 'self'`).
- `GET /api/painel/resumo` (aprovador com `pode_aprovar`): propostas com decisões, aprovações, sincronizações
  recentes, cadastros, auditoria (últimos 400 registros), verificação da cadeia e resumos das execuções gravadas do
  Claude Code. `403 AGENTE_NAO_APROVA` para o agente; `403 APROVADOR_NAO_AUTORIZADO` para quem não pode aprovar.

## Auditoria

Arquivo `dados/estado/auditoria.jsonl`: uma linha por evento, só acrescentada. Tipos: `consulta`, `proposta`,
`decisao`, `tentativa_execucao`, `execucao`, `bloqueio`, `erro`, `acesso_negado`. Cada registro tem `seq`, `em`,
`tipo`, `requisicao`, `rota`, `ator {tipo, id}`, `via`, os dados do evento (na execução: `antes`, `depois`,
`diferencas`), `hash_anterior` e `hash` (encadeamento). Campos com nome de chave, token ou senha são removidos antes de
gravar. Conferência: `npm run auditoria:verificar`.
