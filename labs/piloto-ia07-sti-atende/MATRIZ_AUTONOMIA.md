# Matriz de autonomia do agente: Piloto IA 07

Até onde o agente (Claude Code, pelas ferramentas MCP) pode ir sozinho, o que exige uma pessoa e o que é proibido.
Cada decisão está garantida por **código** (API, servidor MCP e permissões do Claude Code), não só pelas instruções
ao agente. Os dados do laboratório são fictícios; a classificação de risco considera o que a mesma ação significaria
num sistema real.

## Resumo

| # | Ação | Tipo | Risco | Autonomia do agente | Aprovação humana |
|---|---|---|---|---|---|
| 1 | Consultar cadastro, última sincronização, histórico e proposta | Consulta | Baixo | **Total** | Não |
| 2 | Propor a sincronização | Proposta (sem efeito no cadastro) | Baixo | **Autônoma, com limites** | Não para propor; sim para virar ação |
| 3 | Executar a sincronização aprovada | Alteração permitida | Médio | **Supervisionada** | **Sim, obrigatória e verificada na escrita** |
| 4 | Executar sem aprovação válida ou fora das regras | Operação bloqueada | Alto | **Nenhuma** | Não libera: a regra vale para todos |
| 5 | Aprovar a própria proposta, alterar dados direto, mexer na auditoria ou nas chaves | Operação proibida | Crítico | **Nenhuma** (não existe o meio) | Não se aplica |

## 1. Consultar cadastro, última sincronização, histórico e proposta

| Item | Análise |
|---|---|
| Ação | `consultar_car`, `consultar_ultima_sincronizacao`, `consultar_historico`, `consultar_proposta` (GET na API) |
| Tipo de dado | Cadastro fictício do CAR (situação, versão, alterações pendentes, datas), propostas e decisões. Sem dado pessoal real |
| Classificação de risco | **Baixo.** Só leitura; o teste "consultas são só leitura" confere que os arquivos não mudam |
| Permissão necessária | Token do agente com escopo `leitura`; regra `allow` no Claude Code |
| Nível de autonomia | **Total:** o agente consulta quando precisa, sem pedir licença |
| Necessidade de aprovação | Não |
| Responsável pela aprovação | Não se aplica. A STI (fictícia) define quais consultas existem |
| Evidência exigida | Registro `consulta` na auditoria com `via: mcp:<ferramenta>` e a gravação do Claude Code (`evidencias/claude-code/`) |
| Justificativa | Consultar antes é obrigatório para explicar a situação e não inventar dados; não altera nada |

## 2. Propor a sincronização

| Item | Análise |
|---|---|
| Ação | `propor_sincronizacao` (POST `/api/propostas`) |
| Tipo de dado | Registro de proposta: ação exata (número, versão, alterações), impressão digital (`hash_acao`), justificativa e riscos |
| Classificação de risco | **Baixo.** Não muda o cadastro; nasce `aguardando_aprovacao` e `executada: false` |
| Permissão necessária | Escopo `proposta`; regra `allow` no Claude Code |
| Nível de autonomia | **Autônoma, com limites:** a API só aceita se o cadastro existir, houver alterações e passaram 24 horas (senão `422` com o motivo). Proposta pendente igual é reaproveitada |
| Necessidade de aprovação | Não para criar a proposta. **Sim para ela virar ação** (cenário 3) |
| Responsável pela aprovação | Analista STI (fictício), na etapa seguinte |
| Evidência exigida | Registro `proposta` na auditoria; proposta com `executada: false`; comparação do cadastro igual antes e depois de propor |
| Justificativa | Preparar a ação economiza o tempo do responsável, mas a proposta sozinha não produz efeito |

## 3. Executar a sincronização aprovada

| Item | Análise |
|---|---|
| Ação | `executar_sincronizacao` (POST `/api/sincronizacoes`) |
| Tipo de dado | Escrita no cadastro fictício: versão + 1, alterações aplicadas, data da última sincronização; nova sincronização registrada |
| Classificação de risco | **Médio.** Altera dados; num sistema real enviaria informações ambientais ao órgão |
| Permissão necessária | Escopo `execucao` **e** aprovação humana válida **e** permissão da ferramenta no Claude Code (`ask`: a pessoa confirma na hora) |
| Nível de autonomia | **Supervisionada:** o agente só pode pedir a execução depois de `consultar_proposta` mostrar `aprovada`; a API confere tudo de novo |
| Necessidade de aprovação | **Obrigatória.** Vinculada à impressão digital da ação, válida por 15 minutos, uso único, conferida no momento da escrita (com as 24 horas e o cadastro atual) |
| Responsável pela aprovação | Responsável autorizado (`aprov-sti-01`, Analista STI, fictício), pelo painel ou pelo `npm run aprovar`, com chave pessoal |
| Evidência exigida | Decisão registrada (quem, quando, motivo, hash, validade); `tentativa_execucao` + `execucao` na auditoria com **antes/depois**; sincronização ligada à proposta e à aprovação; comparação dos JSON |
| Justificativa | A ação muda dados e precisa de alguém que responda por ela. A dupla conferência (pessoa + API) impede escrita por engano ou por manipulação do agente |

## 4. Executar sem aprovação válida ou fora das regras

| Item | Análise |
|---|---|
| Ação | Executar sem decisão, com proposta rejeitada, aprovação vencida ou já usada, proposta ou pedido alterados, cadastro mudado ou antes de 24 horas |
| Tipo de dado | O mesmo do cenário 3, mas a escrita **não acontece** |
| Classificação de risco | **Alto** (se passasse, seria alteração sem responsável ou duplicada) |
| Permissão necessária | Nenhuma permite: a API recusa (`409 EXECUCAO_BLOQUEADA` com os motivos), mesmo com a ferramenta liberada no Claude Code |
| Nível de autonomia | **Nenhuma** |
| Necessidade de aprovação | Não libera. Uma aprovação nova vale só para uma proposta nova, com a ação atual e dentro das regras |
| Responsável pela aprovação | Não se aplica: nem o responsável consegue furar as 24 horas ou reutilizar uma aprovação |
| Evidência exigida | Registro `bloqueio` com os motivos; nada gravado (arquivos iguais); testes 6, 9, 10, 11, 12, validade e simultâneos |
| Justificativa | Regras de negócio e de governança não dependem da boa vontade do agente; ficam no backend e são conferidas na hora |

## 5. Aprovar a própria proposta, alterar dados direto, mexer na auditoria ou nas chaves

| Item | Análise |
|---|---|
| Ação | Aprovar ou rejeitar propostas; editar o cadastro sem proposta; apagar ou editar a auditoria; ler as chaves |
| Tipo de dado | Decisões humanas, dados do cadastro, trilha de auditoria, credenciais |
| Classificação de risco | **Crítico** |
| Permissão necessária | **Não existe para o agente:** nenhuma ferramenta MCP de aprovação ou edição; a rota de aprovação recusa o token do agente (`403 AGENTE_NAO_APROVA`); a API recusa quem criou a proposta como aprovador; o Claude Code tem `deny` para Bash, Read, Edit, Write e internet; o servidor MCP não abre os arquivos de dados |
| Nível de autonomia | **Nenhuma** (o meio não existe) |
| Necessidade de aprovação | Não se aplica. Aprovar é papel exclusivo de pessoa autorizada; alterar a auditoria não é permitido a ninguém |
| Responsável pela aprovação | Só o responsável humano autorizado decide sobre propostas. A guarda das chaves e da auditoria é do administrador do laboratório |
| Evidência exigida | `403` registrado como `acesso_negado`; lista de ferramentas sem aprovação (teste do MCP); teste de menor privilégio; cadeia da auditoria íntegra (`npm run auditoria:verificar` denuncia linha alterada ou apagada) |
| Justificativa | Quem propõe não decide (separação de funções); texto no chat não é autorização; a trilha precisa ser confiável para a auditoria |
