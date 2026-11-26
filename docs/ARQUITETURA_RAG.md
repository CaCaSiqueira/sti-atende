# Arquitetura do RAG do STI Atende

Status: **aprovada para implementação na Sprint 24** (26/11/2026), com os ajustes da aprovação. A v1.18.0 ainda **não**
tem RAG: recupera por gatilho e mostra o procedimento literal, sem enviar ao modelo
([diagnóstico](auditoria-rag/RELATORIO_DIAGNOSTICO.md)). Guardrails em [`AI_GUARDRAILS.md`](AI_GUARDRAILS.md);
provedores em [`AI_GATEWAY.md`](AI_GATEWAY.md).

## 1. Fluxo do atendimento N1

```mermaid
flowchart TD
  M["1 Usuário relata"] --> GE["Guardrails de entrada:<br/>mascaramento, credenciais, injeção, tamanho, frequência"]
  GE --> I["2 Intenção (AI Gateway: classificar_mensagem)"]
  I --> S["3 Sistema e contexto (catálogo)"]
  S --> C{"4 Falta informação?"}
  C -- "sim" --> P["Pergunta de esclarecimento<br/>(não repete o que já foi dito)"] --> M
  C -- "não" --> Q["5 Consulta (relato + erro + complementos, mascarada)"]
  Q --> R["6 Recuperação com guardrails: autorização ANTES (perfil, bloqueio por padrão,<br/>dado real × demonstração), só ativo e vigente, POP prevalece, até 3 candidatos pontuados"]
  R -- "nenhum" --> A["Ausência de conhecimento: esclarecer ou encaminhar"]
  R -- "candidatos" --> POL{"Gateway: provedor × finalidade × tarefa ×<br/>classificação × ambiente autorizam?"}
  POL -- "não" --> L["Procedimento literal (sem IA)"]
  POL -- "sim" --> K["7 Contexto delimitado e mascarado"]
  K --> G["8 Modelo: resposta_fundamentada (saída estruturada)"]
  G -- "falha ou tempo esgotado" --> L
  G --> V["Guardrails de saída: esquema, fontes, CONSISTÊNCIA com o recuperado,<br/>ações não executadas, orientação perigosa, dados pessoais, vazamento"]
  V -- "reprovada" --> L
  V -- "aprovada" --> T["9 Rastro: fontes + versões + provedor + modelo + tempos"]
  T --> U["Explicação + procedimento LITERAL + fonte + versão"]
  U --> Z{"10 Resolveu?"}
  L --> Z
  Z -- "sim" --> F["Encerrado (confirmação do usuário)"]
  Z -- "não" --> H["11 Encaminhamento humano: resumo do chamado"]
```

## 2. Regras de fundamentação

1. **Passos literais.** Os passos do procedimento aprovado são exibidos exatamente como estão no banco. O modelo
   escreve só a explicação personalizada (até cerca de 600 caracteres).
2. **Fonte citada não basta.** A resposta só é `fundamentada` se passar em **três** verificações:
   - (a) esquema válido;
   - (b) fontes citadas ⊆ fontes enviadas;
   - (c) **consistência com o conteúdo recuperado** (§3).
3. **Sem fundamentação suficiente:** procedimento literal sem explicação; ou pergunta de esclarecimento; ou
   encaminhamento humano.
4. **Em conflito entre fontes, o POP oficial vigente prevalece.** O conflito é registrado para revisão.

## 3. Verificação de consistência (determinística, Sprint 24)

| Verificação | Regra | Se falhar |
|---|---|---|
| Elementos verificáveis | Códigos de erro, termos entre aspas (botões, menus, telas), atalhos de teclado, endereços, números e prazos citados na explicação **precisam aparecer** no conteúdo recuperado ou no relato do usuário | Resposta reprovada (`SAI-CONSISTENCIA`) |
| Passos novos | A explicação não pode trazer instruções em lista ou "passo N" que não estejam nos passos literais | Reprovada (`SAI-PASSOS`) |
| Cobertura de termos | Parcela mínima das palavras de conteúdo da explicação (por radical) presentes no recuperado, no relato ou no vocabulário de atendimento (limiar inicial 70%, calibrado com o conjunto de referência) | Reprovada (`SAI-CONSISTENCIA`) |
| Ações e promessas | Sem alegação de ação executada nem promessa que depende de pessoa | Reprovada (`SAI-ACAO`) |

**Limite conhecido:** a verificação é aproximada. Pega elementos inventados e desvios evidentes, mas não garante que
cada frase esteja correta. Por isso os passos continuam literais e a explicação é curta. A avaliação contínua (S29)
mede o que escapar.

## 4. Tipos de resposta (decididos pelo código)

| Tipo | Quando |
|---|---|
| `fundamentada` | Passou nas 3 verificações, com fonte e versão |
| `sem_conhecimento_recuperado` | Texto fixo ou de regra exibido sem fonte |
| `pedido_informacao` | O agente pede um dado que falta |
| `ausencia_conhecimento` | A busca rodou e nada autorizado e relevante foi encontrado |
| `falha_tecnica` | Erro ao ler a base ou ao montar o contexto |
| `modelo_indisponivel` | Provedor falhou, tempo esgotado, limite atingido ou bloqueado pela política |
| `encaminhamento_humano` | Resumo do chamado para confirmação |

## 5. Separação de dados

Cada conhecimento tem `classificacao_dado` (real, teste, sintético, demonstração, não informado) e cada interação tem
um contexto de dados:
- **demonstração**, para as contas de demonstração (lista configurada no servidor);
- **real**, para as demais contas.

Regras:
- Atendimento real não recebe conhecimento de demonstração, teste ou sintético.
- A demonstração pode usar demonstração e sintético.
- Os indicadores (S28) não contam interações de demonstração como resultado real.

## 6. Dados guardados

| Onde | O quê | Retenção |
|---|---|---|
| `procedimentos` + `procedimentos_versoes` | Conteúdo, versão, tipo, classificação de acesso e do dado, envio externo permitido, autoria | Permanente (histórico) |
| `rag_rastros` | Consulta e pergunta mascaradas; candidatos com pontuação; selecionados; versões; tempos; provedor e modelo; contexto mascarado (trecho + hash); tipo da resposta; fontes; resultado | 90 dias (configurável) |
| `eventos_seguranca_ia` | Eventos dos guardrails (sem valores originais) | A confirmar (proposta: 90 dias) |
| `auditoria_atendimento` | Decisões e ações (já existe), mais `chamada_ia` sem texto | Como hoje |
