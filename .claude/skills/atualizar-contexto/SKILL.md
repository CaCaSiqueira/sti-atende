---
name: atualizar-contexto
description: Atualiza a memória compartilhada do STI Atende (SEMA-MT) no próprio repositório. Cobre CLAUDE.md §9, o registro de decisões, o Plano de Entrega em src/lib/sprints.ts, o README, o CHANGELOG e o impacto e as evidências da sprint, depois de uma decisão da responsável, do fim de uma etapa ou do fim de uma sprint. Use sempre que alguém disser "registre essa decisão", "anote no registro", "atualize a memória/o contexto/o CLAUDE.md", "feche a etapa" ou "documente o que foi feito", e também quando uma decisão de negócio nova for tomada na conversa, mesmo sem pedido explícito. Não faz push, merge, deploy nem nada destrutivo sem autorização expressa.
---

# Atualizar contexto (memória compartilhada)

O repositório no GitHub é a fonte única de verdade do STI Atende. Quem trabalhar depois, seja outra sessão, outra
pessoa ou a própria responsável, só sabe o que estiver escrito ali. Esta skill registra decisões e estado **no lugar
certo, sem duplicar e sem perder histórico**.

## Limites (por que existem)

- **Sem operações destrutivas, merge, push, pull request, deploy, tag ou migração sem autorização expressa da
  responsável.** Essas ações publicam ou mudam o que outras pessoas usam. Atualizar a memória não autoriza nenhuma
  delas.
- **Commit:**
  - só no branch da sprint (`sprint-N`), **nunca na `main`** (decisão de 26/11/2026);
  - só se a sessão já estiver autorizada a commitar nesse branch;
  - na dúvida, deixe as mudanças prontas, mostre o resumo e pergunte.
- **Não apague histórico.** Decisão substituída fica no registro, marcada como substituída, com a data. Alterar
  documento é acrescentar ou ajustar; nunca reescrever o passado.
- **Não presuma decisão de negócio** (regra 11 do CLAUDE.md). Registre só o que a responsável disse, com a data. Se
  faltar algo, pergunte antes de escrever.
- **Privacidade:** nada de nome, e-mail, dado pessoal, senha, token ou chave nos arquivos.
- **Banco e produção:** registrar "a retenção passa a 180 dias" não muda o parâmetro no banco. Mudança em produção é
  outra tarefa: mostre o SQL e espere o ok.

## Onde cada coisa vai

| O que aconteceu | Onde registrar |
|---|---|
| Decisão de negócio ou de arquitetura | `docs/decisoes/REGISTRO_DE_DECISOES.md`: entrada nova **no topo**, com a data, o que foi decidido e o que muda |
| Estado do projeto e regras permanentes para quem trabalha no código | `CLAUDE.md` §9: poucas linhas, apontando para o documento em vez de copiar |
| Situação de uma sprint | `src/lib/sprints.ts` (status e entrega) e a tabela "Sprints" do `README.md` |
| Mudança de comportamento ainda não publicada | `CHANGELOG.md`, em "[Não publicado]", citando a migração exigida |
| Fim de uma etapa | `docs/sprint-N/IMPACTO_E_EVIDENCIAS.md`: impacto (escrito antes) e evidências (depois), dizendo o tipo de teste (simulação, integração, modelo real ou produção) e o que **não** foi conferido |
| Plano da sprint mudou | `docs/sprint-N/PLANO_SPRINT_N.md`: histórico de versões no topo |

Se a informação já existe num documento, atualize esse documento e aponte para ele. Duas cópias que divergem são piores
que nenhuma.

## Passos

1. **Entenda o estado atual:** branch, último commit, `CLAUDE.md` §9 e as entradas mais novas do registro de
   decisões. A skill `/carregar-contexto` faz isso.
2. **Liste o que mudou** desde a última atualização: decisões com data, etapas concluídas e pendências novas ou
   resolvidas.
3. **Edite o mínimo necessário**, seguindo a tabela acima. Escreva em português do Brasil, frases curtas, sem jargão.
4. **Confira antes de terminar:**
   - os links relativos apontam para arquivos que existem;
   - se mexeu em `src/lib/sprints.ts`, rode `npm test` e `npm run lint`;
   - `git diff --stat` mostra só os arquivos esperados.
5. **Informe a responsável:** os arquivos alterados, cada um com uma linha, e o que ainda depende dela. Se não houve
   autorização para commit ou push, diga que as mudanças estão prontas e aguardam o ok.

## Formato do relatório final

```
**Memória atualizada (não publicada).**
- <arquivo>: <o que mudou, em uma linha>

**Depende de você:** <autorizações ou decisões pendentes>
**Não feito:** <commit, push ou outra ação que aguarda autorização>
```
