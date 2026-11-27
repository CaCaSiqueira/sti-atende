# Auditoria AppSec da Sprint 24 (Sprint 24.1)

Plano: [`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md). Início autorizado em 27/11/2026.

| Documento | O quê |
|---|---|
| [`RELATORIO_APPSEC.md`](RELATORIO_APPSEC.md) | Relatório em linguagem simples, com resultado, ferramentas e próximos passos |
| [`ACHADOS.md`](ACHADOS.md) | Registro de vulnerabilidades: 25 achados, com severidade, evidência e tratamento |
| [`CHECKLIST_ASVS_L2.md`](CHECKLIST_ASVS_L2.md) | Os 253 requisitos do ASVS 5.0 níveis 1 e 2, um a um (gerado por `scripts/appsec/avaliacao_asvs.py`) |
| [`INVENTARIO_APIS.md`](INVENTARIO_APIS.md) | As 29 rotas: quem acessa, validação, limites e dados |
| [`MODELO_AMEACAS.md`](MODELO_AMEACAS.md) | Fluxo de dados e STRIDE |
| [`evidencias/`](evidencias/) | Saídas das ferramentas: Semgrep, Gitleaks (redigido), npm audit, SBOM, ZAP, Wapiti, testes manuais, lista oficial do ASVS |

**Como repetir:**
1. Subir o app local em modo de demonstração:
   - `npm run build`;
   - `PERFIL_LOCAL=externo next start -p 4801`;
   - `PERFIL_LOCAL=sti next start -p 4802`.
2. Rodar as ferramentas da seção 2 do relatório.
3. Gerar o checklist: `python3 scripts/appsec/avaliacao_asvs.py`.

As ferramentas ficam fora do aplicativo: Semgrep e Wapiti num ambiente Python, Gitleaks por `go install`, ZAP pelo
Docker.
