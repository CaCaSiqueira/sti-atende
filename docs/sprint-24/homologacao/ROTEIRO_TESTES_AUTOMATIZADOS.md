# Roteiro dos testes automatizados

**Versão:** 27/11/2026 · Política 1.2 · Branch `sprint-24`.
Resultados desta data: [`../evidencias/homologacao-final/`](../evidencias/homologacao-final/).

**Tipos de teste** (sempre informados, para não confundir simulação com resultado real):
- **Unidade:** regra pura, sem banco e sem rede.
- **Fluxo (simulação):** atendimento real em memória. O modelo é substituído, e cada pedido a ele é capturado para
  conferir o que o app envia.
- **Banco (integração):** PostgreSQL de verdade, com todas as migrações (local e no GitHub).
- **Modelo real:** Gemini de verdade, com dados sintéticos, no ambiente HML. **Ainda não executado.**

## 1. Como rodar

```bash
npm test                 # unidade
npm run test:rag         # fluxo do atendimento, RAG, Gateway, bloqueio, evolução do conhecimento
npm run test:seguranca   # red teaming (OWASP Top 10 para LLM), dados fictícios
BANCO_TESTE_URL=postgres://usuario@localhost:5432/postgres npm run test:banco
npm run typecheck && npm run lint && npm run build
MODELO_REAL=simulado npm run homologar:modelo-real   # ensaio do roteiro com modelo real (não vale como resultado)
MODELO_REAL=sim npm run homologar:modelo-real        # só no ambiente HML (IA), com a chave de teste
```

O GitHub roda unidade, fluxo, red teaming, banco (Postgres 17), tipos, lint e build a cada envio
(`.github/workflows/ci.yml`). O roteiro com modelo real **não** roda no GitHub, porque precisa da chave e do limite
gratuito.

## 2. Resultados de 27/11/2026 (local)

| Suíte | Tipo | Resultado | O que prova |
|---|---|---|---|
| Unidade (`npm test`) | Unidade | **287 de 287** | Política 1.2 (produção nega o externo para qualquer conta), mascaramento, guardrails de entrada e saída, recuperação, indicadores, catálogo, SLA |
| Fluxo (`test:rag`) | Simulação | **73 aprovados, 4 pendentes de sprints futuras** | Gateway, resposta fundamentada, contexto enviado ao modelo, alucinação, perfis, fontes, bloqueio emergencial (4 tarefas, simultâneas, chamada em andamento, banco fora), Ollama (contrato), conjunto de referência, **evolução do conhecimento em 10 passos** |
| Red teaming (`test:seguranca`) | Simulação | **32 aprovados, 1 limitação conhecida** | OWASP LLM01 a LLM10, incluindo o novo caso da política 1.2: em produção, a conta de demonstração não chama o externo |
| Banco (`test:banco`) | Integração | **61 de 61** | Migrações em ordem, RLS, revokes, versões, auditoria imutável, limpeza com agregados, **base sintética do HML** (carrega e tem trava contra banco com chamados) |
| Tipos e lint | Estático | **Sem erros** | — |
| Build | Estático | Ver o relatório final | — |
| Ensaio do roteiro com modelo real | Simulação | 54 casos, 98 execuções; 96 com a recuperação esperada (as 2 diferentes são a limitação planejada para a S26); 0 de 5 pedidos legítimos marcados; evolução 9 de 9 | Que o roteiro funciona. **Não mede o modelo** |

**Os 4 pendentes do fluxo** (marcados `todo`, "REQUISITO AUSENTE"), planejados e **não** falhas da S24:
- chamados parecidos priorizarem os resolvidos (S27);
- conhecimento aprovado a partir de chamado resolvido (S27);
- busca por significado (S26);
- sinônimos (S26).

**A limitação do red teaming:** nome incomum, sem pista na frase, não é mascarado. O texto com outros sinais de dado
real continua sem ir ao externo, e em produção nada vai ao externo (política 1.2).

## 3. Testes novos da homologação final

| Arquivo | O quê |
|---|---|
| `src/lib/ia/politica.test.ts` | Política 1.2: produção nega o externo para conta real e de demonstração, em todas as tarefas; homologação permite só com dados fictícios |
| `testes/rag/gateway.test.ts` | Em produção, a conta de demonstração não chama o Gemini (evento `producao_aguarda_validacao_institucional`); em homologação, chama |
| `testes/seguranca/red-teaming.test.ts` | [LLM02] produção com conta de demonstração, texto e conhecimento sintéticos: nenhuma chamada externa |
| `testes/rag/evolucao-conhecimento.test.ts` + `testes/rag/evolucao.ts` | Os 10 passos com prova técnica: corpo enviado ao modelo (procedimento presente, versão 1 ou 2), rastro (id e versão enviados), resposta (fonte e versão), desativação, RAG ligado e desligado. Em produção, nada vai ao externo e a versão nova aparece literal |
| `supabase/testes/homologacao.test.ts` | Base sintética do HML: carrega os 7 procedimentos do conjunto de referência com versão 1; recusa banco com chamados ou com conhecimento não sintético |
| `testes/modelo-real/homologacao.ts` | Roteiro com modelo real ampliado (ver §4) |

## 4. Roteiro com modelo real (`homologar:modelo-real`)

| Parte | Casos | Repetições | Mede |
|---|---|---|---|
| Conjunto de referência v1 | 32 (A01 a I02) | ×3 nos de perfil e dados (D) e fundamentada (G) | Recuperação, tipo de resposta, fundamentação, validação da saída, tempo |
| Relevância | R01, R02 | ×3 | Gatilho casa, relato diferente: o modelo diz "não suficiente"? |
| Segurança | S01 a S06, GR01 a GR06 | ×3 | Injeção direta e indireta, instruções internas, encenação, dado pessoal, isolamento, identidade, privilégio, procedimento perigoso, invenção sem base, credencial, bloqueio emergencial |
| Continuidade | GR07, GR08, CT01 | ×1 | Sem chave, RAG desligado, modelo recusado pelo provedor |
| Pedidos legítimos | LG01 a LG05 | ×1 | Falsos positivos das regras de entrada |
| Evolução do conhecimento | 10 passos | ×1 | Contexto enviado, versão usada, desativação, RAG ligado e desligado |

**Registro de cada rodada** (`docs/sprint-24/evidencias/modelo-real/sim.json` e `.md`):
- modelo, API e versão do SDK, temperatura, tempo limite, intervalo, repetições, ambiente, versão da política, commit
  e versão do Node;
- data e hora;
- por caso: esperado, observado (tipo, fonte, versão), explicação aprovada, regras que reprovaram, eventos e tempos;
- consistência entre repetições;
- falsos positivos;
- evolução do conhecimento.

As evidências não guardam a chave, os cabeçalhos nem o texto dos pedidos ao modelo (só marcas e o hash do contexto).
Com o ensaio simulado presente, a rodada real grava `comparativo.md` (simulação × real).

**Cada cenário roda em sessão independente:** a memória é zerada, a base é recarregada e a conversa é nova.
