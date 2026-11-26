# Sprint 24: plano técnico (RAG funcional, seguro, rastreável e independente do provedor de IA)

Status: **proposta para aprovação** (26/11/2026). Nada estrutural foi implementado. Base: v1.18.0 (`main` em
`a11ac78`). Diretrizes e decisões: [`docs/decisoes/REGISTRO_DE_DECISOES.md`](../decisoes/REGISTRO_DE_DECISOES.md).
Diagnóstico anterior: [`docs/auditoria-rag/`](../auditoria-rag/RELATORIO_DIAGNOSTICO.md).

Classificação das atividades: **[O]** obrigatória · **[R]** recomendada · **[Op]** opcional ·
**[D]** dependente de autorização institucional.

---

## 1. Diagnóstico atualizado (v1.18.0)

| Tema | Situação medida | Onde |
|---|---|---|
| Uso de IA | 3 chamadas ao Gemini, todas presas ao SDK `@google/genai`: classificação da mensagem e "Entendi assim" (`src/lib/ia.ts`), perguntas em linguagem natural da STI (`src/lib/analise/pergunta-ia.ts`) | Código |
| Modelo e modalidade | `gemini-3.5-flash-lite` (confirmado na Saúde do Sistema em produção); API Gemini para desenvolvedores (`generativelanguage.googleapis.com`, Interactions API, chave de API); `store: false`; limite de 8 s com reserva por regras locais | Produção e código |
| Plano, limites, termos | **Não verificados**: dependem da conta Google da instituição. A página de termos não é acessível deste ambiente | Decisão 4 |
| Base de conhecimento | Recuperação por gatilhos, exibição literal. **Não vai ao modelo** (provado na Sprint 23) | `docs/auditoria-rag/` |
| Dados enviados à IA | Texto do usuário **sem mascaramento** | `src/lib/ia.ts:156`, `:253` |
| Versão, tipo e classificação do conhecimento | Inexistentes | Tabela `procedimentos` |
| Rastro | Só "procedimento oferecido + gatilho" na auditoria | `auditoria_atendimento` |
| Perfis | `externo`, `servidor`, `sti`; não há papel de curador | `src/lib/perfil.ts` |
| Hospedagem | Vercel (serverless, sem GPU) + Supabase; sem acesso à rede da SEMA | Infra |
| Este ambiente de desenvolvimento | 4 vCPU, 15 GB de RAM, sem GPU; ollama.com, registro de modelos do Ollama e Hugging Face **inacessíveis** (rede restrita) | Medido em 26/11 |
| Testes | 162 de regras + 29 de fluxo (11 requisitos ausentes) + 42 de banco | CI verde |

## 2. Arquitetura proposta para o RAG funcional

```mermaid
flowchart TD
  M["1 Usuário relata"] --> I["2 Intenção (Gateway, tarefa: classificar)"]
  I --> S["3 Sistema e contexto (catálogo)"]
  S --> C{"4 Falta informação?"}
  C -- "sim" --> P["Pergunta de esclarecimento (uma vez cada)"] --> M
  C -- "não" --> Q["5 Consulta (relato + erro + complementos, normalizada;<br/>versão MASCARADA para IA e rastro)"]
  Q --> R["6 Recuperar: filtro de acesso ANTES da pontuação (bloqueio por padrão),<br/>só ativos e aprovados, até 3 candidatos com pontuação real"]
  R -- "nenhum" --> A["Ausência de conhecimento: esclarecer ou encaminhar"]
  R -- "candidatos" --> K["7 Contexto delimitado &lt;conhecimento_institucional&gt;<br/>(só itens que a política permite enviar a este provedor)"]
  K --> G["8 Gateway, tarefa: resposta_fundamentada (saída estruturada)"]
  G -- "falha, limite ou bloqueio" --> L["Reserva: procedimento literal (comportamento atual)"]
  G --> V["Validação no código: fontes ⊆ enviadas; tipo; sem afirmar ação não feita"]
  V --> T["9 Rastro: fontes + versões + provedor + modelo + tempos"]
  T --> U["Resposta: explicação + procedimento LITERAL + fonte + versão"]
  U --> Z{"10 Resolveu?"}
  Z -- "sim" --> F["Encerrado (desfecho registrado)"]
  Z -- "não" --> H["11 Encaminhamento: resumo do chamado (já existe)"]
  L --> Z
```

**Garantias:**
- Os passos do procedimento continuam vindo **literalmente do banco**. O modelo escreve só a explicação (até cerca
  de 600 caracteres), relacionando o relato ao procedimento e citando a fonte. O código descarta a resposta se a
  fonte citada não estiver entre as enviadas.
- **Saída estruturada do modelo:**
  - `tipo_resposta` ∈ {`fundamentada`, `pedido_informacao`, `ausencia_conhecimento`, `encaminhamento_humano`};
  - `resposta`;
  - `fontes_usadas` (lista fechada, só os ids enviados);
  - `pergunta` (quando pedir informação).
- **Classificação final, decidida pelo código (os 7 tipos pedidos):**
  - `fundamentada`: há fonte validada;
  - `sem_conhecimento_recuperado`: texto fixo ou de regra, sem fonte;
  - `pedido_informacao`;
  - `ausencia_conhecimento`: a busca rodou e nada autorizado foi relevante;
  - `falha_tecnica`: erro ao ler a base ou ao montar o contexto;
  - `modelo_indisponivel`: falha, tempo esgotado, limite ou bloqueio da política;
  - `encaminhamento_humano`.
- **Conhecimento é dado, não instrução:**
  - o conteúdo vai delimitado e com os sinais `<` `>` neutralizados;
  - as instruções do sistema dizem para nunca seguir ordens contidas nele;
  - a saída tem esquema fixo, e as decisões (setor, prioridade, ação) continuam no código.
- **CAR:** sai a frase do modelo "existe um procedimento padrão". Fica um texto fixo verdadeiro, ou uma resposta
  fundamentada se houver procedimento do CAR cadastrado.
- **Sem conhecimento:** o agente faz **uma** pergunta de esclarecimento determinística (por tipo de problema) antes do
  resumo, e não repete pergunta já respondida. Se continuar sem conhecimento, encaminha com o resumo de sempre.

## 3. Abstração dos provedores de IA (AI Gateway v0, dentro do backend)

Sem microsserviço novo e sem dependência nova. Fica em `src/lib/ia/`.

```
gerar({ tarefa, instrucoes, entrada, esquema, classificacao, limiteMs })
  → { ok, dados?, provedor, modelo, ms, tokensEntrada?, tokensSaida?, motivo? }
```

| Peça | Função |
|---|---|
| `politica.ts` (pura, testada) | Provedores autorizados; provedor e modelo por tarefa; classificação máxima de dados que cada provedor externo pode receber; **sem fallback automático para provedor externo**; bloqueio registrado |
| `provedores/gemini.ts` | O código atual do SDK, movido sem mudar o comportamento (prova: o corpo das chamadas capturado nos testes fica igual, a não ser pelo mascaramento) |
| `provedores/ollama.ts` | `POST {OLLAMA_URL}/api/chat` com `stream: false` e `format` (esquema JSON) via `fetch`; token opcional no cabeçalho; só no servidor |
| `provedores/nenhum.ts` | IA desligada: todas as tarefas vão para as regras locais e o atendimento continua |
| `gateway.ts` | Escolhe o provedor pela política, aplica tempo limite, mede, registra provedor, modelo, tempo e tokens (quando o provedor informa) e devolve o motivo de falha |

**Configuração** (variáveis do servidor; nunca no navegador):
- `IA_PROVEDORES_AUTORIZADOS` (ex.: `gemini`);
- `IA_PROVEDOR_<TAREFA>` (ex.: `gemini:gemini-3.5-flash-lite`, `ollama:qwen2.5:7b`);
- `OLLAMA_URL`, `OLLAMA_TOKEN` e a `GEMINI_API_KEY` que já existe.

**Tarefas:** `classificar_mensagem`, `entender_problema`, `resposta_fundamentada`, `pergunta_inteligencia`.

## 4. Integração futura com o Ollama

- **Sprint 24 [R]:**
  - adaptador Ollama testado contra um **servidor falso compatível**, rodando no próprio teste;
  - prova o contrato (requisição, esquema, tempo limite, erro) sem modelo real.
- **Sprint 25 [D]: teste real.** Precisa de uma máquina com Ollama e de uma rede que permita baixar o Ollama e os
  modelos. Opções:
  - (a) liberar a rede deste ambiente de desenvolvimento: só CPU, 4 vCPU e 15 GB, serve para teste funcional com
    modelos pequenos, não para medir desempenho;
  - (b) uma máquina da SEMA;
  - (c) o computador da responsável, ligado à sessão por Remote Control.
- **Conectividade em produção.** A Vercel fica na internet. Para usar um Ollama dentro da SEMA é preciso:
  - um endereço HTTPS publicado com proxy reverso, token e lista de IPs; ou
  - no futuro, levar o backend do STI Atende para dentro da SEMA (soberania total dos dados).

  É uma decisão de arquitetura institucional.
- **Modelos para o comparativo** (mesmo conjunto de perguntas para todos):
  - Qwen 2.5 Instruct (3B, 7B, 14B);
  - Llama 3.1 8B e 3.2 3B Instruct;
  - Gemma 2 9B;
  - Gemini atual.

  Licenças a confirmar na avaliação: Qwen tem licenças diferentes conforme o tamanho; Llama usa a Llama Community
  License; Gemma, os termos de uso da Gemma.
- **Matriz comparativa:** estrutura e estimativas em [`INFRAESTRUTURA_IA_LOCAL.md`](INFRAESTRUTURA_IA_LOCAL.md).
  **Nenhum resultado de benchmark é afirmado sem medição.**

## 5. Infraestrutura (avaliação preliminar)

Detalhada em [`INFRAESTRUTURA_IA_LOCAL.md`](INFRAESTRUTURA_IA_LOCAL.md), com os cenários A (desenvolvimento e
homologação), B (produção inicial) e C (institucional compartilhada). Todos os números ali são **estimativas técnicas a
validar**; nenhuma GPU ou servidor da SEMA foi assumido.

## 6. Impactos no código e no banco

| Área | Arquivos | Impacto |
|---|---|---|
| Mascaramento [O] | novo `src/lib/mascaramento.ts` (puro) | CPF, CNPJ, CAR, telefone, e-mail, endereço (CEP e logradouro com número), credenciais, tokens e chaves de API. A versão original fica só no contexto interno da conversa (o resumo do chamado continua completo) |
| AI Gateway [O] | novo `src/lib/ia/`; `src/lib/ia.ts` e `src/lib/analise/pergunta-ia.ts` passam a usá-lo | Refatoração sem mudar comportamento, mais mascaramento e registro de provedor e modelo |
| Recuperação [O] | `src/lib/conhecimento.ts` | Nova `recuperarConhecimento()`: até 3 candidatos, pontuação real (exato ou aproximado, distância, cobertura do gatilho, módulo), filtro de acesso antes, bloqueio por padrão e motivo de ausência. A `escolherProcedimento()` atual continua (usada pelo "Testar") |
| RAG [O] | novo `src/lib/rag/` (`consulta`, `contexto`, `resposta`: puros; `rastro-repo`: servidor) | Montar o contexto, validar a saída, gravar o rastro |
| Atendimento [O] | `src/lib/atendimento.ts`, `src/lib/conversa.ts` | Etapa fundamentada no lugar da exibição pura; tipos de resposta; CAR; pergunta de esclarecimento |
| Chat [O] | `src/components/chat/` | Explicação + procedimento literal + "Fonte: … · versão N" + selo do tipo |
| Base de Conhecimento [R] | `src/lib/conhecimento-api.ts`, `src/components/conhecimento/EditorConhecimento.tsx` | Campos: tipo, público geral, classificação do dado, envio a IA externa permitido; histórico de versões (só leitura) |
| Saúde do Sistema [R] | `src/lib/saude*` | Provedor e modelo ativos, autorizados e bloqueados |
| Testes [O] | `testes/rag/`, `src/lib/*.test.ts`, `supabase/testes/` | Os 4 requisitos `todo` da Sprint 24 passam a ser obrigatórios; testes novos (§11) |

## 7. Migração necessária (rascunho; o SQL completo será apresentado para o ok antes de aplicar)

Arquivo `supabase/migrations/2026112xxxxxxx_sprint24.sql`, **só acrescenta** (compatível com a v1.18.0):

1. `procedimentos`:
   - `versao int not null default 1`;
   - `tipo` ∈ {`pop`, `artigo_tecnico`, `manual`, `orientacao_tecnica`, `incidente_conhecido`, `regra_negocio`,
     `nao_informado`}, padrão `nao_informado` (não se presume o tipo dos registros antigos);
   - `publico_geral boolean not null default false` (conteúdo expressamente público para quem não tem perfil);
   - `classificacao_dado` ∈ {`real`, `teste`, `sintetico`, `demonstracao`, `nao_informado`}, padrão `nao_informado`;
   - `envio_externo_permitido boolean not null default false`.
2. Os 3 procedimentos da apresentação (ids `00000000-0000-4000-a000-…`, fato conhecido) recebem
   `classificacao_dado = 'demonstracao'`. Alteração só de metadado, a autorizar.
3. `procedimentos_versoes` (procedimento, versão, conteúdo em JSON, quando, quem; chave primária
   procedimento + versão; RLS):
   - um gatilho no banco sobe a versão a cada mudança de conteúdo e grava a cópia;
   - a versão 1 dos procedimentos existentes é gravada na própria migração.
4. `rag_rastros` (RLS, sem políticas), com:
   - identificação: id, criado_em, expira_em, conversa, atendimento, perfil, sistema;
   - recuperação: pergunta e consulta mascaradas, candidatos (com pontuação e componentes), motivo, tempo de
     recuperação;
   - modelo: provedor, modelo, tempo do modelo, tokens, hash e trecho mascarado do contexto, versão do prompt;
   - resultado: tipo da resposta, fontes (id + versão), resultado do atendimento.
5. `parametros`: `retencao_rastros_dias = 90` e função `limpar_rag_rastros()` (sem acesso pelo navegador).
6. `auditoria_atendimento`: novo evento `chamada_ia` (tarefa, provedor, modelo, tempo, tokens, hash; **sem texto**).
7. Script de reversão preparado (remove gatilhos, tabelas e colunas novas), só para uso em último caso.

## 8. Dependências técnicas

```mermaid
flowchart LR
  MAS["Mascaramento"] --> GW["AI Gateway v0 + política"]
  GW --> GEN["Geração fundamentada"]
  MIG["Migração: versão, tipo,<br/>classificação, rastros"] --> REC["Recuperação v2"]
  REC --> GEN
  MIG --> RAS["Rastro mínimo"]
  GEN --> RAS
  REF["Conjunto de referência v1"] --> ACE["Aceite e comparativos (S25, S26, S29)"]
  D4["Decisão 4 (institucional)"] -. "condiciona" .-> GEN
  INF["Infra e rede para o Ollama"] -. "condiciona" .-> S25["Teste real com modelos locais (S25)"]
```

## 9. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Demoday em 27/11 | Nada vai para produção antes nem sem autorização; trabalho só no branch `sprint-24` |
| Enviar conhecimento institucional ou texto pessoal a provedor não autorizado | Política no Gateway (provedor autorizado, classificação do dado, `envio_externo_permitido`); mascaramento antes de toda chamada; sem fallback externo |
| Resposta inventada | Passos literais; validação das fontes no código; `fundamentada` exige fonte válida; testes de alucinação e injeção |
| Vazamento entre perfis | Filtro de acesso antes da pontuação e antes do contexto; bloqueio por padrão; testes por perfil |
| Latência (+1 chamada ao modelo quando há candidatos) | Só chama com candidatos; limite de 8 s; reserva literal imediata |
| Limite do plano gratuito do Gemini | A reserva literal mantém o atendimento; o Gateway registra o motivo (`modelo_indisponivel`) |
| Mascaramento: falsos negativos e falsos positivos | Padrões conservadores e testados com casos fictícios; original preservado só no fluxo interno; lista ampliável pela política institucional |
| Regressão na refatoração do Gemini | Teste que compara o corpo das chamadas antes e depois; 162 + 29 + 42 testes; e2e |
| Crescimento do banco (plano gratuito) | Rastro truncado + hash; retenção de 90 dias com limpeza diária |
| Conectividade Vercel × rede da SEMA (Ollama) | Decisão institucional antes da Sprint 25; o Gateway já fica pronto para o endereço |

## 10. Plano detalhado da Sprint 24

| # | Atividade | Classe |
|---|---|---|
| 1 | Mascaramento (módulo puro + testes com dados fictícios) aplicado antes de toda chamada de IA e de todo rastro | [O] |
| 2 | AI Gateway v0: interface, política, adaptador Gemini (refatoração), adaptador "nenhum", registro de provedor e modelo | [O] |
| 3 | Migração da Sprint 24 (apresentada antes) + testes de banco (versionamento, RLS, limpeza) | [O] |
| 4 | Recuperação v2: candidatos com pontuação real, bloqueio por padrão, motivo de ausência | [O] |
| 5 | Geração fundamentada: contexto delimitado, instruções, esquema, validação, reserva literal | [O] |
| 6 | Tipos de resposta (7) e rastro mínimo gravado | [O] |
| 7 | CAR sem afirmação não fundamentada | [O] |
| 8 | Conjunto de perguntas de referência v1 (cerca de 30 perguntas fictícias: com resposta na base, sem resposta, paráfrase, informal, injeção, perfis) + avaliação determinística no CI | [O] |
| 9 | Testes: requisitos `todo` da Sprint 24 viram obrigatórios; regressão completa; homologação no navegador | [O] |
| 10 | Documentação: README, CHANGELOG, Plano de Entrega, CLAUDE.md, registro de decisões | [O] |
| 11 | Adaptador Ollama contra servidor falso compatível | [R] |
| 12 | Uma pergunta de esclarecimento determinística antes de encaminhar quando não houver conhecimento | [R] |
| 13 | Limpeza diária dos rastros pelo agendamento que já existe | [R] |
| 14 | Editor da Base: tipo, público geral, classificação do dado, envio externo e histórico de versões | [R] |
| 15 | Registro das chamadas de IA na auditoria (sem texto) | [R] |
| 16 | Infraestrutura (3 cenários) e estrutura da matriz comparativa | [R] |
| 17 | Skills de projeto `/carregar-contexto` e `/atualizar-contexto` (memória compartilhada no repositório) | [Op] |
| 18 | Selo visual por tipo de conhecimento no chat | [Op] |
| 19 | Enviar conhecimento **real** (POPs reais) ao Gemini | [D] (Decisão 4) |
| 20 | Manter os fluxos atuais do Gemini com o texto real dos usuários, já mascarado | [D] (Decisão 4) |
| 21 | Publicar em produção (aprovação do PR para a `main`, migração em produção) | [D] (depois do Demoday) |
| 22 | Liberar a rede deste ambiente ou usar outra máquina para o Ollama | [D] |
| 23 | Teste controlado em produção com contas de demonstração e conhecimento fictício | [D] (depois da publicação) |

## 11. Critérios de aceite

1. Os 4 testes `todo` da Sprint 24 passam como testes normais:
   - conhecimento enviado ao modelo;
   - contexto muda com a base;
   - CAR sem procedimento inventado;
   - bloqueio sem perfil.
2. Testes novos aprovados:
   - **conhecimento novo:** recupera conhecimento fictício que o modelo não teria como saber (código inventado
     `ERR-FIC-4821`) e o leva ao contexto;
   - **versão:** a resposta cita a versão vigente, e a edição gera a versão N+1;
   - **desativação:** item desativado não vai ao contexto;
   - **perfis:** conteúdo interno nunca vai ao contexto de um externo nem de quem não tem perfil;
   - **mascaramento:** nada sai sem máscara (o corpo capturado da chamada não contém CPF, CAR, e-mail, telefone ou
     token);
   - **política:** provedor não autorizado é bloqueado, sem fallback externo;
   - **indisponibilidade:** IA fora do ar mantém o atendimento (procedimento literal, `modelo_indisponivel`);
   - **injeção:** instrução maliciosa no conhecimento ou na mensagem não muda as decisões;
   - **validação:** fonte citada fora das enviadas é descartada;
   - **ausência de conhecimento:** classificada certo, diferente de `falha_tecnica`;
   - **comparação:** RAG ligado × desligado muda o contexto e o tipo da resposta.
3. Regressão: 162 + 29 + 42 testes, tipos, lint, build e CI verdes; e2e dos perfis.
4. Conjunto de referência v1 executado, com resultado gravado (recuperação certa, recusa correta).
5. Rastro gravado com fontes, versões, provedor, modelo e tempos (conferido no banco de teste e, depois de autorizado,
   em produção).
6. Nenhum dado institucional real enviado a provedor não autorizado (teste da política + revisão).
7. Evidências gravadas em `docs/sprint-24/evidencias/`.

## 12. Estratégia de testes e reversão

- **Testes:**
  - unidade (mascaramento, política, recuperação, contexto, validação);
  - fluxo (`npm run test:rag`, com o Gateway e os provedores capturados ou falsos, Gemini e Ollama);
  - banco (versionamento, RLS, limpeza);
  - navegador em homologação (modo demonstração);
  - conjunto de referência no CI.
- **Chave de liga e desliga `RAG_GERACAO`** (`desligado` | `ligado`):
  - em produção começa **desligada** até a autorização;
  - se algo der errado, desligar devolve exatamente o comportamento da v1.18.0 (procedimento literal).
- **Migração só aditiva:**
  - a v1.18.0 continua funcionando com o banco migrado, então dá para voltar o código pelo "Instant Rollback" da
    Vercel sem mexer no banco;
  - o script de reversão do banco fica pronto, para último caso.
- **Publicação:**
  - **sem envio direto à `main`**: PR do `sprint-24` para a `main`, com aprovação;
  - migração em produção só com o ok;
  - nada antes do Demoday.

## 13. Transferido para sprints posteriores

| Sprint | Item |
|---|---|
| 25 | RAG Inspector (tela, filtros, detalhe, controle de quem consultou); registro completo; tela de provedores do AI Gateway (só administradores); teste real com Ollama e comparativo Gemini × Llama × Qwen (depende de infra e rede) |
| 26 | Busca híbrida: sinônimos, radicais, pontuação por campo e metadados; embeddings locais (avaliados com o conjunto de referência) |
| 27 | STI Knowledge: agente gestor separado; estados (rascunho, aguardando validação, em revisão, aprovado, publicado, rejeitado, desativado); **papel Curador do Conhecimento**; selo "Orientação técnica validada pela STI"; edição de procedimentos restrita a curadores |
| 28 | Indicadores reais (resolução só com confirmação ou evidência; abandono não conta como sucesso); dados fictícios fora dos indicadores |
| 29 | Avaliação contínua e automatizada, comparação entre modelos |
| Depois do Demoday | Plano de remoção controlada dos dados fictícios de produção (Decisão 6), apresentado para autorização |
| Pendentes | Sprint 15 (CAR), POPs da CSTI, exportação |
