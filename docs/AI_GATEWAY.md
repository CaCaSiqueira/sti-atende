# AI Gateway do STI Atende

Camada única por onde passa **toda** chamada de IA do sistema, dentro do próprio backend: sem microsserviço novo e sem
dependência nova. Status: **v0 aprovada para a Sprint 24** (26/11/2026). Tela de administração e teste real com
modelos locais: Sprint 25.

## 1. O que passa por ele

Todas as tarefas de IA, inclusive as que já existem:
- `classificar_mensagem` (hoje em `src/lib/ia.ts`);
- `entender_problema` ("Entendi assim", hoje em `src/lib/ia.ts`);
- `pergunta_inteligencia` (perguntas da STI, hoje em `src/lib/analise/pergunta-ia.ts`);
- `resposta_fundamentada` (nova, RAG).

Nenhum outro arquivo do sistema chama o provedor diretamente. Um teste confere que só `src/lib/ia/provedores/` importa
o SDK do Google.

## 2. Contrato

```
gerar({ tarefa, instrucoes, entrada, esquema, contexto: { ambiente, contextoDados, classificacao, perfil }, limiteMs })
  → { ok: true, dados, provedor, modelo, ms, tokensEntrada?, tokensSaida? }
  | { ok: false, motivo: "bloqueado_politica" | "indisponivel" | "tempo_esgotado" | "saida_invalida" | "sem_provedor", provedor?, modelo?, ms }
```

Antes de chamar:
1. mascaramento da entrada;
2. checagem da política (§3);
3. tempo limite.

Depois de chamar:
1. validação do esquema;
2. registro do provedor, do modelo, do tempo e dos tokens (quando informados);
3. evento de segurança se algo foi bloqueado.

**Falhou ou foi bloqueado:** quem chamou usa a reserva local (regras ou procedimento literal). **Nunca troca
automaticamente para outro provedor externo.**

## 3. Política (cinco dimensões, bloqueio por padrão)

Uma chamada só acontece se a regra da política permitir a combinação:

| Dimensão | Valores |
|---|---|
| Provedor | `gemini` (externo), `ollama` (local), `nenhum` |
| Finalidade e tarefa | As 4 tarefas do §1 |
| Classificação da informação | Pública, interna, restrita à STI; e o dado: real, sintético, demonstração, teste |
| Ambiente | Desenvolvimento, homologação, demonstração, produção |
| Contexto da interação | Conta de demonstração ou conta real |

**Política v1 (conservadora, até a validação institucional da Decisão 4):**
- **Gemini:** permitido em desenvolvimento, homologação e demonstração com dados fictícios ou sintéticos, e em
  produção **só para contas de demonstração**.
- **Atendimento real em produção:** IA externa **desligada assim que a responsável autorizar a ativação desta
  política**. Enquanto a autorização não vem, produção segue como hoje, com o texto mascarado.
- **Ollama:** permitido para qualquer classificação, **se** estiver configurado e for de rede privada da SEMA. Até lá,
  só em teste.
- **Conteúdo restrito à STI:** nunca vai a provedor externo.

A política fica em código (`src/lib/ia/politica.ts`, puro, testado), com a versão registrada em cada chamada.
Variáveis do servidor:
- `IA_POLITICA_ATIVA` (`v1-conservadora` ou `legado`; a troca em produção é **decisão dela**);
- `IA_AMBIENTE`;
- `IA_CONTAS_DEMONSTRACAO` (ids das contas de demonstração);
- `IA_PROVEDOR_<TAREFA>`;
- `OLLAMA_URL`, `OLLAMA_TOKEN` e a `GEMINI_API_KEY` que já existe.

Nada disso aparece no navegador.

## 4. Provedores

| Provedor | Implementação | Situação na S24 |
|---|---|---|
| `gemini` | O código atual do SDK `@google/genai`, movido para `provedores/gemini.ts` | Migrado; teste prova que o corpo das chamadas fica igual, a não ser pelo mascaramento |
| `ollama` | `POST {OLLAMA_URL}/api/chat` (`stream: false`, `format` com o esquema JSON) via `fetch`; token opcional | **Só teste de contrato contra servidor simulado.** Isso prova o formato da conversa, **não a qualidade nem o desempenho de um modelo real** |
| `nenhum` | Sempre recusa com `sem_provedor` | Atendimento convencional |

**Conectividade com o Ollama em produção:** privada e autenticada; o Ollama **nunca** é exposto diretamente à
internet. Opções estão em [`OLLAMA_INSTALACAO.md`](OLLAMA_INSTALACAO.md) §6. A decisão é institucional e não é
dependência da Sprint 24.

## 5. Continuidade e reversão

- Com o RAG desligado (`RAG_GERACAO=desligado`) ou o Gateway em `nenhum`, os guardrails continuam ativos (mascaramento,
  política, eventos) e o atendimento convencional segue.
- **Reversão segura:** primeiro `IA_POLITICA_ATIVA=v1-conservadora` ou o provedor `nenhum`; só depois voltar código.
  A v1.18.0 envia texto sem mascaramento: não retornar a ela com a chave do Gemini ativa.

## 6. Próximas sprints

- **Tela de provedores** (S25, só administradores): provedor e modelo ativos, endereço autorizado, disponibilidade,
  tempo médio, tokens, custo estimado, limites, histórico e teste de conectividade.
- **Limites de consumo e de custo** por provedor (S25).
- **Comparativo real Gemini × Llama × Qwen** com o conjunto de referência (S25, conforme a infraestrutura).
