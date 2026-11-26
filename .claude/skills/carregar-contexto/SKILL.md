---
name: carregar-contexto
description: Carrega a memória compartilhada do projeto STI Atende (SEMA-MT), só lendo o repositório, e resume em português simples onde o projeto está, com a versão em produção, a sprint em andamento, as decisões vigentes, as pendências e o que depende de autorização da responsável. Use no começo de qualquer sessão de trabalho no STI Atende e sempre que alguém perguntar "onde paramos?", "qual o estado do projeto?", "o que falta da sprint?", "carregue o contexto" ou pedir para retomar, planejar ou continuar uma sprint, mesmo sem dizer a palavra "contexto". Não altera nada.
---

# Carregar contexto (só leitura)

Cada sessão começa sem memória. A memória do STI Atende está **no repositório**, e o GitHub é a fonte única de
verdade. Esta skill reconstrói o estado a partir desses arquivos e entrega um resumo curto, para a responsável (que não é
da área técnica) e para quem vai trabalhar em seguida.

## Limite: só leitura

Não edite arquivos e não faça commit, push, merge, pull request, deploy, tag, migração nem escrita em banco. O objetivo é
entender o projeto sem mudar nada. Se algo estiver desatualizado ou errado, aponte no resumo como sugestão e indique a
skill `/atualizar-contexto`: corrigir é outra decisão, que pede o ok dela.

Comandos que só leem são bem-vindos: `git status`, `git log`, `git branch`, `git diff --stat` e leitura de arquivos.
`git fetch` atualiza só as referências do remoto, sem mudar arquivos, e pode ser usado para comparar com a `main`.
Também vale um `GET` na API pública de saúde, se a rede permitir.

## Passos

1. **Git:**
   - branch atual;
   - mudanças não salvas (`git status --short`);
   - últimos commits (`git log --oneline -10`);
   - diferença para a `main` remota (`git fetch origin --quiet` e depois
     `git rev-list --left-right --count origin/main...HEAD`).
2. **Regras e estado:** `CLAUDE.md`. Dê atenção a duas seções:
   - §1, regras de trabalho combinadas com a responsável;
   - §9, estado e próximos passos.
3. **Decisões:** `docs/decisoes/REGISTRO_DE_DECISOES.md`. As entradas mais novas ficam no topo; uma decisão
   substituída fica marcada como tal.
4. **Plano de Entrega:** `src/lib/sprints.ts`, com os status das sprints. Veja também a tabela "Sprints" do
   `README.md`.
5. **Mudanças ainda não publicadas:** a seção "[Não publicado]" do `CHANGELOG.md` e a última versão lançada.
6. **Sprint em andamento:** descubra o número N pelo nome do branch (`sprint-N`) ou pelo status `em_andamento`. Leia
   `docs/sprint-N/` quando existir, principalmente o plano e `IMPACTO_E_EVIDENCIAS.md`.
7. **Produção (opcional):** `curl -s https://sti-atende.vercel.app/api/health`, para ler o campo `versao`. Se não der
   para acessar, diga que a versão em produção não foi conferida e use a do CHANGELOG.

Leia só o que precisa para responder. Arquivos grandes, como o README, podem ser consultados por trecho.

## Formato do resumo

Use este modelo, em português do Brasil, frases curtas e sem jargão. Com até cerca de 40 linhas, a leitura é rápida.

```
# Estado do STI Atende em <data>

**Em uma frase:** <onde o projeto está agora>

## Onde estamos
- Produção: <versão> (<conferida em /api/health | não conferida: fonte usada>)
- Branch: <nome>; <n> commits à frente da main e <n> atrás; <mudanças não salvas: sim/não>
- Sprint em andamento: <N e título>, situação: <planejada | em execução | implementada no branch | publicada>

## Decisões que valem para o trabalho de agora
- <decisão, com a data>

## O que depende da responsável
- <autorização ou decisão pendente, e por quê>

## Cuidados
- <restrições em vigor: produção, main, Demoday, dados reais, IA externa…>

## Próximo passo recomendado
<uma recomendação, com o motivo>

## O que foi lido
<lista curta dos arquivos e comandos>; não conferido: <o que ficou de fora>
```

Separe o que foi **conferido** do que foi **presumido**. A responsável pediu que nada seja apresentado como resultado
sem evidência, e um resumo confiável vale mais que um resumo completo.
