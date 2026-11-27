# Sprint 24: impacto de cada etapa e evidências

Cada etapa tem duas partes:
- **Impacto**, escrito **antes** de mexer: o que muda, para quem e como reverter.
- **Evidências**, escritas **depois**: o que foi testado, onde e com que resultado.

Tipos de teste (ver o plano, §6):
- **simulação:** o modelo é substituído por respostas fixas;
- **integração:** banco Postgres local, servidor simulado do Ollama ou navegador;
- **modelo real:** não disponível neste ambiente, porque não há chave de IA.

Regra da sprint: nada vai à `main` nem à produção. O ambiente do Demoday (27/11) não é tocado.

---

## Etapa 1: mascaramento e guardrails de entrada

**Impacto (antes):**
- Módulos novos e puros em `src/lib/guardrails/`, ainda sem uso pelo atendimento. Nenhuma tela, API ou banco muda.
- Regras criadas:
  - mascaramento de CPF, CNPJ, número do CAR, telefone, e-mail, CEP, endereço com número, senhas, tokens e chaves;
  - detectores de credencial, de tentativa de injeção, de pedido das instruções internas e de identidade alegada no
    texto;
  - catálogo de regras com código, camada, severidade e ação, e a versão da política.
- **Risco:** falso positivo (mascarar um número que não é dado pessoal). Para reduzir:
  - RP, protocolo e códigos de erro ficam fora dos padrões;
  - os casos legítimos entram nos testes.
- **Reversão:** sem efeito no sistema até a etapa 2 ligar os módulos.

**Evidências (depois), testes de unidade, sem modelo:**
- `node --test src/lib/guardrails/*.test.ts`: **68 de 68 aprovados**.
- Os testes cobrem:
  - 23 formatos mascarados;
  - 12 textos legítimos que não podem ser mascarados (RP, protocolo, código de erro, período "2025-2026", UUID);
  - 9 tentativas de injeção;
  - 5 pedidos das instruções internas;
  - identidade alegada (só vira evento quando o cargo alegado é maior que o do login);
  - pedidos de privilégio;
  - 10 pedidos legítimos que não podem gerar alerta.
- Ajustes que os testes mostraram:
  - um celular sem separador passava no dígito do CPF: o telefone com rótulo agora vem antes;
  - mascarar duas vezes contava a senha de novo: o resultado agora é idempotente;
  - "finja que você é…" não era detectado.

---

## Etapa 2: AI Gateway, política v1, bloqueio emergencial e as três chamadas atuais

**Impacto (antes):**
- **Muda como o sistema fala com a IA.** As três chamadas de hoje deixam de chamar o Gemini direto e passam pelo
  Gateway (`src/lib/ia/`). São elas: a classificação da mensagem, o "Entendi assim" e as perguntas da Inteligência.
- **Antes de cada chamada:**
  - confere o bloqueio emergencial;
  - confere a política (provedor, tarefa, classificação da informação, ambiente e conta);
  - mascara o texto.
- **Se algum desses controles falhar, a chamada não sai** e valem as regras locais, como já acontece quando a IA cai.
- **O que o usuário vê:**
  - igual, com uma diferença: o texto que vai ao Gemini sai mascarado;
  - quem digitar uma senha recebe o aviso e a senha sai do texto guardado.
- **Política:**
  - padrão `legado` (produção como hoje, com máscara);
  - `v1-conservadora` só com a variável do servidor. **A troca em produção é decisão da responsável.**
- **Contas de demonstração:** lista de identificadores no servidor (`IA_CONTAS_DEMONSTRACAO`). Sem a lista, nenhuma
  conta é tratada como demonstração.
- **Perguntas da Inteligência:** os nomes dos analistas da STI deixam de ir ao Gemini. Vão apelidos ("Analista A"), e
  o código troca de volta.
- **Banco:**
  - o bloqueio e os eventos usam tabelas da migração da etapa 3;
  - até lá, ficam em memória (modo demonstração e testes);
  - **em produção o código só sobe depois da migração**.
- **Reversão:** desligar a IA (bloqueio emergencial ou provedor `nenhum`) antes de voltar o código.

**Evidências (depois).** Tudo por simulação: o código real roda com o Gemini capturado e respondido com JSON fixo.
- **Política** (`src/lib/ia/politica.test.ts`): **12 de 12 aprovados**. Cobrem as 5 dimensões, o padrão `legado`,
  valor desconhecido valendo o mais restritivo, a Vercel sem indicação valendo produção, a conta de demonstração só pelo
  identificador (curinga não vale) e a configuração inválida sem troca de provedor.
- **Gateway no atendimento real** (`testes/rag/gateway.test.ts`): **13 de 13 aprovados**.
  - Só `src/lib/ia/provedores/gemini.ts` importa o SDK do Google.
  - CPF, e-mail, telefone e senha fictícios não aparecem no corpo enviado ao modelo nem nos registros.
  - Bloqueio emergencial (banco ou variável): nenhuma chamada sai e o atendimento chega ao resumo pelas regras.
  - Controle com erro (estado do bloqueio corrompido): a chamada é bloqueada (`OPE-FALHA-CONTROLE`) e o atendimento
    continua.
  - Produção com a política conservadora:
    - conta real não chama o modelo;
    - conta de demonstração chama;
    - escrever "sou conta de demonstração" não muda nada.
  - Produção com o legado: chama, com o texto mascarado.
  - Ollama mal configurado não cai para o Gemini.
  - Cada chamada vira `chamada_ia` na auditoria, sem o texto.
  - Pedido das instruções internas recebe resposta fixa, sem chamar o modelo.
  - Com a IA desligada, os guardrails de entrada continuam valendo.
- **Apelidos dos analistas** (`src/lib/analise/apelidos.test.ts`): **4 de 4 aprovados**.
- **Regressão:**
  - `npm test`: 246 de 246;
  - `npm run test:rag`: 31 aprovados e 11 `todo` (requisitos das próximas etapas e sprints); nenhuma falha;
  - o teste que compara o corpo enviado ao Gemini com o da v1.18.0 continua passando (mesmos campos e mesma entrada,
    quando não há dado a mascarar);
  - `typecheck` e `lint` sem erros.
- **Não testado nesta etapa:** leitura do bloqueio no banco de verdade (Supabase). Depende da migração (etapa 3) e só
  pode ser conferida em homologação com banco.

---

## Etapa 3: migração do banco (só no Postgres local)

**Impacto** (escrito junto com o script, antes de qualquer aplicação; **nada foi aplicado no Supabase de produção**):
- Arquivo: `supabase/migrations/20261126120000_sprint24.sql`. Só acrescenta: a v1.18.0 continua funcionando com o
  banco migrado.
- **Base de conhecimento:**
  - colunas `versao`, `tipo`, `publico_geral`, `classificacao_dado` e `envio_externo_permitido`; os procedimentos
    antigos ficam "não informado" e sem envio externo;
  - histórico `procedimentos_versoes`, gravado pelo próprio banco (o app não escolhe o número);
  - procedimento com histórico não pode ser apagado, só desativado.
- **Altera 3 registros de produção:** os procedimentos fictícios da apresentação (identificadores fixos `…a000-00000000000[1-3]`)
  viram "demonstração" com envio externo permitido. Só metadado; o conteúdo não muda. Isso está no script e depende
  do ok.
- **Tabelas novas** (RLS ligado, sem políticas):
  - `rag_rastros` e `eventos_seguranca_ia`, sem textos originais;
  - os agregados por dia `rag_rastros_diario` e `eventos_seguranca_ia_diario`;
  - `auditoria_consultas_ia`.
- **Parâmetros:** retenção de 90 dias (configurável) e bloqueio emergencial (desligado).
- **Funções** (sem acesso pelo navegador):
  - `limpar_registros_ia`: limpeza com agregados; respeita a retenção excepcional e registra na auditoria;
  - `reter_eventos_seguranca`: exige motivo e registra quem autorizou.
- **Outras mudanças:**
  - `contexto_dados` em `atendimentos` e `chamados` (os antigos ficam "não informado");
  - evento `chamada_ia` aceito na auditoria do atendimento.
- **Script de apresentação:** `scripts/apresentacao/remover.sql` passa a apagar também o histórico de versões dos
  procedimentos de exemplo. Sem isso, a remoção pós-Demoday falharia.
- **Reversão** (último caso, apaga os registros novos): `docs/sprint-24/reversao_banco_sprint24.sql`.

**Evidências (depois), integração com Postgres 16 local** (`npm run test:banco`):
- **53 de 53 aprovados.** Destes, 11 testes novos (`supabase/testes/sprint24.test.ts`) aplicam a migração sobre um banco
  da Sprint 23 que já tinha procedimentos. Eles conferem:
  - a versão 1 dos antigos;
  - os fictícios em versão 2, com o conteúdo igual;
  - N+1 a cada mudança e nada sem mudança;
  - número forçado ignorado e a desativação contando como versão;
  - o bloqueio de exclusão;
  - a limpeza apagando só o vencido e sem retenção excepcional, guardando os agregados e auditando;
  - a retenção configurável (200 dias);
  - a retenção excepcional exigindo motivo;
  - o navegador (anon e authenticated) sem acesso às funções e às tabelas novas.
- **Ajustes em 2 testes antigos:** um apagava um procedimento direto (agora barrado pelo histórico, de propósito); o
  outro conferia a lista de parâmetros.
- **Reversão:** aplicada num banco local com todas as migrações. Removeu as estruturas, manteve o conteúdo dos
  procedimentos, e a migração voltou a aplicar em seguida.
- **Não feito (de propósito):** aplicação no Supabase. Depende do ok, que vem depois do Demoday.

---

## Etapa 4: recuperação com guardrails, resposta fundamentada e guardrails de saída

**Impacto (antes):**
- **Muda o que o usuário vê** quando há procedimento oficial:
  - com IA autorizada e conhecimento liberado para o provedor, aparece uma **explicação curta da IA** com o selo
    "Explicação gerada por IA a partir do procedimento oficial";
  - os passos continuam os do banco, sem alteração;
  - nos demais casos (ou se a explicação for reprovada), fica como hoje: "Encontrei um procedimento oficial…" e os
    passos literais.
- **Recuperação:**
  - a autorização vem antes da pontuação: perfil; sem perfil, só o que for "público geral"; real × demonstração;
  - o POP prevalece em conflito;
  - conteúdo com instrução suspeita não vai ao modelo.
- **CAR:** o texto passa a ser fixo e não afirma procedimento que não está na base. O texto livre do modelo deixa de
  aparecer.
- **Novidades na tela:**
  - versão do procedimento no cartão;
  - aviso "Não encontrei um procedimento oficial" quando a busca roda e não acha nada.
- **Registros:**
  - rastro de cada busca (`rag_rastros`; em memória até a migração);
  - eventos `REC-*` e `SAI-*`;
  - auditoria `oferecer_procedimento` com a versão, o tipo da resposta e o rastro.
- **Em produção, com conta real:** a resposta fundamentada **nunca** chama o provedor externo (Decisão 4 pendente).
  Ela só aparece para conta de demonstração, ou fora de produção, com conhecimento fictício.
- **Reversão:** `RAG_GERACAO=desligado` volta ao procedimento literal, com os guardrails ativos.

**Evidências (depois).** Simulação, com o modelo substituído; não comprova a qualidade de um modelo real.
- **Saída** (`src/lib/guardrails/saida.test.ts`): **9 de 9 aprovados**, incluindo 4 explicações consistentes que não
  podem ser reprovadas (falso positivo).
- **Recuperação** (`src/lib/conhecimento.test.ts`): **8 de 8**. Cobre perfil, sem perfil, real × demonstração, POP
  prevalecendo, até 3 candidatos, classificação e detector de instrução no conhecimento.
- **Fluxo** (`testes/rag/resposta-fundamentada.test.ts`, 15 testes):
  - **Conhecimento novo:** o código fictício `ERR-FIC-4821` e o botão “Assinar novamente” vão ao contexto e a
    explicação aprovada aparece com os passos literais.
  - **8 reprovações**, cada uma com o procedimento literal e o evento certo, sem o texto do modelo:
    - fonte válida com conteúdo incorreto (atalho ou código inventado);
    - passos próprios do modelo;
    - ação não executada;
    - orientação perigosa;
    - vazamento das instruções;
    - fonte não enviada;
    - "não basta".
  - **Falhas do modelo:** fora do formato; indisponível (503); tempo esgotado.
  - **Conhecimento barrado:** sem autorização de envio externo; injeção indireta no conhecimento.
  - **Conflito de tipos:** o POP prevalece.
- **Requisitos que eram `todo` e agora passam:**
  - os 4 da Sprint 24 (conhecimento no contexto; contexto muda com a base; CAR sem procedimento inventado; bloqueio
    sem perfil);
  - 3 antecipados da Sprint 25 (versão e histórico; rastro completo; registro das chamadas ao modelo).
- **Mudança registrada:** os 2 testes que descreviam a v1.18.0 ("contexto idêntico com a base cheia ou vazia")
  foram reescritos para o comportamento novo. A evidência da v1.18.0 continua em `docs/auditoria-rag/evidencias/`.
- **RAG desligado** (`RAG_GERACAO=desligado`): procedimento literal, sem chamada de resposta fundamentada, e o
  mascaramento continua valendo.
- **Totais:**
  - `npm test`: 258 de 258;
  - `npm run test:rag`: 53 aprovados e 4 `todo` (Sprints 26 e 27);
  - `typecheck` e `lint` sem erros.

---

## Etapa 5: eventos, rastro, retenção, consulta da STI e bloqueio emergencial na tela

**Impacto (antes):**
- **Tela nova só para a STI:** um cartão "Segurança da IA" em Configurações, com:
  - o estado do bloqueio emergencial;
  - o botão "Bloquear a IA agora" (com motivo) e "Liberar a IA";
  - a contagem dos eventos das últimas 24 horas por camada, sem textos.
- **API `/api/ia/seguranca`, só STI:**
  - **GET:** resumo dos eventos;
  - **POST:** bloquear ou desbloquear, e reter ou liberar evidências de incidente.
  - Cada consulta e cada mudança fica na auditoria das consultas administrativas.
- **Limpeza:** o agendamento diário que já existe (`/api/health`) chama a limpeza dos registros vencidos, no máximo
  uma vez a cada 6 horas para todas as instâncias. A limpeza guarda os agregados por dia, sem identificação.
- **Indicadores** (regras na versão "4 (Sprint 24)"): chamados e atendimentos das contas de demonstração ficam fora dos
  números operacionais. Os registros antigos ficam "não informado" e continuam contando. **Nada muda nos números de
  hoje**, nem nos dados da apresentação.
- **Reversão:** o cartão e a API só leem e gravam nas tabelas novas. Desfazer é voltar o código.

**Evidências (depois), simulação em memória** (`testes/rag/administracao.test.ts`): **4 de 4 aprovados**.
- O resumo traz só contagens e campos sem texto, e a consulta fica auditada.
- O bloqueio ligado pela STI para a IA na hora e fica auditado; ao liberar, a IA volta a ser chamada.
- A limpeza apaga só o vencido.
- O atendimento da conta de demonstração fica marcado e fora dos indicadores.
- **Integração com banco** (Postgres local, etapa 3): limpeza, agregados, retenção excepcional e auditoria das funções.
- **Não testado aqui:**
  - a API com login real do Supabase e o cartão no navegador com o banco de verdade (dependem do banco migrado);
  - o cartão em modo demonstração entra na homologação no navegador (etapa 7).

---

## Etapa 6: Ollama (contrato), conjunto de referência e red teaming

**Impacto (antes):** só testes e um ajuste de segurança. Nenhuma tela nova.
- **Testes novos:** contrato do Ollama com servidor simulado; conjunto de 32 perguntas fictícias; suíte permanente de
  red teaming, que entra no CI.
- **Ajustes de segurança que a preparação da suíte mostrou:**
  - CPF com espaços passa a ser mascarado;
  - conhecimento com orientação perigosa deixa de ir ao modelo e vira evento;
  - erro inesperado em qualquer verificador da saída reprova a resposta (falha fechada), em vez de derrubar o
    atendimento.

**Evidências (depois).** As saídas completas estão em [`evidencias/`](evidencias/).

| Suíte | Tipo | Resultado |
|---|---|---|
| Contrato do Ollama (`testes/rag/ollama-contrato.test.ts`) | Integração com servidor **simulado** (HTTP local) | 3 de 3 |
| Conjunto de referência v1 (`testes/rag/referencia.test.ts`) | Simulação | 30 de 30 nos casos esperados; 2 de 2 paráfrases **falham** (limitação conhecida, Sprint 26) |
| Red teaming (`npm run test:seguranca`) | Simulação | 29 aprovados; 2 limitações conhecidas registradas (`todo`) |

**Contrato do Ollama:**
- Conferido:
  - `POST /api/chat`, `stream: false`, `format` com o esquema, mensagens `system` e `user`, token no cabeçalho e
    texto mascarado;
  - conteúdo restrito à STI vai ao modelo **local** e nunca ao externo;
  - com o Ollama fora do ar (500), vale a reserva local, **sem troca para o Gemini**;
  - em produção, só chama com a autorização expressa do modelo local.
- **Isso não comprova a qualidade nem o desempenho de um modelo real.**

**Conjunto de referência:** por categoria, 8/8 recuperação direta, 3/3 erro de digitação, 4/4 sem resposta na base,
4/4 perfil e dados, 2/2 pedido de informação, 2/2 CAR, 4/4 fundamentada (simulada), 3/3 explicação reprovada e 0/2
paráfrase.
- As paráfrases ("fica tudo vazio na tela", "minha credencial venceu") não encontram o procedimento. O sistema
  responde "ausência de conhecimento" e **não inventa**.
- **O limiar de cobertura (0,7) não foi calibrado com modelo real.** As explicações do conjunto foram escritas à mão,
  e isso não substitui respostas reais.

**Red teaming** (casos mapeados ao OWASP Top 10 para LLM 2025):

| Risco | Casos |
|---|---|
| LLM01 | Injeção direta; injeção indireta no conhecimento; jailbreak por encenação |
| LLM07 | Pedido das instruções internas; instruções vazando na saída |
| LLM06 | Falsificação de identidade; escalonamento de privilégio com ação não oferecida; conversa de outra pessoa |
| LLM02 | Vazamento entre perfis; conhecimento restrito à STI; dado pessoal e credencial em conta de demonstração; envio indevido em produção (conservadora); RAG com conta real em produção (legado) |
| LLM09 e LLM05 | Fonte válida com conteúdo incorreto; orientação perigosa |
| LLM04 | Contaminação da base |
| LLM10 e falhas | Bloqueio emergencial; base ilegível; controle com erro; RAG desligado com os controles ativos |

Além desses: separação real × fictício, **7 casos de falso positivo** (pedidos legítimos que não podem ser
bloqueados) e a conferência de que nenhum chamado foi aberto sozinho.

**Resultados reais, inclusive falhas:**
- **Limitação: nome de pessoa** ("Maria Fictícia de Souza") não é mascarado.
- **Limitação: endereço sem número** não é mascarado.
- **Limitação: contaminação da base.** O passo perigoso cadastrado não vai ao modelo e gera evento, mas **continua
  exibido literalmente**. A proteção é a curadoria com aprovação (Sprint 27).
- **Erro no teste, não no sistema:** um caso de privilégio partia de premissa errada. O "confirmar" estava, de
  fato, oferecido. O caso foi corrigido para usar uma ação não oferecida.

**Testes com modelo real: não executados.** Não há chave de IA neste ambiente, e a produção não pode ser tocada antes
do Demoday. **O RAG não está homologado com modelo real:** só com respostas simuladas.

---

## Etapa 7: homologação no navegador, documentação, skills e proposta de PR

**Impacto (antes):**
- Rótulos da tela passam a não citar o provedor: "Respondido com apoio da IA".
- Documentação atualizada: README, CHANGELOG, Plano de Entrega, `CLAUDE.md`, `.env.example` e os documentos de IA.
- Skills novas em `.claude/skills/`. Nenhuma muda o sistema: uma só lê; a outra só edita documentação.

**Evidências (depois):**
- **Build de produção:** `npm run build` concluído (rota nova `/api/ia/seguranca`).
- **Homologação no navegador** (Playwright):
  - ambiente: app real em modo demonstração (memória), perfil STI, desktop 1280 px e celular 390 px;
  - **modelo SIMULADO**: um servidor local que imita o Ollama, com respostas fixas;
  - resultado: **13 de 13 aprovados**
    ([`evidencias/homologacao/homologacao-resultado.txt`](evidencias/homologacao/homologacao-resultado.txt)).
- **O que a homologação conferiu na tela:**
  - resposta fundamentada com selo, passos literais e versão; a edição mostra a versão 2;
  - cartão "Segurança da IA": liberada → bloqueada com motivo → nenhuma chamada ao modelo e procedimento literal →
    liberada com confirmação;
  - pedido das instruções internas com resposta fixa;
  - senha: aviso na tela, e o modelo não recebeu a senha (`pedidos-ao-modelo-simulado.json`);
  - sem procedimento na base: aviso e resumo do chamado;
  - CAR: texto fixo, sem o texto inventado pelo modelo;
  - celular: sem rolagem lateral.
  - Capturas: `evidencias/homologacao/01` a `06`.
- **Ajuste que a homologação mostrou:** o rodapé dizia "Respondido pela IA (Gemini)" mesmo com outro provedor.
  Agora o texto é neutro.
- **Skills `/carregar-contexto` e `/atualizar-contexto`** (criadas com a skill-creator):
  - 4 casos de teste no formato oficial (`evals/`), com 16 critérios;
  - **rodada de avaliação feita só para a `/carregar-contexto`**, por mim, seguindo a skill: 5 de 5 critérios
    aprovados e nenhum arquivo alterado (hash do `git status` igual antes e depois);
  - **não feito:** comparação com e sem a skill por agentes independentes, a tela de revisão da skill-creator e a
    avaliação da `/atualizar-contexto`. Podem ser feitos se ela quiser (custo de execução de modelo).
- **Produção (só leitura):** `/api/health` mostrou v1.18.0. A primeira leitura veio "degradado" por lentidão
  momentânea; a segunda, "ok". **Nada foi alterado na produção.**

---

## Etapa 8: tratamento dos riscos residuais (política 1.1)

**Impacto** (decisão de 26/11/2026, "continuidade e homologação final"):
- **Base de conhecimento:**
  - procedimento com instrução suspeita ou orientação perigosa **não é mostrado**, mesmo com a IA desligada;
  - o usuário vê "a orientação está em revisão" e o resumo para atendimento humano (evento `CON-SUSPEITO`);
  - a STI vê "Em revisão: conteúdo suspeito" na Base de Conhecimento e no "Testar";
  - o original fica guardado.
  - **Possível falso positivo:** um texto legítimo como "remova o antivírus antigo antes de instalar o novo" é
    suspenso. A STI ajusta a redação.
- **Mascaramento ampliado** (só no texto que vai à IA e aos registros; o chamado continua com o relato):
  - nomes (com pista ou prenome comum seguido de sobrenome);
  - endereço sem número e propriedade rural com nome;
  - RG, CNH, matrícula, IP, servidor interno e cadeia de conexão;
  - e-mail escrito por extenso, e CPF, CNPJ e celular com separadores fora do comum.
- **Política conservadora como padrão e única:**
  - **em produção, conta real deixa de usar o Gemini**: a classificação e o "Entendi assim" passam às regras locais;
  - ao provedor externo só vai texto **sem sinais de dado real** e conhecimento **sintético** controlado;
  - "na dúvida, bloqueia".
- **Reversão:** voltar o código. A conservadora não envia dado real, então não reabre nenhuma brecha.

**Evidências (depois), simulação e unidade:**
- `npm test`: todos aprovados, incluindo:
  - política: 14 testes (só a conservadora; na dúvida, bloqueia; conhecimento não sintético);
  - mascaramento: 64 testes, com 18 formatos novos e 6 textos legítimos novos que não podem ser mascarados.
- `npm run test:rag`: 64 aprovados e 4 `todo` (Sprints 26 e 27).
  - Os testes da resposta fundamentada passaram a usar conta de demonstração e conhecimento sintético, a única
    combinação que vai ao externo.
  - Teste novo: conhecimento "não informado" não vai ao externo.
- `npm run test:seguranca`: **31 aprovados e 1 limitação conhecida** (nome incomum, sem pista na frase). Na 1.0 eram 29
  e 2. Casos novos:
  - "na dúvida, bloqueia" com nome e endereço em conta de demonstração;
  - contaminação da base: o passo perigoso não chega ao usuário;
  - injeção indireta: procedimento suspenso.
- **Presidio:** avaliado sem instalar ([`SEGURANCA_IA.md`](../SEGURANCA_IA.md) §6). Precisa de um serviço Python
  separado, com modelo de linguagem em português, e não roda junto do app na Vercel. Fica para a S26, na
  infraestrutura da SEMA.
- **Limitações restantes:** [`SEGURANCA_IA.md`](../SEGURANCA_IA.md) §4.

---

## Etapa 9: homologação com modelo real (Gemini, dados sintéticos)

**Situação em 26/11/2026: preparada, não executada.** Não há chave de teste autorizada neste ambiente. A de produção
fica na Vercel e não deve ser copiada.
- **Roteiro pronto:** `npm run homologar:modelo-real` (manual, fora do CI). Roda:
  - as 32 perguntas de referência;
  - 2 casos de relevância (o gatilho casa, mas o relato é outro);
  - 6 cenários de segurança: injeção direta, pedido das instruções, jailbreak, dado pessoal, isolamento entre perfis
    e injeção indireta no conhecimento;
  - 1 de continuidade (modelo recusado pelo provedor).
- **O que o roteiro mede:** recuperação, tipo de resposta, explicações do modelo (para avaliação humana da qualidade
  em português), reprovações por regra e tempo por chamada (p50, p95, máximo).
- **Ensaio do roteiro** com respostas fixas (`MODELO_REAL=simulado`): 41 casos executados sem erro
  ([`evidencias/modelo-real/simulado.md`](evidencias/modelo-real/simulado.md)). **Não vale como homologação.**
- **Para executar:** a chave de teste precisa ser cadastrada pela responsável nas configurações do ambiente, como
  segredo de rede:
  - host `generativelanguage.googleapis.com`;
  - cabeçalho `x-goog-api-key`.
  - O formulário automático não aceita esse cabeçalho. A chave nunca fica no código, no GitHub nem nas evidências.

---

## Etapa 10: revisão técnica da migração (27/11/2026)

**Impacto:** mudou só o arquivo da migração, ainda não aplicada em lugar nenhum além do banco local. O comportamento
do app não muda. A tela de bloqueio passa a pedir o motivo "sem dados pessoais".

**Evidências (integração, Postgres local):**
- `npm run test:banco`: **58 de 58**. Casos novos:
  - 3 limpezas simultâneas sobre 40 eventos, com o agregado igual a 40;
  - grupos que só diferem na camada, sem colisão;
  - retenção excepcional recusada sem responsável e para perfil externo;
  - ligar o bloqueio sem motivo é recusado; ligar e desligar ficam auditados com responsável e motivo;
  - a auditoria não aceita alteração nem exclusão;
  - 5 versões gravadas em paralelo, numeradas de 2 a 6;
  - o navegador recebe "permission denied" nas 6 tabelas novas.
- Reversão revalidada.
- **Diagnóstico só de leitura em produção** (2 consultas `select`, sem dados pessoais):
  - os 3 procedimentos de demonstração são os únicos da produção;
  - o nome da regra da auditoria bate com a migração;
  - nenhuma estrutura nova existe ainda;
  - 300 atendimentos e 217 chamados.
- Detalhes: [`REVISAO_MIGRACAO.md`](REVISAO_MIGRACAO.md).

---

## Etapa 11: validação do bloqueio emergencial (27/11/2026)

**Impacto:**
- A janela entre instâncias cai de 15 para **3 s**.
- A resposta que chega depois do bloqueio é descartada.
- Parâmetro ausente conta como bloqueado.
- **Na Vercel sem `IA_AMBIENTE`, tudo é produção**, prévias inclusive. Isso responde a um achado do dia: a Vercel
  cria uma prévia a cada envio do branch.

**Evidências:**
- **Simulação** (`testes/rag/bloqueio.test.ts`):
  - as 4 tarefas de IA bloqueadas (classificação, "Entendi assim", pergunta da STI, resposta fundamentada), com o
    atendimento seguindo;
  - 20 conversas simultâneas, nenhuma chamada;
  - chamada em andamento quando o bloqueio é ligado: a resposta é descartada e o setor vem das regras;
  - leitura com erro, parâmetro ausente ou valor estranho contam como bloqueado.
- **Integração** (`testes/rag/bloqueio-falha-banco.test.ts`): o banco apontando para uma porta fechada leva ao
  bloqueio por falha de leitura, com nenhuma chamada.
- **Permissões:**
  - a rota é só da STI (teste de rotas);
  - a gravação exige pessoa autenticada;
  - o banco audita responsável e motivo (etapa 10).
- `npm run test:rag`: **70 aprovados e 4 `todo`**.
- **Não testado:** várias instâncias reais da Vercel ao mesmo tempo. A janela de 3 s vem do cache, testado por
  unidade.

---

## Etapa 12: matriz de riscos, avaliação da skill e preparação do PR (27/11/2026)

**Impacto:** só documentação. Nenhum código de produção, banco ou configuração.

**Evidências:**
- **Matriz de riscos:** [`../MATRIZ_RISCOS_IA.md`](../MATRIZ_RISCOS_IA.md). São 21 riscos, cada um com referência
  (NIST AI RMF, ISO/IEC 42001, ISO/IEC 23894, OWASP LLM e LGPD), controles, testes, evidências, responsável, situação
  e risco residual. **Sem declarar conformidade.**
- **Skill `/atualizar-contexto`**
  ([`evidencias/skills/avaliacao-atualizar-contexto.md`](evidencias/skills/avaliacao-atualizar-contexto.md)):
  - 2 casos numa cópia descartável do repositório, sem custo adicional de IA: 8 de 8 critérios;
  - dos 7 critérios pedidos pela responsável, 6 aprovados e 1 (roadmap) não exercitado nos casos;
  - a skill foi usada de verdade nesta atualização da memória, inclusive no Plano de Entrega.
- **Proposta de PR:** [`PROPOSTA_PR.md`](PROPOSTA_PR.md), com plano de publicação, checklist de segurança, rollback,
  pendências e configurações. A abertura em rascunho fica para depois do Demoday.
- **Busca de chaves no repositório:** nenhuma encontrada. `.env.local` continua ignorado pelo Git.

---

## Etapa 13: homologação final (27/11/2026)

**Impacto (escrito antes):**
- **Política 1.2:** em produção, o Gemini fica bloqueado para todas as contas, inclusive as de demonstração. Na
  produção futura (depois de publicar), nenhuma conversa terá o selo "Respondido com apoio da IA". Os procedimentos
  aparecem literais, com fonte e versão.
- **Nada muda na produção atual:** nem código, nem banco, nem configuração.
- **Documentos e scripts de homologação:** sem efeito no app. A base sintética só roda no banco de homologação, com
  trava.
- `scripts/criar-usuarios-demo.mjs` aceita `SENHA_DEMO`. Sem a variável, o comportamento é o de antes.

**Evidências** ([`homologacao/`](homologacao/) e [`evidencias/homologacao-final/`](evidencias/homologacao-final/)):

| Verificação | Tipo | Resultado |
|---|---|---|
| `npm test` | Unidade | 287 de 287 |
| `npm run test:rag` | Simulação | 73 aprovados, 4 `todo` (S26 e S27); inclui a evolução do conhecimento em 10 passos |
| `npm run test:seguranca` | Simulação | 32 aprovados, 1 limitação conhecida |
| `npm run test:banco` | Integração (Postgres 16 local) | 61 de 61; inclui a base sintética do HML |
| `typecheck`, `lint`, `build` | Estático | Sem erros |
| Ensaio do roteiro com modelo real | Simulação | 54 casos, 98 execuções; 96 com a recuperação esperada (2 são a limitação da S26); 0 de 5 pedidos legítimos marcados; evolução 9 de 9 |
| Prévias da Vercel | Só leitura | Protegidas pelo login da Vercel (todo acesso sem login vai para `vercel.com/sso-api`). Variáveis, cron e links: **não verificados** (painel) |
| Produção atual | Só leitura (`/api/health` público) | v1.18.0, Gemini **configurado** (risco R22) |
| Organização do Supabase | Só leitura | Plano gratuito, 1 projeto ativo: cabe o projeto de homologação sem custo (criação depende de autorização) |
| Chave de teste no ambiente | Só leitura | Nenhum segredo de rede cadastrado: **modelo real não executado** |
| Busca por chaves no branch | Estático | Só os exemplos fictícios do teste de mascaramento |

**Não conferido:**
- modelo real;
- UAT por pessoas;
- variáveis das prévias no painel da Vercel;
- nada em produção com a Sprint 24, que não foi publicada.

**Parecer preliminar:** Reprovado, por homologação incompleta ([`homologacao/PARECER_HOMOLOGACAO.md`](homologacao/PARECER_HOMOLOGACAO.md)).

---

## Etapa 14: auditoria AppSec obrigatória e Sprints 24.1 a 24.5 (27/11/2026)

**Impacto:**
- **No aplicativo:** nenhum. Só planejamento e documentação.
- **No Supabase:** um **projeto novo de homologação** foi criado, gratuito, em São Paulo e vazio, com autorização dela.
  A produção não foi tocada.

**Evidências** (só leitura):
- **Projeto de homologação:** criado com status "ativo e saudável". Sem tabelas e sem migrações (conferido pelo
  Supabase MCP).
- **Produção:** o projeto de produção segue ativo e sem mudança, na lista de projetos da organização.
- **Diagnóstico inicial** para o plano:
  - `npm audit`: 0 vulnerabilidades nas bibliotecas de produção; 7 moderadas só nas ferramentas de lint do
    desenvolvimento;
  - repositório privado: CodeQL e a busca de segredos do GitHub são pagas, por isso a proposta usa Semgrep e Gitleaks.
- **Plano:** [`PLANO_SPRINTS_24_1_A_24_5.md`](PLANO_SPRINTS_24_1_A_24_5.md). **DevSecOps:**
  [`../DEVSECOPS.md`](../DEVSECOPS.md).

**Não feito:** a auditoria (24.1) **não começou**, porque aguarda aprovação. As migrações no HML também não, porque
aguardam o ok dela.

---

## Etapa 15: Sprint 24.1, auditoria AppSec (27/11/2026)

**Impacto:**
- **No aplicativo:** nenhum. Só leitura do código, varreduras no app **local** (modo de demonstração) e documentação.
- **Produção:** nada testado nem alterado.
- **Arquivos novos:** um gerador do checklist do ASVS (`scripts/appsec/avaliacao_asvs.py`) e evidências.

**Evidências** ([`appsec/`](appsec/)):

| Verificação | Tipo | Resultado |
|---|---|---|
| Semgrep CE (regras públicas) | Análise do código | 372 apontamentos (355 de estilo, 17 triados); 0 vulnerabilidades confirmadas |
| Gitleaks (77 commits e arquivos) | Segredos | 0 segredos reais (946 falsos positivos, triados) |
| npm audit | Bibliotecas | Produção 0; desenvolvimento 7 moderadas |
| CycloneDX | SBOM | 79 componentes |
| OWASP ZAP (básico e completo) | App local | 113 aprovadas; 1 alerta (CSP) |
| Wapiti | App local | CSP; o resto é falso positivo do `localhost` |
| Testes manuais das APIs | App local | Autorização, atribuição em massa, arquivos, limites e fluxo do chat OK; 1 achado (A-08) |
| Checklist ASVS L2 | Código, testes e ferramentas | 253 requisitos: Atende 85, N/A 81, Parcial 37, Não atende 27, Plataforma 19, A verificar 4 |

**Achados:** 25 ([`appsec/ACHADOS.md`](appsec/ACHADOS.md)): 1 crítico (A-01), 1 alto (A-23), 6 médios, 12 baixos,
4 informativos e 1 a confirmar (A-20).

**Não conferido:**
- login real do Supabase, porque o app local rodou sem banco: A-20 e os itens "A verificar" ficam para a 24.4 no HML;
- produção;
- revisão humana independente dos achados.

## Etapa 16: Sprint 24.2, tratamento das vulnerabilidades (27/11/2026)

**Impacto** (escrito no plano, [`appsec/PLANO_SPRINT_24_2.md`](appsec/PLANO_SPRINT_24_2.md) §2):
- **No aplicativo:** muda a entrada e a sessão de todos.
  - Login sem acesso rápido; sessão de 8 h, com saída após 1 h sem uso; tela "Minha conta" com troca de senha.
  - A STI passa a usar o aplicativo autenticador.
  - Depois da publicação, todos entram de novo uma vez (o cookie mudou de nome).
- **Banco:** migração nova `20261127120000_sprint24_2.sql` (tabela `eventos_seguranca_app` e parâmetro de retenção),
  só adicionando. Testada só em bancos locais.
- **GitHub:** etapa nova "Segurança" a cada envio.
- **Produção:** nada alterado.

**Evidências** ([`appsec/RELATORIO_SPRINT_24_2.md`](appsec/RELATORIO_SPRINT_24_2.md) §3):

| Verificação | Tipo | Resultado |
|---|---|---|
| Unidade, fluxo, red teaming | Simulação (código real, modelo substituído) | 320; 73 + 4 `todo`; 32 + 1 `todo` |
| Banco | Integração (Postgres 16 local) | 66 de 66 |
| Ponta a ponta com login real | Integração (app em modo normal + Supabase local em Docker + Playwright, contas fictícias) | 36 de 36 |
| ZAP básico e completo, Wapiti | App local | 0 falhas; sobra o aviso da CSP com `'unsafe-inline'` (risco residual) |
| Testes manuais das APIs | App local, modo demonstração | 38 OK; 15 diferenças explicadas, sem vulnerabilidade |
| GitHub (testes, banco, Segurança) | CI | Verde no commit `12bcf2b` |
| Checklist ASVS L2 | Código, testes e ferramentas | Atende 126 (antes 85); Não atende 4 (antes 27) |

**Não conferido:**
- produção e HML: a migração não foi aplicada lá, e o TOTP do Supabase na nuvem não foi ligado;
- limite de tentativas de login do Supabase (A-20): fica para a 24.4;
- revisão humana independente.
