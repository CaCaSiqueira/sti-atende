# DevSecOps no STI Atende

**Desde 27/11/2026** (decisão da responsável, ao criar as Sprints 24.1 a 24.5): a segurança é verificada **em toda
sprint**, não só no fim. Base: **NIST SSDF (SP 800-218 v1.1)**, com o **OWASP ASVS 5.0 Nível 2** como referência de
requisitos, mais o OWASP API Security Top 10 e o OWASP Top 10 for LLM Applications.

> **Situação:** em vigor. Desde a Sprint 24.2, o GitHub roda também a etapa "Segurança" a cada envio (primeira
> execução verde em 27/11/2026). **Nenhum controle é infalível.**

## 1. Em toda sprint (Definition of Done de segurança)

| Fase | O que se faz | SSDF |
|---|---|---|
| **Planejar** | No plano da sprint: o que muda na superfície de ataque, uma análise de ameaças curta e os capítulos do ASVS afetados | PO.1, PW.1 |
| **Desenvolver** | Requisito de segurança vira teste automatizado junto com o de função. Módulos `server-only`, entrada validada (zod), autorização no servidor, nada de segredo no código | PW.5, PW.6 |
| **Verificar** | GitHub barra o envio (ver §2). Checklist do ASVS dos capítulos tocados. Red teaming da IA quando a IA muda | PW.7, PW.8 |
| **Publicar** | **Security Gate** antes de toda publicação (critérios da Sprint 24.5, adaptados ao tamanho da mudança). SBOM da versão | PS.3, PW.9 |
| **Operar** | Eventos de segurança e bloqueio emergencial da IA; avisos do Supabase; alertas do Dependabot | RV.1 |
| **Responder** | Vulnerabilidade achada depois de publicar: registrar, classificar, tratar no prazo da severidade e escrever um teste que impede a volta | RV.2, RV.3 |

## 2. Verificações automáticas no GitHub

| Verificação | Ferramenta | Barra o envio quando | Situação |
|---|---|---|---|
| Testes, tipos, lint, build | Node, tsc, ESLint, Next | Qualquer falha | ✅ Já existe |
| Red teaming da IA | `npm run test:seguranca` | Qualquer falha | ✅ Já existe |
| Banco (migrações, RLS, revokes) | `npm run test:banco` | Qualquer falha | ✅ Já existe |
| Segredos no código e no histórico | Gitleaks 8.30.1 (`.gitleaks.toml` com os falsos positivos triados) | Qualquer segredo | ✅ Sprint 24.2 |
| Bibliotecas de produção | `npm audit --omit=dev --audit-level=high` (o OSV-Scanner não alcança a base dele daqui) | Falha alta ou crítica | ✅ Sprint 24.2 |
| Análise do código | Semgrep CE 1.187 com as regras públicas (TypeScript, JavaScript, segredos) | Achado de severidade alta | ✅ Sprint 24.2 |
| SBOM | CycloneDX | Não barra: gera o arquivo (artefato `sbom-cyclonedx`) | ✅ Sprint 24.2 |
| Produção no ar (a cada 6 h) | `curl` na página pública de saúde (`producao-no-ar.yml`) | Não barra envio: falha e avisa por e-mail se a produção não responder 200; mantém o banco ativo | ✅ 16/12/2026 |
| Teste do app rodando | OWASP ZAP e Wapiti, contra o app local | — | Manual a cada sprint de segurança (no GitHub, fica para avaliar o tempo de execução) |

O repositório é privado: CodeQL e a busca de segredos do GitHub são pagas, por isso usamos Semgrep e Gitleaks. Os
alertas do Dependabot são gratuitos e dependem de a responsável ligá-los.

## 3. Prazos por severidade (também depois de publicar)

| Severidade | Antes de publicar | Já em produção |
|---|---|---|
| Crítica | Bloqueia a publicação | Avisar a responsável na hora; conter (bloqueio emergencial, desligar a função ou voltar a versão, **com autorização**); corrigir na hora |
| Alta | Bloqueia a publicação | Corrigir na sprint corrente |
| Média | Corrigir ou aceitar com prazo (decisão dela) | Igual |
| Baixa | Lista de pendências | Igual |

## 4. Registros

- **Vulnerabilidades:** registro na pasta da sprint (`docs/sprint-N/appsec/`), com o achado, a severidade, a
  evidência, o tratamento e a decisão. Nenhum achado é apagado.
- **Decisões:** [`decisoes/REGISTRO_DE_DECISOES.md`](decisoes/REGISTRO_DE_DECISOES.md).
- **Riscos da IA:** [`MATRIZ_RISCOS_IA.md`](MATRIZ_RISCOS_IA.md).
- **Histórico da segurança da aplicação:** [`revisao-seguranca.md`](revisao-seguranca.md) (Sprint 21) e
  [`sprint-24/PLANO_SPRINTS_24_1_A_24_5.md`](sprint-24/PLANO_SPRINTS_24_1_A_24_5.md).
