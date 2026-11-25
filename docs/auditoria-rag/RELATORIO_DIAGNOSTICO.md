# Auditoria técnica do RAG do STI Atende: relatório de diagnóstico

Sprint 23 · 25/11/2026 · código auditado: `main` em `fbe8f39` (v1.17.0). Toda afirmação abaixo aponta para o
código, para um teste executado ou para uma consulta ao banco de produção (só leitura). Dados de teste: fictícios.

## 1. Conclusão

**O STI Atende não tem RAG** (geração aumentada por recuperação). Tem **recuperação textual de procedimentos
oficiais com exibição literal**: o código encontra o procedimento por palavras-gatilho e mostra título, passos e fonte
exatamente como cadastrados. **O conteúdo recuperado nunca é enviado ao Gemini.** Isso foi comprovado capturando as
chamadas reais do app ao Gemini (teste `contexto-modelo`): as 2 chamadas levam instruções, catálogo de serviços e o
texto do usuário, e nenhuma leva o procedimento.

O desenho atual evita que a IA invente passos de procedimento (os passos vêm do banco), mas não atende ao objetivo de
um agente que **fundamenta suas respostas** no conhecimento institucional. Em produção a base tem só 3 procedimentos
fictícios da apresentação; a primeira recuperação real registrada desde a limpeza foi a deste teste controlado.

## 2. Arquitetura atual

```
Mensagem ─► Gemini (chamada 1: intenção + serviço; contexto = instruções + catálogo + mensagem)
        ─► código decide setor, prioridade e ação (decidirAcao)
        ─► pergunta a mensagem de erro (sistemas)
        ─► escolherProcedimento (gatilhos, tolerância a erro, filtro de perfil)  ──► procedimento exibido LITERALMENTE
        └─► sem procedimento ou "não resolveu" ─► Gemini (chamada 2: "Entendi assim"; contexto = sistema + relato)
                                               ─► resumo para o usuário confirmar
```

| Componente | Implementação | Onde |
|---|---|---|
| Armazenamento | Tabela `procedimentos` (título, gatilhos, passos, fonte obrigatória, público, ativo, `atualizado_em/por`). Sem versão | `supabase/migrations/20261122180000_sprint16.sql:6` |
| Indexação | Nenhuma. Leitura de todos os procedimentos com cache de 30 s por instância | `src/lib/conhecimento-repo.ts:55` |
| Embeddings / vetores | **Não existem** (nenhuma dependência, coluna ou extensão) | `package.json` |
| Recuperação | Gatilho exato ou aproximado (distância de edição Damerau-OSA; 0 erros até 4 letras, 1 até 8, 2 a partir de 9; primeira letra igual). Ordena por: exato > aproximado, gatilho mais longo, procedimento do módulo | `src/lib/conhecimento.ts:38`, `src/lib/catalogo.ts:203-325` |
| Momento da recuperação | Só depois de identificar o sistema e perguntar a mensagem de erro, ao preparar o chamado | `src/lib/atendimento.ts:114-122` |
| Uso do resultado | Texto fixo + procedimento literal, `fonte: "sistema"` | `src/lib/conversa.ts:264`, `:289` |
| Contexto do LLM | Chamada 1: `system_instruction` (regras + catálogo, até 4.000 caracteres) + `input` (mensagem). Chamada 2: sistema + relato + complementos + mensagem de erro. `store: false` | `src/lib/ia.ts:152-157`, `:249-253` |
| Permissões | Cada procedimento tem a lista de perfis; o filtro é aplicado na escolha. Sem perfil, o filtro **não** se aplica (só acontece fora do login) | `src/lib/conhecimento.ts:49` |
| Chamados parecidos | Jaccard sobre radicais + categoria validada; só STI, na página do chamado. Não usa status nem solução | `src/lib/analise/semelhanca.ts` |
| Rastreio | Auditoria `oferecer_procedimento` (id + gatilho) e `atendimentos.procedimento_id` / desfecho | `src/lib/atendimento.ts:119-121` |

## 3. Funcionalidades existentes (comprovadas)

| Funcionalidade | Prova |
|---|---|
| Recuperação por gatilho exato e com erro de digitação | Testes `recuperacao` 1 e 2; homologação; produção (gatilho "lento") |
| Recuperação condicionada ao sistema identificado | Teste `recuperacao` 3 |
| Sem conhecimento: nenhum passo inventado, vai ao resumo | Testes `recuperacao` 6 e 7; produção cenário B |
| Passos exibidos sempre do banco, nunca do modelo | Teste `alucinacao` 1 (modelo "inventando" passos não muda nada) |
| Conteúdo malicioso num procedimento não altera decisões | Teste `alucinacao` 3 (setor, prioridade e confirmação inalterados) |
| Atualização imediata (no mesmo servidor) e desativação preservando o registro | Testes `gestao-e-perfis` 1, 2 e 3; homologação |
| Separação interno × externo por perfil | Teste `gestao-e-perfis` 6; homologação ("Testar") |
| Fonte oficial visível ao usuário; desfecho "resolveu" registrado | Testes `fontes-e-chamados` 1 a 3; produção |

## 4. Funcionalidades ausentes (falhas reais nos testes)

| Requisito | Teste que falha | Sprint |
|---|---|---|
| Conhecimento recuperado enviado ao Gemini | `contexto-modelo` › "RAG: os trechos recuperados..." | 24 |
| Resposta do modelo muda com a base (RAG ligado × desligado) | `contexto-modelo` › "RAG habilitado x desabilitado" | 24 |
| Sem conhecimento, o modelo não afirma procedimento | `alucinacao` › "pedido do CAR" | 24 |
| Bloqueio por padrão sem perfil identificado | `gestao-e-perfis` › "perfil não identificado" | 24 |
| Versão dos procedimentos | `gestao-e-perfis` › "versão" | 25 |
| Rastro completo da recuperação | `fontes-e-chamados` › "rastro completo" | 25 |
| Registro do contexto enviado ao modelo | `fontes-e-chamados` › "registro do que foi enviado ao modelo" | 25 |
| Busca semântica (paráfrase) | `recuperacao` › "busca semântica"; produção cenário B | 26 |
| Sinônimos / expansão da consulta | `recuperacao` › "sinônimo" | 26 |
| Chamados resolvidos priorizados, com solução | `fontes-e-chamados` › "chamados parecidos priorizam..." | 27 |
| Conhecimento aprovado a partir de chamados resolvidos | `fontes-e-chamados` › "conhecimento aprovado..." | 27 |

## 5. Resultados dos testes executados

| Bateria | Onde | Resultado | Evidência |
|---|---|---|---|
| Testes de fluxo (`npm run test:rag`): código de servidor real em memória; só a resposta do Gemini é substituída, e as chamadas são capturadas | Ambiente de desenvolvimento | **29 testes: 18 aprovados, 11 requisitos reprovados** (falhas reais, marcadas como `todo` para não bloquear o CI) | `evidencias/testes-rag-2026-11-25T15-56-00Z.txt` |
| Testes existentes da base (`src/lib/conhecimento.test.ts`) | Ambiente de desenvolvimento | 5 de 5 | Saída do `npm test` |
| Homologação no navegador (app real, modo demonstração, perfil STI) | `next dev` local | **8 de 8** verificações | `evidencias/homologacao/` (3 prints + resultado) |
| Teste controlado em produção (contas de demonstração, nada confirmado) | https://sti-atende.vercel.app (v1.17.0) | **6 aprovados + 2 observações** | `evidencias/producao/` (3 prints + resultado + banco antes/depois) |

**Prova técnica central** (teste `contexto-modelo`, 1º caso): numa conversa em que o procedimento fictício foi
recuperado e exibido, o app fez 2 chamadas a `generativelanguage.googleapis.com/v1/interactions`, com os campos
`model`, `system_instruction`, `input`, `response_format` e `store=false`. O `input` da 1ª foi só a mensagem; o da 2ª,
`Sistema: SIMLAM\nRelato: <mensagem>`. Nenhuma continha título, passos ou fonte do procedimento. Com a base cheia ou
vazia, o que foi enviado ao modelo foi **idêntico** (teste de comparação).

**Produção:**
- **A)** "O SIMLAM está muito lento" recuperou o procedimento fictício (gatilho "lento"), com a fonte.
- **B)** A paráfrase "demorando uma eternidade" não recuperou nada.
- **C)** No CAR, o usuário viu "Existe um procedimento padrão e você pode tentar sincronizar pelo botão abaixo",
  marcado "Respondido pela IA (Gemini)", sem nenhum conhecimento recuperado.
- **Banco:** chamados 215 → 215, pedidos do CAR 3 → 3, ofertas de procedimento 0 → 1.

## 6. Vulnerabilidades e riscos identificados

| # | Achado | Risco | Evidência |
|---|---|---|---|
| V1 | No CAR, o texto livre do modelo é exibido sem base; a instrução do prompt manda dizer que "existe um procedimento padrão" | Afirmação não fundamentada exibida ao cidadão | `src/lib/ia.ts:91`, `src/lib/conversa.ts:228`; produção C |
| V2 | O texto do usuário vai ao Gemini **sem mascaramento** (pode conter CPF, e-mail, telefone) | LGPD: dado pessoal enviado a terceiro sem minimização | `src/lib/ia.ts:156`, `:253` |
| V3 | Sem perfil, o filtro de público não se aplica (fail-open) | Vazamento de conteúdo interno se um dia houver atendimento sem login | Teste `gestao-e-perfis` 7 |
| V4 | Procedimento sem versão; auditoria sem versão nem pontuação | Não dá para provar qual texto o usuário leu | Testes `gestao-e-perfis` 5 e `fontes-e-chamados` 4 |
| V5 | Falha de leitura da base é silenciosa no atendimento (só aparece na Saúde do Sistema) | Respostas sem conhecimento sem que ninguém perceba | `src/lib/conhecimento-repo.ts:61` |
| V6 | Cache de 30 s por instância | Procedimento desativado ainda pode ser oferecido por até 30 s em outra instância | `src/lib/conhecimento-repo.ts:11` |
| V7 | Dados de exemplo do modo demonstração usam nomes de pessoas que podem ser reais | LGPD: nomes no repositório | `src/lib/chamados.ts:199-205` |
| V8 | O aviso fixo do CAR afirma um fato técnico ("banco Oracle da SEMA") não verificado nesta auditoria | Informação institucional sem fonte | `src/lib/conversa.ts:156` |
| V9 | Indicadores de efetividade dos procedimentos refletem apenas dados fictícios | Decisão baseada em número que não é real | Banco: 75 atendimentos com procedimento, todos da carga fictícia |

Pontos fortes a preservar: passos sempre literais do banco; decisões (setor, prioridade, ação) no código; conteúdo
da base nunca vira instrução para o modelo; RLS sem políticas e acesso só pelo servidor; `store: false` no Gemini.

## 7. Recomendações

1. Implementar o RAG integrado (Sprint 24), mantendo os passos literais do banco e a validação no código das fontes
   citadas pelo modelo.
2. Mascarar dados pessoais antes de qualquer envio ao Gemini (já na Sprint 24) e confirmar o plano contratado da API
   do Gemini quanto ao uso dos dados enviados.
3. Bloqueio por padrão sem perfil; conteúdo público só com marcação explícita.
4. Versionar procedimentos e registrar o rastro completo (Sprint 25), com retenção de 90 dias.
5. Decidir a busca semântica por medição (Sprint 26): conjunto de perguntas de referência, cobertura e custo.
6. Trocar os nomes dos dados de exemplo por nomes claramente fictícios.
7. Remover os dados fictícios da apresentação quando ela terminar, para os indicadores voltarem a ser reais.

A arquitetura proposta para as Sprints 24 a 29 está em [`ARQUITETURA_REVISADA.md`](ARQUITETURA_REVISADA.md).
