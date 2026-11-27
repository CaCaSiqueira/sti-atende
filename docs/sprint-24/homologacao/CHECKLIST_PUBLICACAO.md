# Checklist de publicação da Sprint 24

**Nada aqui está autorizado.** Merge, publicação, migração em produção e mudança de configuração produtiva dependem
de autorização expressa da responsável. O plano detalhado, o rollback e a descrição do PR estão em
[`../PROPOSTA_PR.md`](../PROPOSTA_PR.md). Este checklist junta o que a homologação final acrescentou.

## 0. Security Gate (Sprint 24.5), obrigatório

- [ ] Todos os critérios do Security Gate cumpridos
      ([`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md) §5.5). Entre eles:
  - zero vulnerabilidades críticas ou altas confirmadas em aberto;
  - nenhum segredo no histórico;
  - bibliotecas de produção sem falha alta ou crítica;
  - ASVS L2 atendido ou com exceção formal;
  - SBOM gerado.

## A. Homologação (antes de pedir o merge)

- [ ] Critérios de aceite validados pela responsável ([`PLANO_HOMOLOGACAO.md`](PLANO_HOMOLOGACAO.md) §3).
- [ ] Rodada com modelo real feita no HML, com relatório e comparativo preenchidos.
- [ ] UAT dos três perfis executado por pessoas, com a aprovação de cada cenário.
- [ ] Nenhuma falha **crítica** ou **alta** aberta; as médias, com plano.
- [ ] Riscos R21 e R22 tratados ([`../../MATRIZ_RISCOS_IA.md`](../../MATRIZ_RISCOS_IA.md)).
- [ ] Política 1.2 aprovada pela responsável (técnica) e encaminhada à autoridade da STI, ouvido o Encarregado de Dados.
- [ ] Termo de aceite assinado ([`TERMO_ACEITE.md`](TERMO_ACEITE.md)).

## B. Segurança e configuração

- [ ] Testes verdes no GitHub: unidade, fluxo, red teaming, banco, tipos, lint e build.
- [ ] Só `src/lib/ia/provedores/gemini.ts` importa o SDK do Google (teste automático).
- [x] Busca por padrões de chave no branch (27/11: só os 2 valores fictícios do teste de mascaramento):
  - comando: `git grep -nE "AIza[0-9A-Za-z_-]{20,}|sb_secret_[0-9A-Za-z]{6,}|eyJhbGciOi[0-9A-Za-z_-]{20,}" -- . ':!package-lock.json'`;
  - esperado: só os exemplos fictícios de `src/lib/guardrails/mascaramento.test.ts`. Repetir antes do merge.
- [ ] Prévias da Vercel: chaves de produção só em "Production"; Vercel Authentication ligado; sem link de acesso sem
      login ([`VERIFICACAO_PREVIAS_VERCEL.md`](VERIFICACAO_PREVIAS_VERCEL.md) §3).
- [ ] **Produção, antes da publicação:** decidir sobre a chave do Gemini. Na 1.2, produção não chama o Gemini, então
      a chave pode ser retirada da produção sem perda (recomendado: menos superfície).
- [ ] `IA_AMBIENTE` vazio ou `producao` na produção; **nunca** `homologacao`.
- [ ] Chave de homologação **diferente** da de produção, num projeto sem faturamento.
- [ ] Ambiente do Demoday preservado: dados fictícios intactos; remoção só com o plano pós-Demoday autorizado.
- [ ] **Sprint 24.2, configuração da produção** (cada item com autorização):
  - **A-01:** contas de demonstração da produção desativadas ou com senha nova (fora do GitHub). A senha antiga
    continua pública no histórico do repositório;
  - Supabase de produção: MFA por TOTP ligado, mínimo de senha 8 e cadastro aberto desligado;
  - Vercel (produção): `CRON_SECRET` (32+ caracteres);
  - comunicar: depois de publicar, **todos entram de novo** (o cookie mudou de nome), e a STI configura o MFA no
    primeiro acesso.

## C. Banco

- [ ] Backup conferido no painel do Supabase e cópia dos procedimentos e parâmetros fora do GitHub
      ([`../REVISAO_MIGRACAO.md`](../REVISAO_MIGRACAO.md) §3).
- [ ] SQL das migrações `20261126120000_sprint24.sql` e `20261127120000_sprint24_2.sql` apresentado e aprovado;
      aplicado **antes** do código.
- [ ] Conferidos depois da aplicação: tabelas, RLS, avisos de segurança, versões dos procedimentos, parâmetro do
      bloqueio e auditoria aceitando `chamada_ia`.
- [ ] **Nunca** rodar `scripts/homologacao/base-sintetica.sql` na produção (o script tem trava, mas a regra vale
      igual).

## D. Depois da publicação (sem abrir chamados de verdade)

- [ ] `/api/health` com a versão nova.
- [ ] Conta real e conta de demonstração: atendimento **sem** o selo de IA (política 1.2) e procedimento literal com
      fonte e versão.
- [ ] Cartão "Segurança da IA": ligar o bloqueio, conferir, desligar.
- [ ] Eventos (`OPE-EXTERNO:producao_aguarda_validacao_institucional`), rastros e auditoria no banco, com consultas
      só de leitura.
- [ ] Tag pelo Codespaces.

## E. Reversão (resumo; detalhes no PR)

1. Ligar o bloqueio emergencial.
2. `RAG_GERACAO=desligado`.
3. Voltar o código pela Vercel. **Antes, tirar a chave do Gemini**: a v1.18.0 envia o texto sem a política.
4. Último caso: `../reversao_banco_sprint24.sql`.
