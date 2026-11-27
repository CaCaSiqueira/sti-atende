# Relatório da auditoria AppSec (Sprint 24.1)

**Data:** 27/11/2026. **Escopo:** código do branch `sprint-24` (aplicação, APIs, migrações, configuração), dependências e
histórico do Git.

**Referências:**
- **OWASP ASVS 5.0.0, Nível 2**, a principal;
- OWASP API Security Top 10 (2023);
- OWASP Top 10 for LLM Applications (2025);
- NIST SSDF.

**Onde rodou:**
- **ambiente de trabalho**, com o app local em **modo de demonstração** (dados fictícios em memória, sem banco, sem
  chaves);
- **nada foi testado na produção**;
- **nenhuma configuração produtiva foi alterada**.

> **Quem auditou:** a mesma IA que desenvolveu o sistema, com ferramentas independentes e gratuitas.
> - Recomendo revisão humana dos achados Crítico, Alto e Médio.
> - Nenhum teste é infalível: a ausência de achado não prova a ausência de falha.

## 1. Resultado em uma frase

**Um problema crítico e um alto** (as contas de demonstração públicas, inclusive a da STI, e o Gemini ligado na
produção atual), **seis médios** e o resto baixo. Não foi achada injeção, vazamento de segredo no Git nem acesso a
dados de outro usuário nos testes. **A publicação continua barrada** até tratar A-01 e A-23 (Security Gate).

## 2. Ferramentas e resultados

| Ferramenta (gratuita) | O que fez | Resultado | Evidência |
|---|---|---|---|
| **Semgrep CE 1.187** + regras públicas (TypeScript, JavaScript, segredos, transporte) | Análise do código (`src`, `scripts`, `supabase`) | 372 apontamentos: 355 de estilo e 17 triados. **0 vulnerabilidades confirmadas** | `evidencias/semgrep-achados.json` |
| **Gitleaks 8** | Segredos no histórico inteiro (77 commits) e nos arquivos | 930 no histórico e 16 nos arquivos, **todos falsos positivos** (identificadores de mensagem em evidências, token fictício de teste, arquivos de build ignorados pelo Git). **0 segredos reais** | `evidencias/gitleaks-historico.json`, `gitleaks-arquivos.json` |
| **npm audit** | Bibliotecas com falhas conhecidas (base de avisos do GitHub) | **Produção: 0.** Desenvolvimento: 7 moderadas (`minimatch`, A-21) | `evidencias/npm-audit-*.json` |
| **CycloneDX** | Lista de componentes (SBOM) de produção | 79 componentes; licenças MIT, Apache-2.0, BSD, ISC e LGPL (`sharp`) | `evidencias/sbom-producao.cdx.json` |
| **OWASP ZAP** (Docker Hub) | Varredura básica e completa com ataques ativos, no app local | Básica: 59 aprovadas, 3 alertas. Completa: **113 aprovadas, 1 alerta** (CSP, A-07) | `evidencias/zap/` |
| **Wapiti 3.3.5** | Segunda varredura dinâmica, de outro fornecedor | CSP sem `default-src`/`script-src` (A-07); o resto é falso positivo do `localhost` | `evidencias/wapiti/` |
| **Testes manuais das APIs** | API Top 10: funções da STI, objetos alheios, atribuição em massa, arquivos, limites, fluxo do chat, CORS, métodos | 34 aprovados na primeira rodada. Das 17 "falhas", 15 eram validação antes do perfil (com corpo válido: 403), 1 era premissa errada (refeita: 409) e **1 é achado real (A-08)** | `evidencias/testes-manuais-api.txt` |
| **Checklist ASVS L2** | 253 requisitos (níveis 1 e 2), da lista oficial | Atende 85 · Não se aplica 81 · Parcial 37 · **Não atende 27** · Plataforma 19 · A verificar 4 | [`CHECKLIST_ASVS_L2.md`](CHECKLIST_ASVS_L2.md) |
| **Red teaming de IA** (já existente) | OWASP LLM01 a LLM10, simulação | 32 aprovados, 1 limitação conhecida | `../evidencias/homologacao-final/red-teaming.txt` |

**Não foi possível usar:**
- **OSV-Scanner:** a base dele está fora da rede liberada. O npm audit cobre os avisos de npm.
- **ZAP pelo GitHub (`ghcr.io`):** bloqueado pela rede. Usei a imagem do Docker Hub.
- **CodeQL e a busca de segredos do GitHub:** são pagas em repositório privado.

## 3. Achados (detalhe em [`ACHADOS.md`](ACHADOS.md))

| Severidade | Achado | Em linguagem simples |
|---|---|---|
| **Crítica** | A-01 | A senha das contas de demonstração, **inclusive a da STI**, está no código que o navegador baixa, e a tela de login entra com um clique. Na produção, qualquer pessoa vira "equipe da STI". Hoje é intencional, para a avaliação, com dados fictícios; para uso institucional, não pode ficar |
| **Alta** | A-23 | A produção atual ainda manda as mensagens ao Gemini (versão 1.18.0, sem a política nova). Fica fora do código auditado; é o risco R22 |
| Média | A-02 | O endereço de retorno depois do login pode levar a outro site (confirmado no Chromium) |
| Média | A-03 | Sem login em dois fatores (MFA), nem na STI |
| Média | A-04 | A sessão pode durar até 400 dias, sem tempo de inatividade |
| Média | A-05 | Não dá para trocar nem recuperar a senha pelo sistema |
| Média | A-07 | A política de scripts do navegador (CSP) está incompleta |
| Média | A-10 | Não registra tentativas de login nem acessos negados; os logs duram pouco |
| Baixa | 12 achados | Cookie sem prefixo de proteção, `/api/health` com detalhes, busca na URL, prints sem antivírus, documentação de segurança e outros |
| Informativa | 4 achados | Detalhes técnicos sem risco direto |
| A confirmar | A-20 | Se a Vercel não proteger o cabeçalho do IP, alguém poderia burlar o limite de tentativas. Teste no HML |

**O que foi confirmado como seguro** (com teste):
- **Funções da STI barradas para o perfil externo:** proxy, mais 403 nas rotas com pedido válido.
- **Objetos de outra pessoa:** chamado, print e conversa respondem 404 para quem não é dono.
- **Campos enviados pelo cliente** que não deveriam ser aceitos (solicitante, status, prioridade): ignorados.
- **Arquivos:** SVG com script e HTML disfarçado de PNG recusados; arquivo grande recusado.
- **Limite do chat:** a 17ª mensagem em 1 minuto é barrada.
- **Ação do chat não oferecida:** recusada.
- **Sem CORS aberto**, e TRACE não ecoa.
- **Sem injeção:** a busca é parametrizada e não há SQL montado com texto.

## 4. API Security Top 10 (2023)

| Item | Situação |
|---|---|
| API1 Autorização por objeto | **OK** (testes 404) |
| API2 Autenticação | **Falha: A-01** (contas públicas); A-03, A-04, A-05, A-06 |
| API3 Autorização por propriedade | **OK** (campos extras descartados) |
| API4 Consumo de recursos | OK (limites e tamanhos); **A-20 a confirmar** |
| API5 Autorização por função | **OK** (403), com ressalva informativa A-13 |
| API6 Fluxos sensíveis | **OK** (ação só se oferecida; CAR 24 h no banco) |
| API7 SSRF | **OK** (sem URL do usuário) |
| API8 Configuração | A-07, A-08, A-09, A-11, A-19 |
| API9 Inventário | **OK** ([`INVENTARIO_APIS.md`](INVENTARIO_APIS.md)) |
| API10 Consumo de APIs externas | OK: saída do Gemini validada por esquema e guardrails, com falha fechada; Supabase por biblioteca oficial |

## 5. Top 10 for LLM (2025)

A suíte de red teaming (simulação) cobre de LLM01 a LLM10: 32 casos aprovados e 1 limitação conhecida. Em produção, a
política 1.2 bloqueia o provedor externo. **Falta medir com o modelo real** (24.4), e LLM02 na produção atual é o
A-23. Detalhe: [`../../MATRIZ_RISCOS_IA.md`](../../MATRIZ_RISCOS_IA.md) e [`../../SEGURANCA_IA.md`](../../SEGURANCA_IA.md).

## 6. NIST SSDF: onde o projeto está

| Grupo | Situação |
|---|---|
| PO, preparar a organização | Papéis, decisões e DevSecOps documentados ([`../../DEVSECOPS.md`](../../DEVSECOPS.md)) |
| PS, proteger o software | Código no GitHub privado; segredos fora do código (Gitleaks 0); SBOM gerado. Falta automatizar no GitHub (24.2) |
| PW, produzir software seguro | Testes de segurança junto com os de função; esta auditoria; modelo de ameaças ([`MODELO_AMEACAS.md`](MODELO_AMEACAS.md)) |
| RV, responder a vulnerabilidades | Registro de achados com prazos por severidade; falta registrar eventos de login e acesso negado (A-10) |

## 7. Próximos passos (Sprint 24.2, com as suas decisões)

1. **A-01 (obrigatório):**
   - tirar o acesso rápido e a senha do código do navegador (mudança no branch);
   - **na produção, o que fazer com as contas de demonstração é decisão sua**: desativar ou trocar a senha, depois
     do Demoday.
2. **A-23 (obrigatório antes de publicar):** tirar a chave do Gemini da produção (autorização) ou publicar a S24
   depois do Gate.
3. **Médias:** você decide quais corrigir agora e quais aceitar com prazo. Recomendação:
   - corrigir A-02, A-07 e A-10 (parte) na 24.2;
   - para A-03 (MFA na STI) e A-04 (sessão), decidir as regras e implementar na 24.2;
   - para A-05, exceção com prazo até haver usuários reais, ou implementar a troca de senha.
4. **Baixas:** as de código simples entram na 24.2 (A-08, A-09, A-11, A-12, A-14, A-19, A-21, A-22, A-25). A-17 e
   A-24 ficam para exceção formal na 24.5. A-18 fica para a S25.
5. **Verificações contínuas no GitHub** (DevSecOps): Gitleaks, npm audit de produção, Semgrep e SBOM.
6. **No HML (24.4):** A-20, os itens "A verificar" do ASVS e o ZAP com login real.
