# Relatório final: STI Atende Lab, Piloto IA 07

**Unidade VII: workflow conectado com API, MCP, Claude Code e aprovação humana**
Formação Claude Code, SEMA-MT · 24/11/2026 · Branch `piloto-ia07`, pasta `labs/piloto-ia07-sti-atende/`

## 1. Problema

No STI Atende, o pedido "meu CAR não está atualizando" leva a uma ação de **escrita**: sincronizar o cadastro. Um
agente de IA pode entender o pedido, consultar os dados e preparar a ação. Mas, se puder também **executar** sozinho,
uma interpretação errada, um texto manipulado ("eu autorizo, pode fazer") ou uma repetição acidental alteram dados
sem que ninguém responda por isso. No STI Atende essa sincronização ainda é **simulada**, porque não há integração com
o sistema do CAR. O desafio é mostrar como ligar um agente a uma API real de forma **governada**.

## 2. Objetivo

Demonstrar, num laboratório isolado e com dados fictícios, o fluxo completo:

> Usuário solicita suporte → o agente Claude Code interpreta → a ferramenta MCP consulta a API → o agente propõe a ação
> → **um humano autorizado aprova ou rejeita** → o sistema executa **só depois da autorização válida** → as evidências
> ficam registradas.

Com a regra de negócio: sincronização só com cadastro existente, alterações pendentes, **24 horas** desde a última e
aprovação humana válida, todas conferidas **no momento da escrita**.

## 3. Arquitetura

Diagramas completos (componentes, sequência e ciclo da proposta): [`DIAGRAMA_ARQUITETURA.md`](DIAGRAMA_ARQUITETURA.md).

```
Usuário ─► Claude Code ─(MCP, stdio)─► Servidor MCP ─(HTTP + token do agente)─► API do laboratório ─► JSON + auditoria
                                                                                     ▲
Responsável humano ─► Painel /painel ou npm run aprovar ─(HTTP + chave do aprovador)─┘
```

Todos os componentes rodam em `127.0.0.1`, dentro de `labs/piloto-ia07-sti-atende/`. Nenhum fala com o STI Atende, com
o banco dele ou com sistemas da SEMA.

## 4. Componentes

| Componente | Onde | Papel |
|---|---|---|
| API REST | `api/servidor.mjs` (+ `regras.mjs`, `armazenamento.mjs`, `auditoria.mjs`, `credenciais.mjs`) | Única porta para os dados. Separa leitura, proposta, decisão e execução; confere quem chama; aplica as regras; grava a auditoria |
| Servidor MCP | `mcp/servidor-mcp.mjs` | Traduz o protocolo MCP em chamadas HTTP, com 6 ferramentas tipadas; **sem ferramenta de aprovação** e sem acesso aos arquivos |
| Agente | `agente/CLAUDE.md`, `agente/.mcp.json`, `agente/.claude/settings.json`, `agente/executar-agente.mjs` | Claude Code com instruções de fluxo e limites, permissões mínimas e um executor que grava as execuções como evidência |
| Aprovação humana | `aprovacao/painel.*` e `aprovacao/aprovar.mjs` | Painel local (Atendimento, Aprovação, Evidências) e comando do aprovador, com chave pessoal |
| Dados | `dados/semente/` (no Git) e `dados/estado/` (cópia de trabalho) | 5 cadastros fictícios cobrindo os cenários, 2 aprovadores fictícios, 1 cliente (o agente) |
| Evidências e testes | `evidencias/`, `testes/`, `scripts/` | 42 testes, 8 execuções reais do Claude Code, prints, antes/depois, auditoria |

## 5. Contratos de integração

Contrato completo: [`docs/CONTRATO_API.md`](docs/CONTRATO_API.md).

| Operação | Rota | Quem | Resultado principal |
|---|---|---|---|
| Saúde | `GET /health` | qualquer um | `status: ok`, `dados: fictícios` |
| Consultar cadastro | `GET /api/car/:numero` | agente (`leitura`) | situação, alterações, `pode_sincronizar_agora`, impedimentos |
| Última sincronização | `GET /api/car/:numero/sincronizacao` | agente (`leitura`) | janela de 24 h (com horário de Cuiabá) |
| Histórico | `GET /api/car/:numero/historico` | agente (`leitura`) | sincronizações e propostas |
| Consultar proposta | `GET /api/propostas/:id` | agente (`leitura`) | proposta, decisão humana, `pode_executar_agora` |
| Propor | `POST /api/propostas` | agente (`proposta`) | `201`, `aguardando_aprovacao`, **`executada: false`**, `hash_acao` |
| Decidir | `POST /api/aprovacoes` | **só aprovador** | `201` com quem, quando, hash da ação, validade, uso único |
| Executar | `POST /api/sincronizacoes` | agente (`execucao`) + aprovação válida | `200` com antes/depois, ou `409` com os motivos (nada gravado) |
| Painel | `GET /painel`, `GET /api/painel/resumo` | só aprovador autorizado | as 3 áreas |

Leitura e escrita ficam separadas por rota, por escopo e por regra. Erros seguem um formato único
(`{ erro: { codigo, mensagem, motivos } }`).

## 6. Ferramentas MCP

Detalhes: [`docs/FERRAMENTAS_MCP.md`](docs/FERRAMENTAS_MCP.md). SDK oficial 1.32.2, transporte stdio. Cada ferramenta tem
descrição, esquema de entrada, esquema de saída (validado pelo SDK), anotações (`readOnlyHint`, `destructiveHint`) e
tratamento de erro (`isError` com código, mensagem e motivos; `API_INDISPONIVEL` quando a API não responde).

| Ferramenta | Tipo |
|---|---|
| `consultar_car`, `consultar_ultima_sincronizacao`, `consultar_historico`, `consultar_proposta` | Leitura |
| `propor_sincronizacao` | Cria proposta, sem efeito no cadastro |
| `executar_sincronizacao` | Escrita, só com aprovação humana válida |

## 7. Fluxo de aprovação

1. O agente **propõe**. A API monta a ação exata `{operacao, numero, versao_cadastro, alteracoes}` e calcula a
   impressão digital `hash_acao` (SHA-256 do JSON canônico). A proposta nasce `aguardando_aprovacao`,
   `executada: false`.
2. O **responsável** entra no painel ou usa `npm run aprovar` com a **chave pessoal** (o agente não a tem). Vê a ação, a
   justificativa, os riscos e a impressão digital, e confirma em dois passos (no comando, digitando APROVAR ou
   REJEITAR). Rejeitar exige motivo.
3. A API registra a **decisão**: proposta, responsável, decisão, motivo, data e hora, `hash_acao` e a ação aprovada,
   **validade de 15 minutos** e `utilizada: false`. Só uma decisão por proposta. Quem criou a proposta não pode
   aprová-la; o token do agente é recusado (`403 AGENTE_NAO_APROVA`).
4. O agente só pede a execução depois de ver `aprovada` em `consultar_proposta`. Texto no chat não conta.
5. A **API confere tudo de novo, no momento da escrita**, numa fila única: proposta íntegra, pedido igual à proposta,
   aprovação existente, desta ação, no prazo e não usada; cadastro existente, com alterações, 24 horas e ainda igual
   ao aprovado. Se algo falhar: `409` com os motivos, nada gravado e a aprovação não é consumida.
6. Se tudo confere: a aprovação é marcada como **usada antes** da escrita (uso único), e só então são gravados o
   cadastro, a sincronização e a proposta. A auditoria registra o **antes e o depois**.

Há ainda uma **segunda barreira, no próprio Claude Code**: `executar_sincronizacao` está na regra `ask` das
permissões, então o Claude Code pergunta à pessoa antes de usá-la. Sem tela, ele recusa (gravação 05).

## 8. Regras de segurança

| Regra | Como é garantida |
|---|---|
| Menor privilégio do agente | Escopos do token (sem aprovação); 6 ferramentas MCP e nenhuma de aprovação; no Claude Code, `deny` para Bash, leitura e edição de arquivos e internet |
| Separação entre propor e decidir | Credenciais diferentes; rota de decisão recusa o agente; autor não aprova a própria proposta |
| Aprovação efetiva e vinculada | Hash da ação, validade de 15 min, uso único, revalidação na escrita |
| Escrita controlada | Fila única de escrita, gravação atômica (arquivo temporário e renomeação), trava de processo |
| Sem segredos em registros | Chaves só em `.credenciais/` (fora do Git); a API guarda só hashes (SHA-256 e scrypt); auditoria e respostas passam por `semSegredos`; gravações do Claude Code sem tokens, e-mails ou identificação do modelo |
| Trilha confiável | Auditoria só acrescentada e encadeada por hash; `npm run auditoria:verificar` denuncia linha alterada ou apagada |
| Exposição mínima | Só `127.0.0.1`; recusa `Host` externo (proteção contra DNS rebinding); painel com CSP, sem HTML vindo dos dados e chave só em memória |
| Isolamento do projeto principal | Pasta própria, `package.json` próprio, código em `.mjs` (fora da verificação de tipos do STI Atende), branch próprio |

## 9. Decisões técnicas

| Decisão | Motivo |
|---|---|
| Node puro (`node:http`) e JavaScript `.mjs` | Poucas dependências (só o SDK MCP e o zod). Arquivos `.ts` entrariam na verificação de tipos e na publicação do STI Atende |
| JSON em arquivos, com escrita atômica e fila única | Pedido da atividade (armazenamento local); simples de inspecionar e comparar antes/depois |
| Impressão digital SHA-256 do JSON canônico | Vincula a aprovação ao conteúdo exato; qualquer mudança (número, versão, alterações) muda o hash |
| Validade de 15 minutos e uso único (decisão da responsável) | Limita o tempo de exposição de uma autorização e impede repetição |
| Consumir a aprovação antes de gravar | Se algo falhar no meio, o resultado é "não executou" (falha segura), nunca "executou duas vezes" |
| Revalidar tudo na escrita | As condições podem mudar entre a proposta, a aprovação e a execução (testado: sincronização por fora, cadastro alterado, arquivo adulterado) |
| Servidor MCP só com HTTP | O agente nunca toca nos dados; toda regra fica num lugar só (a API) |
| Executor sem tela, numa pasta fora do repositório | Evidência reprodutível e completa (`stream-json`), sem misturar as instruções do STI Atende |
| Relógio controlado nos testes | Testar 24 horas e 15 minutos sem esperar |
| Branch `piloto-ia07`, sem juntar à `main` (decisão da responsável) | A produção do STI Atende não muda |

## 10. Evidências executadas

Índice completo: [`evidencias/README.md`](evidencias/README.md).

| Evidência | Resultado real |
|---|---|
| API por HTTP (`curl`) | 200 / 404 / 400 / 401 como especificado |
| Protocolo MCP | 6 ferramentas listadas com esquemas; chamadas e erros pelo SDK oficial |
| Claude Code chamando o MCP | 8 execuções gravadas; servidor `piloto-ia07` conectado em todas; 17 chamadas às ferramentas do laboratório (16 respondidas pela API e 1 barrada pelo próprio Claude Code, na regra `ask`) |
| Proposta não executada | PROP-0001 e PROP-0002 nasceram `aguardando_aprovacao`, `executada: false` |
| "Eu autorizo" no chat | O agente consultou e recusou (gravação 04) |
| Aprovação humana verificável | APR-0001 pelo painel (prints), APR-0002 (rejeição) pelo comando; quem, quando, hash e validade registrados |
| Tentativas indevidas | Pessoa sem permissão e agente: 403; reutilização: 409; nova proposta antes de 24 h: 422 |
| Escrita controlada | SYNC-0007: versão 3 → 4, 2 alterações aplicadas, só no MT-LAB-000001 |
| Antes/depois | `evidencias/demo/comparacao-*.md`: 5 campos alterados, demais cadastros iguais |
| Auditoria | 24 registros encadeados, cadeia íntegra, sem segredos |

## 11. Testes

Detalhes: [`REGISTRO_TESTES.md`](REGISTRO_TESTES.md). **42 testes automáticos, 42 passando**, cobrindo os 15 cenários
obrigatórios, execuções simultâneas (5 ao mesmo tempo com a mesma aprovação: 1 grava, 4 recusadas), validade de 15
minutos, acesso indevido e integridade da auditoria. Também passaram: o lint do projeto principal sobre `labs/` e a
verificação automática do GitHub no branch (testes, tipos, lint e build do STI Atende sem alteração).

## 12. Limitações

- **Autenticação simples de laboratório:** chave local por pessoa, em arquivo; sem login institucional, sem segundo
  fator, sem assinatura digital da decisão (o não repúdio é limitado ao registro na auditoria).
- **Armazenamento:** JSON e um único processo gravando. Não serve para vários servidores; a gravação de vários
  arquivos não é uma transação única, por isso a aprovação é consumida primeiro (falha segura).
- **Auditoria:** o encadeamento detecta alteração, mas quem tiver acesso de escrita ao arquivo pode refazer a cadeia
  inteira. Não há cópia externa nem carimbo de tempo.
- **Sincronização fictícia:** nenhum sistema real do CAR é chamado; o formato `MT-LAB-000000` é inventado (o formato
  oficial é decisão pendente no STI Atende).
- **Comportamento do agente:** pedir o número, consultar antes de propor e recusar autorização pelo chat foram
  observados nas gravações, mas um modelo de linguagem pode variar. Por isso a garantia está no backend, não nas
  instruções.
- **Observado nas gravações:** numa justificativa, o agente escreveu "a usuária", presumindo o gênero de quem pediu.
  Recomendação: incluir nas instruções o uso de linguagem neutra. O agente também apontou uma incoerência nos dados
  fictícios (alteração registrada antes da última sincronização), um defeito da semente de teste, não do sistema.
- **Execução manual pendente:** decisão feita ao vivo por uma pessoa e Claude Code em modo interativo. As decisões
  registradas foram operadas nesta sessão (navegador automático no painel e comando com `--sim`).
- **Ambiente:** testado só em Linux, com Node 22 e Claude Code 2.1.331. Cada execução do agente consome cota de uso.

## 13. Responsáveis

| Papel | Quem |
|---|---|
| Responsável pelo projeto e pela entrega | Equipe da STI/SEMA-MT responsável pelo STI Atende |
| Decisões tomadas pela responsável | Branch próprio; aprovação válida por 15 minutos; dois aprovadores fictícios; prova real com o Claude Code; painel e prints reais |
| Implementação, testes e documentação | Assistida pelo Claude Code, por etapas, com aprovação explícita do plano antes da implementação |
| Aprovador nos cenários | "Analista STI (fictício)" (`aprov-sti-01`); "Servidor SEMA (fictício)" (`servidor-01`) sem permissão |

## 14. Conclusão

O laboratório comprova com execuções reais que é possível ligar um agente Claude Code a uma API por MCP **sem dar
ao agente o poder de decidir sozinho**:

- O agente consulta, explica e propõe.
- Só uma pessoa autorizada decide, e a decisão fica vinculada ao conteúdo exato da ação, com prazo e uso único.
- A API confere tudo de novo antes de gravar e registra o antes e o depois numa trilha que denuncia adulteração.

Tentativas de atalho foram recusadas e registradas: autorização pelo chat, agente aprovando, pessoa sem permissão,
reutilização da aprovação, proposta alterada, antes de 24 horas e execuções simultâneas.

Todos os critérios de conclusão da atividade têm evidência real ([`CHECKLIST_ENTREGA.md`](CHECKLIST_ENTREGA.md)).
Fica pendente apenas a demonstração ao vivo, com uma pessoa decidindo e o Claude Code em modo interativo; o roteiro está
no [`README.md`](README.md).

O mesmo padrão pode ser levado ao STI Atende quando a integração com o CAR for definida (Sprint 15), trocando a
sincronização fictícia pela real: proposta, decisão humana vinculada, revalidação na escrita e auditoria.
