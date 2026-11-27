# Proposta de pull request: Sprint 24 (não aberto)

**Situação em 27/11/2026:** preparada. Homologação final em andamento: [`homologacao/`](homologacao/) (checklist em
[`homologacao/CHECKLIST_PUBLICACAO.md`](homologacao/CHECKLIST_PUBLICACAO.md)).
- O PR será aberto **como rascunho, depois do Demoday**, conforme a autorização de 26/11. Antes de abrir, conferir que a
  `main` remota está contida no branch (`git merge-base --is-ancestor origin/main HEAD`).
- **Merge, publicação, migração em produção e mudança de configuração produtiva:** só com autorização expressa.
- **Antes de pedir o merge,** falta a homologação com modelo real (§1).
- **Desde 27/11, também a auditoria AppSec e o Security Gate** (Sprints 24.1 a 24.5,
  [`PLANO_SPRINTS_24_1_A_24_5.md`](PLANO_SPRINTS_24_1_A_24_5.md)): nenhuma vulnerabilidade crítica ou alta confirmada
  em aberto.

**De** `sprint-24` **para** `main`. **Título:** `feat: Sprint 24 com RAG fundamentado, AI Gateway e AI Guardrails`

> **Atenção às prévias da Vercel:**
> - cada envio do branch já gera uma prévia automática (vista nos status do GitHub), e o PR gera outra;
> - prévia não é produção, mas pode usar as mesmas chaves e o mesmo banco, conforme a configuração da Vercel;
> - o código trata toda implantação na Vercel sem `IA_AMBIENTE` como produção (política conservadora);
> - **recomendação** (depende de autorização, porque é configuração da Vercel): conferir as variáveis do ambiente
>   "Preview" e manter as prévias protegidas por login da Vercel.

## 1. O que precisa estar pronto antes de pedir o merge

| Item | Situação | Onde |
|---|---|---|
| Homologação com modelo real | **Pendente**: aguarda a chave de teste. Roteiro pronto e ensaiado | `IMPACTO_E_EVIDENCIAS.md`, etapa 9 |
| Revisão da migração | **Feita**: correções aplicadas e testadas no banco local; diagnóstico de produção só de leitura | [`REVISAO_MIGRACAO.md`](REVISAO_MIGRACAO.md) |
| Tratamento das falhas de segurança | **Feito**: política 1.1, proteção da base, mascaramento ampliado, bloqueio emergencial validado, prévias como produção | Etapas 8, 10 e 11 |
| Matriz de riscos | **Feita** | [`../MATRIZ_RISCOS_IA.md`](../MATRIZ_RISCOS_IA.md) |
| Evidências dos testes | **Atualizadas** | [`evidencias/`](evidencias/) |
| Aprovação institucional da política | **Pendente**: autoridade da STI, ouvido o Encarregado de Dados | `AI_GUARDRAILS.md` §3 |

## 2. Plano de publicação revisado (cada passo com autorização)

1. **Backup:** conferir o backup no painel do Supabase e guardar, fora do GitHub, a cópia dos 3 procedimentos e dos
   parâmetros (`REVISAO_MIGRACAO.md` §3).
2. **Migrações** (`20261126120000_sprint24.sql` e, em seguida, `20261127120000_sprint24_2.sql`): ok do SQL e
   aplicação (`apply_migration`). Conferir:
   - tabelas, RLS e avisos de segurança;
   - os 3 procedimentos em versão 2;
   - o parâmetro do bloqueio;
   - a auditoria aceitando `chamada_ia`.
3. **Configuração da Vercel** (ambiente de produção):
   - `IA_CONTAS_DEMONSTRACAO` = ids das 3 contas de demonstração;
   - `IA_AMBIENTE` vazio ou `producao`;
   - `GEMINI_API_KEY`: na política 1.2, produção não chama o Gemini para nenhuma conta. **Recomendado tirar a chave da
     produção** (menos superfície); a decisão é dela;
   - **não** definir `IA_PROVEDOR`, `OLLAMA_*` nem `IA_OLLAMA_PRODUCAO_AUTORIZADO`;
   - Sprint 24.2: `CRON_SECRET` (32+ caracteres); no Supabase, ligar o MFA por TOTP, mínimo de senha 8 e cadastro
     aberto desligado. Decidir as contas de demonstração (A-01).
4. **Merge do PR.** A Vercel publica.
5. **Conferência em produção, sem abrir chamados:**
   - `/api/health` com a versão nova;
   - conta real e conta de demonstração: atendimento sem IA externa (política 1.2: regras e procedimento literal,
     com fonte e versão);
   - cartão "Segurança da IA": ligar o bloqueio, conferir, desligar;
   - eventos, rastros e auditoria no banco, com consultas só de leitura.
6. **Tag** pelo Codespaces.

## 3. Checklist de segurança (conferir antes do merge)

- [ ] Homologação com modelo real feita, sem risco crítico aberto.
- [ ] Testes verdes no GitHub: unidade, fluxo, red teaming, banco, tipos, lint e build.
- [ ] Só `src/lib/ia/provedores/gemini.ts` importa o SDK do Google (teste automático).
- [ ] Política conservadora é a única; em produção, conta real não chama o provedor externo (teste).
- [ ] Bloqueio emergencial validado: as 4 tarefas, chamadas simultâneas, chamada em andamento, banco fora do ar
      (testes).
- [ ] Nenhuma chave no código, nos commits, nas evidências ou nos registros (`.env*` no `.gitignore`; busca por
      padrões de chave).
- [ ] Migração revisada (`REVISAO_MIGRACAO.md`) e backup conferido.
- [ ] Variáveis da Vercel conferidas, e as prévias também.
- [ ] Ambiente do Demoday preservado: dados fictícios intactos; remoção só com o plano pós-Demoday autorizado.

## 4. Plano de rollback (do menos ao mais invasivo)

1. **Ligar o bloqueio emergencial** (tela "Segurança da IA" ou `IA_BLOQUEIO_EMERGENCIAL=sim`). Para toda a IA; o
   atendimento continua.
2. **Desligar só a resposta fundamentada:** `RAG_GERACAO=desligado`. Procedimento literal; os guardrails continuam.
3. **Voltar o código** para a v1.18.0 pela Vercel (implantação anterior).
   - **Antes, tirar a chave do Gemini** ou manter o bloqueio por variável: a v1.18.0 envia o texto sem mascaramento.
   - O banco migrado é compatível com a v1.18.0 (teste das sprints anteriores sobre o banco migrado).
4. **Último caso:** [`reversao_banco_sprint24.sql`](reversao_banco_sprint24.sql). Apaga os registros novos; mantém o
   conteúdo dos procedimentos.

## 5. Pendências e riscos residuais

- **Antes do merge:**
  - homologação com modelo real (risco R21, aberto);
  - calibração do limiar de consistência (R07);
  - aprovação institucional da política (R17).
- **Riscos residuais:** ver a matriz (`MATRIZ_RISCOS_IA.md`). Destaques:
  - nome incomum sem pista não é mascarado;
  - até 3 s de propagação do bloqueio, e o que já foi enviado não volta;
  - prévias da Vercel;
  - termos da camada gratuita do Gemini;
  - detecção de "texto possivelmente real" feita por padrões.
- **Depois do Demoday:** plano de remoção controlada dos dados fictícios (para autorização).

## Descrição proposta para o PR (rascunho)

Sprint 24: RAG fundamentado, AI Gateway e AI Guardrails (política 1.2: em produção, o Gemini fica bloqueado para
todas as contas). Toda chamada de IA passa pelo Gateway:
- política conservadora única;
- bloqueio emergencial;
- mascaramento;
- validação da saída;
- falha fechada.

**Recuperação e base:**
- autorização antes da pontuação;
- procedimento suspeito suspenso;
- versões gravadas pelo banco.

**Registros:**
- eventos e rastros sem texto, com retenção, agregados e auditoria administrativa.

**Exige** a migração `20261126120000_sprint24.sql`, aplicada antes do código. **Não publica sozinho:** o merge e a
publicação dependem de autorização. Testes, evidências e riscos: `docs/sprint-24/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
