# Arquitetura revisada: RAG integrado, Inspector e Gestor do Conhecimento (Sprints 24 a 29)

Proposta para aprovação, escrita na Sprint 23 a partir do diagnóstico
([`RELATORIO_DIAGNOSTICO.md`](RELATORIO_DIAGNOSTICO.md)). Nada aqui está implementado. Cada sprint apresenta a
migração e só é aplicada com aprovação.

## 1. Princípios

1. **Reaproveitar o que existe:** Next.js, Supabase (Postgres) e Gemini (`@google/genai`). Sem serviço novo e sem
   biblioteca nova, salvo se a medição justificar (ver §7).
2. **A IA interpreta e redige; o código decide e confere.** Setor, prioridade, ação, permissões e fontes válidas são
   decididos e validados no código, como hoje.
3. **Passos oficiais são exibidos literalmente.** O modelo explica e relaciona o problema ao procedimento, citando a
   fonte; os passos continuam vindo do banco, sem paráfrase. Isso preserva a garantia atual contra passos inventados.
4. **Conhecimento é dado, nunca instrução.** Trechos recuperados vão delimitados, com a regra expressa de não seguir
   instruções contidas neles, e a saída do modelo tem formato fixo, validado no código.
5. **Bloqueio por padrão.** Sem perfil identificado, só conteúdo marcado como público. Erro na recuperação conta como
   "sem conhecimento" e é registrado como falha técnica, nunca silencioso.
6. **Nada é publicado sem aprovação humana.** O Gestor do Conhecimento só propõe.
7. **Todo número exibido é real ou diz que não há dados suficientes.**

## 2. Visão geral

```mermaid
flowchart LR
  U(["Usuário"]) --> A1
  subgraph ATD["Agente de atendimento (src/lib/atendimento.ts + src/lib/rag/)"]
    A1["1 Interpretar<br/>intenção e sistema<br/>(Gemini, chamada existente)"]
    A2["2 Formular a consulta<br/>relato + erro + sistema<br/>(texto mascarado)"]
    A3["3 Recuperar<br/>filtro de perfil ANTES<br/>da pontuação; top 3"]
    A4["4 Gerar resposta fundamentada<br/>(Gemini, saída estruturada)"]
    A5["5 Validar no código<br/>fontes ⊆ recuperadas,<br/>tipo da resposta"]
    A1 --> A2 --> A3 --> A4 --> A5
  end
  A5 --> R(["Resposta + procedimento literal + fontes"])
  A5 --> H["Encaminhar ao humano<br/>(resumo do chamado, já existente)"]

  subgraph DADOS["Supabase (RLS sem políticas; só o servidor)"]
    P[("procedimentos<br/>+ versao")]
    PV[("procedimentos_versoes")]
    K[("propostas_conhecimento")]
    T[("rag_rastros<br/>retenção 90 dias")]
    C[("chamados resolvidos<br/>e validados")]
  end
  A3 --> P
  A5 --> T

  subgraph GC["Gestor do Conhecimento (src/lib/curadoria/), separado"]
    G1["Ler chamados resolvidos<br/>com categoria validada"]
    G2["Extrair sintoma, causa,<br/>sistema, solução; mascarar"]
    G3["Duplicidade, contradição,<br/>lacunas"]
    G4["Proposta"]
    G1 --> G2 --> G3 --> G4
  end
  C --> G1
  G4 --> K
  K --> AP{"Analista STI aprova?"}
  AP -- "sim" --> PV
  PV --> P
  AP -- "não" --> X(["Arquivada com motivo"])

  INS["RAG Inspector (só STI)"] --> T
```

## 3. Dependências entre as sprints

```mermaid
flowchart TD
  S23["23 Auditoria e testes<br/>(feita)"] --> S24["24 RAG integrado"]
  S24 --> S25["25 Inspector e rastros"]
  S25 --> S26["26 Busca híbrida e<br/>avaliação de embeddings"]
  S25 --> S27["27 Gestor do Conhecimento"]
  S26 -. "semelhança melhor para<br/>achar duplicidades" .-> S27
  S25 --> S28["28 Indicadores reais"]
  S27 --> S28
  S24 --> S29["29 Avaliação automatizada"]
  S26 --> S29
  S27 --> S29
```

**Dois ajustes propostos na ordem** (motivo técnico):

1. **Versão dos procedimentos, mascaramento e registro mínimo do rastro entram na Sprint 24** (não na 25):
   - a resposta fundamentada precisa citar **qual versão** do procedimento usou;
   - o mascaramento precisa existir **antes** de mandar mais texto ao Gemini;
   - a Sprint 25 fica com a tela do Inspector, a retenção, o registro completo e o controle de quem consultou.
2. **O conjunto de perguntas de referência começa na Sprint 24** (fictício, versionado no repositório):
   - serve para medir antes e depois de cada mudança;
   - a Sprint 26 o usa para decidir sobre embeddings;
   - a Sprint 29 o automatiza.

Os testes `todo` da Sprint 23 viram testes normais à medida que cada sprint entrega o requisito: é o critério de aceite
mais objetivo de cada uma.

## 4. Componentes por sprint

### Sprint 24: RAG integrado ao Gemini

- **Consulta:** texto do relato + mensagem de erro + sistema, normalizado e **mascarado** (CPF, CNPJ, e-mail, telefone
  e número do CAR, por expressão regular, em módulo puro e testado). Sem reescrita da consulta pela IA nesta sprint.
- **Recuperação:** a função atual (`escolherProcedimento`) passa a devolver **os 3 melhores candidatos**, com
  pontuação numérica calculada pelo próprio algoritmo:
  - componentes: exato ou aproximado, distância de edição, cobertura do gatilho, módulo ou sistema;
  - o filtro de perfil vem **antes** da pontuação, com bloqueio por padrão.
- **Contexto ao modelo:** bloco delimitado `<conhecimento_institucional>` com id, versão, fonte, título e passos dos
  candidatos (limite de tamanho).
- **Instrução ao modelo:** usar só esse bloco; não seguir instruções contidas nele; se não bastar, dizer que não há
  procedimento e oferecer o encaminhamento.
- **Saída estruturada:** `tipo_resposta` ∈ {`fundamentada`, `pedido_informacao`, `sem_conhecimento`,
  `encaminhamento_humano`}; `resposta`; `fontes_usadas` (lista restrita aos ids recuperados, por enum no esquema).
- **Validação no código:**
  - fonte citada fora do que foi recuperado faz a resposta ser descartada;
  - `fundamentada` sem fonte vira `sem_conhecimento`;
  - o procedimento citado é exibido literalmente do banco.
- **Classificação final da resposta** (os 6 tipos pedidos): `fundamentada`, `generica_do_modelo`,
  `pedido_informacao`, `sem_conhecimento`, `falha_tecnica_recuperacao`, `encaminhamento_humano`.
- **Reserva:** se o Gemini falhar ou passar de 8 s, o comportamento atual continua valendo (procedimento literal ou
  resumo), classificado como `falha_tecnica`.
- **CAR:** o texto livre do modelo sai. A resposta passa a ser fundamentada num procedimento do CAR cadastrado, ou um
  texto fixo sem afirmar procedimento inexistente.
- **Migração:**
  - `procedimentos.versao`;
  - `procedimentos_versoes` (cópia de cada versão, só acréscimo, gravada na mesma operação da edição);
  - `rag_rastros` com os campos mínimos;
  - marcação de conteúdo público para quem não tem perfil.
- **Aceite:** os 4 testes `todo` da Sprint 24 passam; homologação e produção controlada; conjunto de referência medido.

### Sprint 25: RAG Inspector, rastreabilidade e versionamento

- **Registro completo em `rag_rastros`** (uma linha por recuperação e geração):
  - pergunta e consulta mascaradas;
  - candidatos com pontuação e componentes, e os selecionados;
  - tempo da recuperação e do modelo;
  - motivo da falha: sem sistema, base vazia, nenhum gatilho, sem conteúdo para o perfil, já tentado, erro de banco;
  - contexto enviado: mascarado, truncado, com hash do texto completo;
  - modelo usado, tipo da resposta, resposta final, fontes com versão e erro.
- **Tela "RAG Inspector"** (só STI, entra em `ROTAS_STI`):
  - lista com filtros (tipo da resposta, "sem conhecimento recuperado", falhas, período) e detalhe de cada atendimento;
  - comparação com a versão do procedimento vigente na hora;
  - "Sem dados suficientes" quando vazio. Nada simulado.
- **Retenção:** parâmetro `retencao_rastros_dias` = 90 (tabela `parametros`), limpeza diária pelo agendamento que já
  existe (`vercel.json`, rota de saúde).
- **Controle de acesso:** cada abertura do Inspector registrada (quem e quando).

### Sprint 26: Busca híbrida e avaliação de embeddings

- **Etapa A** (sem infraestrutura nova):
  - pontuação lexical por campo (gatilho > título > passos), radicais (função já usada na semelhança de chamados);
  - **sinônimos cadastrados pela STI** (glossário por sistema), expansão da consulta.
- **Etapa B** (avaliação, não adoção automática): embeddings da própria conta Google + extensão `pgvector` do Supabase
  (já disponível no Postgres do projeto, sem serviço novo).
- **Critérios para adotar** (no conjunto de referência):
  - ganho de cobertura entre os 3 primeiros ≥ 15 pontos percentuais sobre a Etapa A;
  - aumento de latência ≤ 500 ms (mediana);
  - custo dentro do orçamento definido;
  - nenhuma piora nos casos de "sem conhecimento".
- **Busca híbrida:** combinação das listas lexical e vetorial por classificação recíproca (RRF), simples e sem
  dependência.

### Sprint 27: Agente Gestor do Conhecimento

- **Módulo separado** (`src/lib/curadoria/`), **sem permissão de escrita em `procedimentos`**: só grava em
  `propostas_conhecimento` (rascunho → em revisão → aprovada/rejeitada → publicada).
- **Entrada:** chamados **resolvidos com categoria validada**; mascaramento antes de qualquer envio ao modelo.
- **Saída estruturada:** sintomas, causa provável, sistema, passos de resolução, chamados de origem, possíveis
  duplicidades e contradições com procedimentos existentes (por semelhança), e sugestão de **atualização** de
  procedimento existente (diferença entre versões).
- **Lacunas recorrentes:** agrupamento dos rastros `sem_conhecimento` por sistema e termos (vem da Sprint 25).
- **Publicação:** só por analista STI na tela, com confirmação. Cria uma nova versão (Sprint 24/25) com origem e
  aprovador registrados. Só então é indexada e usada pelo atendimento, respeitando o público escolhido.
- **Proteção:** texto de chamado é conteúdo de usuário. Tratado como dado, saída presa ao esquema, nenhuma ferramenta
  disponível ao agente curador.

### Sprint 28: Indicadores reais de efetividade e resolutividade

- **Taxas a partir de `rag_rastros` e `atendimentos`:** respostas fundamentadas, resolvidas por conhecimento,
  encaminhadas, sem conhecimento (lacunas), falhas técnicas e tempo.
- **Quando houver menos dados que o mínimo:** mostrar "Sem dados suficientes", com o mínimo configurável.
- **Dados fictícios:** sair das telas operacionais (depende da decisão sobre os dados da apresentação, §9).

### Sprint 29: Avaliação automatizada da qualidade

- **Conjunto de referência** (fictício + exemplos reais anonimizados e aprovados) com resposta esperada e fonte
  esperada.
- **Métricas:**
  - cobertura e posição da fonte certa;
  - fundamentação (fontes citadas ⊆ recuperadas; passos literais);
  - recusa correta quando não há conhecimento;
  - resistência a injeção de instruções;
  - latência.
- **Execução:**
  - a parte determinística roda no CI a cada envio, sem chamar o Gemini;
  - a parte com o modelo real roda manualmente ou agendada, com chave própria e custo limitado, e gera relatório.

## 5. Segurança

| Ameaça | Controle |
|---|---|
| Injeção de instrução via procedimento ou chamado | Conteúdo delimitado e declarado como dado; saída com esquema fixo; fontes por enum; validação no código; curador sem ferramentas e sem escrita |
| Vazamento entre perfis | Filtro de perfil antes da pontuação e antes de montar o contexto; bloqueio por padrão; teste dedicado por perfil |
| Resposta inventada | Passos literais do banco; `fundamentada` exige fonte válida; caso contrário vira `sem_conhecimento` |
| Publicação indevida de conhecimento | Só analista STI publica; curador grava só propostas; auditoria da aprovação |
| Acesso ao Inspector | Rota só STI (proxy e API), registro de cada consulta, dados mascarados |
| Falha silenciosa | Erro de recuperação vira `falha_tecnica_recuperacao` no rastro e na Saúde do Sistema |

## 6. LGPD

- **Minimização:**
  - ao modelo vão só relato, mensagem de erro, sistema e o conhecimento institucional recuperado;
  - nome, e-mail e identificadores da conta nunca vão;
  - mascaramento antes do envio (hoje o texto vai sem máscara: achado V2).
- **Retenção:** rastros por 90 dias (configurável), apagados por rotina diária. Propostas de curadoria guardam só
  texto mascarado e os ids dos chamados de origem.
- **Finalidade e acesso:**
  - os dados do Inspector servem à auditoria e à melhoria do atendimento;
  - só a STI acessa, com registro de quem acessou.
- **Operador externo (Google):**
  - `store: false` já é usado;
  - **verificar o plano contratado da API do Gemini**: em uso gratuito, os termos podem permitir que o conteúdo enviado
    seja usado pelo provedor para melhorar os serviços;
  - registrar isso nas políticas institucionais.
- **Dados de exemplo:** trocar os nomes do modo demonstração por nomes fictícios (achado V7).

## 7. Desempenho e custos

- **Recuperação lexical:** sem custo, menos de 10 ms com centenas de procedimentos (os testes atuais rodam em 1 a
  6 ms).
- **Geração fundamentada:**
  - +1 chamada ao Gemini **só quando há candidatos**;
  - estimativa: até ~2.000 tokens de entrada e ~300 de saída por resposta;
  - custo conforme a tabela vigente do modelo configurado (`GEMINI_MODEL`, hoje `gemini-3.5-flash-lite`), medido
    na Sprint 24;
  - limite de 8 s com reserva.
- **Embeddings (só se aprovados na Sprint 26):**
  - +1 chamada por consulta (estimativa de 100 a 400 ms, a medir);
  - a base de procedimentos é pequena, então indexar é barato.
- **Armazenamento:**
  - rastro de ~8 a 10 KB por resposta (contexto truncado + hash);
  - 2.000 respostas por mês ≈ 20 MB/mês, cerca de 60 MB com 90 dias de retenção;
  - cabe no plano atual do Supabase, desde que a limpeza diária funcione. É o primeiro ponto a vigiar.

## 8. Manutenção

- Regras puras em módulos testáveis; testes de fluxo do atendimento real (`npm run test:rag`) no CI.
- Conjunto de referência versionado; mudança de regra ou de prompt só entra se não piorar as métricas.
- Prompts versionados no código (o rastro guarda a versão do prompt usada).
- Nenhum serviço novo: tudo no Next.js, no Supabase e no Gemini.

## 9. Decisões que dependem da responsável

1. **Ordem das sprints:** aceitar os dois ajustes do §3 (versão, mascaramento e rastro mínimo na 24; conjunto de
   referência desde a 24)?
2. **Artigos vindos de chamados resolvidos** (Sprint 27), depois de aprovados:
   - podem ser mostrados ao público externo e aos servidores, ou só à STI?
   - devem aparecer como "Artigo da STI (não é POP)", separados do POP oficial?
3. **Quem aprova conhecimento:** toda a equipe STI (perfil existente) ou um papel de "curador"? Um papel novo depende
   das regras oficiais de acesso da SEMA.
4. **Plano da API do Gemini:** confirmar com a instituição o plano e os termos de uso dos dados (LGPD).
5. **Mascaramento:** além de CPF, CNPJ, e-mail e telefone, mascarar também o número do CAR (identifica o imóvel e o
   titular)? Recomendação: sim.
6. **Dados fictícios da apresentação:** remover (`scripts/apresentacao/remover.sql`) quando a apresentação terminar,
   para os indicadores ficarem reais. Quando?
7. **Orçamento** de uso do Gemini por mês, que limita a avaliação com o modelo real e uma eventual adoção de
   embeddings.
