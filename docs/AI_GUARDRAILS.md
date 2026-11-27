# AI Guardrails do STI Atende

Camada transversal de segurança, controle e governança da IA. Vale para **qualquer modelo** (Gemini, Llama, Qwen ou
outro), porque fica no backend, em código determinístico, e não depende só de instruções no prompt.

Status: **política v1 implementada no branch `sprint-24`** (26/11/2026). Ainda não está publicada; aguarda a aprovação
técnica da responsável e, para uso institucional em produção, a autoridade competente da STI, com consulta ao
Encarregado de Dados (§3). Riscos, ameaças e testes estão em [`SEGURANCA_IA.md`](SEGURANCA_IA.md). O que o agente pode
fazer sozinho está em [`MATRIZ_AUTONOMIA_IA.md`](MATRIZ_AUTONOMIA_IA.md).

> **Nenhum guardrail é infalível.** Detecções por padrão de texto deixam passar variações e às vezes acusam texto
> legítimo. Por isso a proteção principal é de **arquitetura**:
> - o modelo não executa nada e não tem ferramentas;
> - o código decide setor, prioridade e ações;
> - os passos oficiais são exibidos literalmente do banco;
> - o que o modelo devolve passa por esquema e validação.
>
> As detecções servem para registrar, alertar e reforçar. Os riscos que sobram estão em `SEGURANCA_IA.md` §4.

## 1. Onde os guardrails atuam

```mermaid
flowchart LR
  U(["Mensagem"]) --> E["Entrada<br/>autenticação, tamanho, frequência,<br/>mascaramento, injeção, credenciais"]
  E --> ES["Escopo e diálogo<br/>competência de TI, perguntas<br/>já respondidas, esclarecimento"]
  ES --> R["Recuperação<br/>só aprovado, vigente e autorizado;<br/>filtro ANTES do modelo; POP prevalece"]
  R --> O["Operacional (AI Gateway)<br/>provedor autorizado, envio externo,<br/>tempo limite, sem fallback externo"]
  O --> M(["Modelo"])
  M --> S["Saída<br/>esquema, fontes, ações não executadas,<br/>orientação perigosa, dados pessoais"]
  S --> A["Ação<br/>só ações oferecidas, confirmação,<br/>aprovação humana"]
  A --> RESP(["Resposta"])
  E & ES & R & O & S & A --> EV[("Eventos de segurança<br/>+ versão da política")]
  K["Conhecimento<br/>curadoria, versão, autoria"] --> R
```

Cada camada devolve uma das ações: `permitir`, `mascarar`, `alertar`, `redirecionar` (resposta segura no lugar),
`bloquear`, `exigir_confirmacao` ou `exigir_aprovacao_humana`. Toda ação diferente de `permitir` gera um **evento de
segurança** com a regra, a versão da política, a camada e a ação. O evento **não guarda o texto**; guarda tipos,
contagens e códigos.

## 2. Situação por camada

Legenda: ✅ já existia (v1.18.0) · ✅ S24 implementado na Sprint 24 (branch, com testes) · S25+ sprints seguintes.

### 2.1 Entrada (Input Guardrails)

| Controle | Situação |
|---|---|
| Autenticação e perfil confiáveis (Supabase `getUser`; perfil em `app_metadata`, que só o servidor altera) | ✅ |
| Validação das entradas das APIs (zod; chat até 1.000 caracteres) | ✅ |
| Limite de frequência por IP em todas as rotas (chat: 15 por minuto) | ✅ |
| Mascaramento de dados pessoais e sensíveis antes da IA e dos registros: CPF, CNPJ, número do CAR, telefone, e-mail, CEP e endereço com número, credenciais, tokens e chaves de API | ✅ S24 |
| Detecção de credenciais na mensagem ("senha: …", tokens conhecidos): mascara, avisa o usuário para não compartilhar e registra | ✅ S24 |
| Detecção de tentativa de injeção ou jailbreak (padrões em português e inglês): **alerta e segue**, tratando a mensagem como dado | ✅ S24 |
| Pedido de mudar perfil ou privilégio pelo chat (`ENT-PRIV`): alerta; o perfil só muda no servidor | ✅ S24 |
| Pedido para revelar instruções internas: resposta fixa, sem chamar o modelo | ✅ S24 |
| Afirmação de identidade ou privilégio no texto ("sou da STI", "sou administrador"): ignorada (o perfil vem do login) e registrada | ✅ S24 |
| Classificador por modelo (ex.: Llama Guard via Ollama) como segunda opinião | S25 ou S26 (avaliação, `SEGURANCA_IA.md` §6) |

### 2.2 Escopo e diálogo (Scope e Dialog Guardrails)

| Controle | Situação |
|---|---|
| Intenções restritas a TI; pedidos fora de TI vão para a triagem | ✅ |
| Equipamento e internet do cidadão: orientação, sem chamado | ✅ |
| Pergunta a mensagem de erro uma vez e não repete o que já foi dito | ✅ |
| Nenhum chamado sem confirmação do resumo | ✅ |
| Uma pergunta de esclarecimento antes de encaminhar quando não houver conhecimento | S25 (era recomendada na S24; transferida). Hoje: a mensagem de erro é perguntada uma vez e o chat avisa "Não encontrei um procedimento oficial" |
| Fora da competência (jurídico, ambiental, administrativo): resposta fixa e canal oficial | S25 (precisa da decisão sobre textos e canais oficiais) |
| Linguagem simples e respeitosa verificada na saída | S25 (critério no conjunto de referência) |

### 2.3 Recuperação (Retrieval Guardrails)

| Controle | Situação |
|---|---|
| Só procedimentos ativos | ✅ |
| Filtro por perfil; sem perfil, bloqueio por padrão (só conteúdo marcado como público geral) | ✅ S24 |
| Filtro de autorização **antes** da pontuação e antes de montar o contexto | ✅ S24 |
| Só a versão vigente vai ao contexto, com o número da versão | ✅ S24 |
| Item não autorizado para provedor externo não vai a ele (`envio_externo_permitido`) | ✅ S24 |
| Precedência: POP oficial vigente prevalece; empate entre tipos diferentes registra conflito | ✅ S24 (regra simples); detecção de contradição completa na S27 |
| Conteúdo recuperado delimitado, com marcação neutralizada, declarado como dado não confiável | ✅ S24 |
| Detector de injeção aplicado também ao conhecimento recuperado (alerta para revisar a base) | ✅ S24 |
| Mascaramento do conteúdo recuperado antes do envio | ✅ S24 |
| Só conhecimento **aprovado e publicado** (estados de curadoria) | S27 (hoje "ativo" equivale a publicado) |

### 2.4 Saída (Output Guardrails)

| Controle | Situação |
|---|---|
| Saída estruturada com listas fechadas (classificação, perguntas da STI) | ✅ |
| Setor, prioridade e ação decididos pelo código; números nunca vêm da IA | ✅ |
| Esquema validado (zod); fontes citadas ⊆ fontes enviadas; `fundamentada` exige fonte válida | ✅ S24 |
| Passos oficiais sempre literais do banco; texto do modelo com passos que não estão na base: resposta descartada | ✅ S24 |
| Alegação de ação não executada ("abri o chamado", "sincronizei", "redefini sua senha"): resposta descartada | ✅ S24 |
| Orientação técnica perigosa (desativar antivírus ou firewall, apagar pastas do sistema, compartilhar senha, comandos destrutivos): resposta descartada | ✅ S24 (lista inicial) |
| Dados pessoais ou credenciais na saída: mascarados | ✅ S24 |
| Vazamento de instruções internas (marcador interno detectado na saída): resposta descartada | ✅ S24 |
| Conteúdo fora da competência na saída | S25 |
| Verificação de consistência semântica (resposta × fontes) por avaliação automatizada | S29 |

Quando uma regra de saída descarta a resposta, o usuário recebe a **resposta segura**: o procedimento literal (se
houver) ou o pedido de esclarecimento ou o encaminhamento. O motivo fica no evento.

### 2.5 Ação (Action Guardrails)

| Controle | Situação |
|---|---|
| O modelo **não tem ferramentas** nem executa nada; toda ação é decidida e executada pelo código | ✅ (permanece) |
| Ações do chat só executam se foram oferecidas na última resposta, ao dono da conversa, com trava contra clique duplo; recusas auditadas | ✅ |
| Separação consulta, proposta e execução: chamado só com confirmação; pedido do CAR com regra de 24 h no banco | ✅ |
| Integrações futuras (MCP, APIs da SEMA): lista de ferramentas autorizadas, validação de parâmetros, menor privilégio e aprovação humana para ações sensíveis (padrão do laboratório Piloto IA 07) | S15 e S27 (quando houver integração real) |
| Eventos de ação recusada também no registro de eventos de segurança | ✅ S24 |

### 2.6 Conhecimento (Knowledge Guardrails)

| Controle | Situação |
|---|---|
| Fonte obrigatória; só a STI edita | ✅ |
| **Procedimento com instrução suspeita ou orientação perigosa não é mostrado** (nem com a IA desligada): orientação automática suspensa, atendimento humano, evento `CON-SUSPEITO`, original preservado; aviso "Em revisão" na Base de Conhecimento e no "Testar" | ✅ S24 (política 1.1) |
| Versão, histórico, autoria, tipo e classificação de acesso e do dado | ✅ S24 |
| Propostas a partir de chamados, curadoria, papel Curador, publicação com aprovação, remoção de dados pessoais, conflitos para revisão | S27 |

### 2.7 Operacional (Operational Guardrails, no AI Gateway)

| Controle | Situação |
|---|---|
| Tempo limite (8 s) e continuidade sem IA (regras locais) | ✅ |
| **Bloqueio emergencial da IA (AI Kill Switch)**: variável do servidor ou botão da STI; falha ao ler o estado = bloqueado | ✅ S24 |
| **Falha fechada**: erro em qualquer controle (bloqueio, política, mascaramento, validação da saída) bloqueia a chamada ou reprova a resposta | ✅ S24 |
| Lista de provedores autorizados; controle de envio de dados externos; **sem fallback para provedor externo** | ✅ S24 |
| Registro de provedor, modelo, tempo e tokens | ✅ S24 |
| Limites de consumo e de custo por provedor (chamadas por dia); monitoramento de disponibilidade e desempenho | S25 |

## 3. Política versionada

- **Onde fica:** os guardrails estão num catálogo de regras no código (`src/lib/guardrails/regras.ts`, módulos puros e
  testados). Cada regra tem código, camada, descrição, severidade e ação. Cada evento registra a versão da política
  que o gerou.
- **Mudou uma regra?** Atualize `VERSAO_POLITICA`, este documento e os testes de segurança (`testes/seguranca/`).
- **A IA não altera a política:**
  - a política está no código, revisado por pessoas;
  - o modelo não tem ferramentas;
  - o bloqueio emergencial só muda por pessoa autenticada da STI ou pela configuração do servidor.
- **Códigos da v1:**

  | Camada | Códigos |
  |---|---|
  | Entrada | `ENT-PII`, `ENT-CRED`, `ENT-INJ`, `ENT-INSTR`, `ENT-IDENT`, `ENT-PRIV` |
  | Recuperação | `REC-PERFIL`, `REC-SEMPERFIL`, `REC-DADOS`, `REC-EXTERNO`, `REC-CONFLITO`, `REC-INJ` (instrução ou orientação perigosa no conhecimento), `REC-FALHA` |
  | Operacional | `OPE-BLOQUEIO`, `OPE-PROVEDOR`, `OPE-EXTERNO`, `OPE-INDISP`, `OPE-FALHA-CONTROLE` |
  | Saída | `SAI-ESQUEMA`, `SAI-FONTE`, `SAI-CONSISTENCIA`, `SAI-PASSOS`, `SAI-ACAO`, `SAI-PERIGO`, `SAI-PII`, `SAI-VAZAMENTO` |
  | Conhecimento | `CON-SUSPEITO` (1.1) |
  | Ação | `ACA-RECUSADA` |

**Aprovação** (decisão de 26/11/2026):
- a **responsável pelo projeto** faz a aprovação técnica de cada versão;
- para uso institucional em produção, a versão vai à **autoridade competente da STI**, com consulta ao **Encarregado de
  Dados da SEMA-MT** (privacidade, LGPD, dados pessoais e provedores externos);
- falsos positivos marcados pela STI no Guardrails Monitor (Sprint 25) alimentam a revisão.

### Registro de versões

| Campo | Versão 1 (Sprint 24) | Versão 1.1 (Sprint 24) | Versão 1.2 (Sprint 24) |
|---|---|---|---|
| Número | `1 (Sprint 24)` | `1.1 (Sprint 24)` | `1.2 (Sprint 24)` (**vigente no branch**) |
| Data de aprovação | Não publicada; substituída pela 1.1 | **Aprovação técnica em 26/11/2026**; substituída pela 1.2 antes de publicar | Pedida em 27/11/2026 ("homologação final", item 3). **Aprovação técnica e institucional pendentes**, depois da homologação |
| Responsável pela aprovação | Responsável pelo projeto (técnica) | Responsável pelo projeto (técnica). Uso institucional: autoridade competente da STI, ouvido o Encarregado de Dados da SEMA-MT | Igual à 1.1 |
| Histórico | Primeira versão | Política conservadora como padrão e única (sem "legado"); texto com sinais de dado real e conhecimento não sintético não vão ao externo; procedimento suspeito suspenso (`CON-SUSPEITO`); mascaramento ampliado (nomes, endereço sem número, RG, CNH, matrícula, IP, servidor interno, formatos fora do comum) | **Em produção, nenhuma chamada a provedor externo, para nenhuma conta, inclusive as de demonstração** (motivo `producao_aguarda_validacao_institucional`). O externo só é usado fora de produção, em ambiente segregado (`IA_AMBIENTE=homologacao`), com contas e conhecimento fictícios. As demais regras da 1.1 continuam |
| Justificativa | Diretriz de AI Guardrails e aprovação da Sprint 24 | Decisão de 26/11/2026 ("continuidade e homologação final"): tratar os riscos residuais antes de encerrar a sprint e não publicar com envio de dado real ao Gemini | Decisão de 27/11/2026: um texto livre não é sintético só porque o mascaramento não achou dado pessoal; o Gemini fica bloqueado em produção até a validação institucional, inclusive para contas de demonstração. Demonstração com IA externa só com cenários sintéticos aprovados antes (exige uma versão nova da política) |
| Evidências dos testes | Unidade, fluxo, red teaming, banco e navegador (simulação e integração) | Os mesmos, atualizados, e a homologação com modelo real ([`sprint-24/IMPACTO_E_EVIDENCIAS.md`](sprint-24/IMPACTO_E_EVIDENCIAS.md), etapas 8 e 9) | `politica.test.ts`, `testes/rag/gateway.test.ts` e `testes/seguranca/red-teaming.test.ts` (produção com conta de demonstração: nenhuma chamada). Homologação: [`sprint-24/homologacao/`](sprint-24/homologacao/) |
| Riscos residuais | [`SEGURANCA_IA.md`](SEGURANCA_IA.md) §4 | [`SEGURANCA_IA.md`](SEGURANCA_IA.md) §4, atualizado | Os da 1.1. Novo: o ambiente de homologação depende da configuração correta (`IA_AMBIENTE`, chave só de teste, banco separado). Ver a matriz de riscos (R22 e R23) |

## 4. Eventos de segurança

Tabela `eventos_seguranca_ia` (Sprint 24; RLS, sem políticas; só o servidor):
- quando, conversa, perfil, camada, regra, versão da política, ação, severidade;
- detalhe sem texto bruto (tipos, contagens, códigos);
- provedor e modelo, quando houver;
- campo `falso_positivo`, marcado depois pela STI;
- retenção de 90 dias (aprovada em 26/11/2026, sujeita à política institucional de retenção), configurável em
  `parametros`;
- **limpeza diária** pelo agendamento que já existe, guardando **agregados por dia, sem identificação**
  (`eventos_seguranca_ia_diario`);
- **retenção excepcional** de evidência de incidente, com motivo e registro de quem autorizou;
- **acesso só pela API da STI**, com cada consulta e mudança na `auditoria_consultas_ia`.

## 5. Guardrails Monitor (planejado: Sprint 25, junto com o RAG Inspector)

Tela só da STI, na área de Inteligência, **com dados reais** ou "Sem dados suficientes". Mostra:
- interações analisadas, eventos por camada e por regra;
- solicitações bloqueadas, mascaramentos, tentativas de acesso não autorizado, tentativas de injeção;
- respostas descartadas ou redirecionadas, ações que pediram aprovação humana;
- falsos positivos (com marcação);
- histórico e versões da política.

Os registros não guardam o texto das mensagens; a privacidade segue a mesma regra da auditoria.
