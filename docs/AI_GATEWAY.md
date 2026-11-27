# AI Gateway do STI Atende

Camada única por onde passa **toda** chamada de IA do sistema, dentro do próprio backend: sem microsserviço novo e sem
dependência nova. Status: **implementado no branch `sprint-24`** (26/11/2026), em `src/lib/ia/`. A tela de provedores
e o teste real com modelos locais ficam para a Sprint 25.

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
1. bloqueio emergencial (variável `IA_BLOQUEIO_EMERGENCIAL` ou parâmetro no banco, ligado pela STI; até 3 s entre
   instâncias; conferido de novo quando o modelo responde, e a resposta é descartada se o bloqueio foi ligado);
2. provedor da tarefa;
3. checagem da política (§3);
4. mascaramento da entrada;
5. tempo limite.

**Qualquer erro nesses controles bloqueia a chamada** (`falha_controle`, evento `OPE-FALHA-CONTROLE`).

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

**Política conservadora (versão 1.2, de 27/11/2026; aprovação técnica e institucional pendentes):**
- **Gemini (externo):**
  - **em produção, nenhuma chamada, para nenhuma conta, inclusive as de demonstração**, até a validação institucional
    (motivo `producao_aguarda_validacao_institucional`; antes, na 1.1, as contas de demonstração podiam usar);
  - fora de produção, só em ambiente segregado (`IA_AMBIENTE=homologacao`, banco e chave só de teste), com contas e
    dados fictícios e com os cenários sintéticos do roteiro de homologação;
  - um texto livre **não** vira sintético só porque o mascaramento não achou dado pessoal;
  - **na dúvida, bloqueia**: texto livre com sinais de dado real (algo mascarado) não vai;
  - conhecimento só se for **sintético controlado** (classificação sintético, demonstração ou teste) e liberado para
    envio;
  - conteúdo restrito à STI nunca vai.
- **Produção (qualquer conta):** nenhuma chamada externa. Valem as regras locais e o procedimento literal.
- **Demonstração com IA externa:** só com cenários sintéticos aprovados antes, o que exige uma versão nova da
  política (não existe na 1.2).
- **Ollama (local):** qualquer classificação; em produção só com `IA_OLLAMA_PRODUCAO_AUTORIZADO=sim`.

A política fica em código (`src/lib/ia/politica.ts`, puro, testado), com a versão registrada em cada chamada.
Variáveis do servidor (todas em `.env.example`):
- `IA_POLITICA_ATIVA`: **ignorada desde a política 1.1**. Só existe a conservadora (decisão de 26/11/2026: não
  publicar com o "legado").
- `IA_AMBIENTE`:
  - vazio = deduzido: **na Vercel, sempre produção** (prévias inclusive; revisão de 27/11);
  - valor desconhecido = produção.
- `IA_CONTAS_DEMONSTRACAO`: ids das contas de demonstração, separados por vírgula; sem curinga.
- Provedor: `IA_PROVEDOR` e `IA_PROVEDOR_<TAREFA>`; configuração inválida = `nenhum` (sem troca).
- Bloqueio: `IA_BLOQUEIO_EMERGENCIAL`.
- Ollama: `OLLAMA_URL`, `OLLAMA_MODELO`, `OLLAMA_TOKEN` e `IA_OLLAMA_PRODUCAO_AUTORIZADO`.
- Gemini: `GEMINI_API_KEY` e `GEMINI_MODEL`, que já existiam.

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
- **Reversão segura:** primeiro o bloqueio emergencial ou o provedor `nenhum`; só depois voltar código.
  A v1.18.0 envia texto sem mascaramento: não retornar a ela com a chave do Gemini ativa.

## 6. Próximas sprints

- **Tela de provedores** (S25, só administradores): provedor e modelo ativos, endereço autorizado, disponibilidade,
  tempo médio, tokens, custo estimado, limites, histórico e teste de conectividade.
- **Limites de consumo e de custo** por provedor (S25).
- **Comparativo real Gemini × Llama × Qwen** com o conjunto de referência (S25, conforme a infraestrutura).
