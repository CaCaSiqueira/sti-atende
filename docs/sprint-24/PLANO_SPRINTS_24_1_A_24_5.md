# Sprints 24.1 a 24.5: auditoria AppSec, tratamento, HML, homologação e Security Gate

**Versão:** 27/11/2026. **Aprovado em 27/11/2026.**
- **24.1 feita no mesmo dia:** resultado em [`appsec/RELATORIO_APPSEC.md`](appsec/RELATORIO_APPSEC.md).
- **24.2 feita no mesmo dia**, com as recomendações: [`appsec/RELATORIO_SPRINT_24_2.md`](appsec/RELATORIO_SPRINT_24_2.md).
  A produção (contas de demonstração e chave do Gemini) depende de autorização.
A Sprint 24.3 já começou com autorização própria: o projeto de homologação no Supabase foi criado em 27/11.
Decisão de origem: [registro de decisões](../decisoes/REGISTRO_DE_DECISOES.md), entrada "Auditoria AppSec obrigatória".

> **Sem produção e sem Sprint 25:** nada aqui altera a produção nem inicia a Sprint 25 sem a sua autorização.
> **Nenhum controle é infalível.** A auditoria é feita pela mesma IA que desenvolveu o sistema, com ferramentas
> independentes. Para os achados críticos, recomendo uma revisão humana (§8).

## 1. O que muda no caminho até a publicação

**Antes:** Sprint 24 (implementação, etapas 0 a 13) → homologação → publicação.

**Agora:**

```
Sprint 24  (implementação, etapas 0 a 13: concluída no branch)
   │
   ├─► 24.1 Auditoria AppSec ──► 24.2 Tratamento ──┐
   │                                               ├─► 24.4 Homologação ──► 24.5 Security Gate,
   └─► 24.3 Ambiente HML (em paralelo, já iniciada)┘      (formal)               aceite e publicação
         └─ testes controlados no HML podem correr em paralelo e não são interrompidos pela auditoria
```

Os documentos da etapa 13 são reaproveitados, sem duplicar:
- [`homologacao/`](homologacao/) vira a base da **24.4**: plano, UAT, rastreabilidade, relatório do modelo real;
- o checklist e o termo de aceite vão para a **24.5**, com o Security Gate (§5.5) incluído.

## 2. Referências

| Referência | Papel | Como entra |
|---|---|---|
| **OWASP ASVS 5.0, Nível 2** | **Principal** | Verificação requisito a requisito: atende, não atende ou não se aplica, sempre com evidência. Uso a versão 5.0.0 (maio de 2025), a mais recente que conheço; confirmo a versão no início da 24.1. Se a SEMA adotar a 4.0.3, o mapeamento é equivalente |
| **OWASP API Security Top 10 (2023)** | Complemento | API1 a API10 aplicados a cada rota de `src/app/api/` |
| **OWASP Top 10 for LLM Applications (2025)** | Complemento | Reaproveita a suíte de red teaming e a matriz de riscos da IA; revisão com o modelo real na 24.4 |
| **NIST SSDF (SP 800-218 v1.1)** | Complemento | Práticas do ciclo de desenvolvimento: preparar a organização (PO), proteger o software (PS), produzir software seguro (PW) e responder a vulnerabilidades (RV). É a base do DevSecOps ([`../DEVSECOPS.md`](../DEVSECOPS.md)) |

**Capítulos do ASVS 5.0 e onde se aplicam no STI Atende** (a confirmar na 24.1):

| Capítulo | Aplicação |
|---|---|
| V1 Codificação e sanitização | Textos do chat, busca, procedimentos, saída do modelo na tela |
| V2 Validação e regras de negócio | zod nas APIs; regras do chamado (confirmação, RP, 24 h do CAR) |
| V3 Segurança do frontend | Cabeçalhos, CSP (pendência da S21), cookies, app instalável |
| V4 API e serviços web | Todas as rotas de `src/app/api/` |
| V5 Arquivos | Prints anexados (bucket privado `prints`) |
| V6 Autenticação | Supabase Auth: senha, senhas vazadas, cadastro aberto (pendências da S21) |
| V7 Sessão | Duração de até 400 dias (pendência da S21), cookie `httpOnly`, saída |
| V8 Autorização | Perfis, rotas só da STI, dono da conversa, ações oferecidas, RLS |
| V9 Tokens autocontidos | Tokens do Supabase (validação no servidor) |
| V10 OAuth e OIDC | Provavelmente não se aplica (sem login social) |
| V11 Criptografia | Só a do Supabase e da Vercel (sem criptografia própria) |
| V12 Comunicação segura | HTTPS, chamadas ao Gemini e ao Supabase |
| V13 Configuração | Vercel (variáveis, prévias), Supabase (avisos de segurança), segredos |
| V14 Proteção de dados | Mascaramento, registros sem texto, retenção, dados fictícios × reais |
| V15 Codificação segura e arquitetura | Dependências, SBOM, módulos `server-only` |
| V16 Registros e erros | Auditoria, eventos de segurança, mensagens de erro sem detalhes internos |
| V17 WebRTC | Não se aplica |

## 3. Ferramentas (gratuitas e independentes)

| Ferramenta | Para quê | Licença | Onde roda |
|---|---|---|---|
| **Semgrep Community Edition** | Análise do código (SAST), com regras para OWASP, TypeScript, React e Next.js | Livre (LGPL) | Ambiente de trabalho e GitHub |
| **npm audit** e **OSV-Scanner** (Google) | Falhas conhecidas nas bibliotecas (SCA) | Grátis; Apache-2.0 | Ambiente de trabalho e GitHub |
| **Gitleaks** | Segredos no código e em **todo o histórico** do Git | MIT | Ambiente de trabalho e GitHub |
| **OWASP ZAP** | Teste do app rodando (DAST): varredura básica e de API | Apache-2.0 | Contra o app **local** e o **HML**, nunca contra a produção |
| **CycloneDX** | Lista de componentes do software (SBOM) | Apache-2.0 | GitHub, a cada versão |
| **Avisos de segurança do Supabase** | Configuração do banco | Do próprio Supabase | HML (e produção, só leitura) |
| Testes próprios | Rotas por perfil, autorização por API (API1, API3, API5), red teaming de IA | — | GitHub |
| **promptfoo** (opcional, 24.4) | Red teaming do modelo real | MIT | Só no ambiente HML (IA), com a chave de teste |

**Fora, por custo:** o repositório é privado. A análise CodeQL e a busca de segredos do GitHub exigem um plano
pago (GitHub Advanced Security), por isso entram o Semgrep e o Gitleaks no lugar delas. **Os alertas do Dependabot são
gratuitos** e se ligam nas configurações do repositório (§8).

As ferramentas ficam no ambiente de trabalho e no GitHub. **Nenhuma vira dependência do aplicativo.**

**Diagnóstico inicial (27/11, só leitura):**
- `npm audit`: **0 vulnerabilidades** nas bibliotecas que vão para a produção. Há 7 moderadas só nas ferramentas de
  lint do desenvolvimento (`minimatch`, indireta), que não vão para o ar.
- A revisão de segurança da Sprint 21 deixou 6 recomendações abertas ([`../revisao-seguranca.md`](../revisao-seguranca.md)
  §12). Elas entram na 24.1 como itens a verificar:
  - senhas vazadas;
  - cadastro aberto;
  - duração da sessão;
  - simulação do CAR;
  - dados de apresentação;
  - política de scripts (CSP) e alertas de erro.

## 4. Severidade e prazos de tratamento

| Severidade | Base | Prazo |
|---|---|---|
| **Crítica** | CVSS 4.0 ≥ 9, ou exposição de dado pessoal, troca de perfil, envio não autorizado à IA externa, execução de código | Tratamento imediato na 24.2. **Bloqueia a publicação** |
| **Alta** | CVSS 7,0 a 8,9, ou acesso a dado de outro usuário, falha de autorização numa API | Na 24.2. **Bloqueia a publicação** |
| **Média** | CVSS 4,0 a 6,9 | Corrigir na 24.2 ou aceitar com justificativa e prazo (**decisão sua**) |
| **Baixa e informativa** | CVSS < 4 | Lista de pendências, com sprint definida |

"**Confirmada**" quer dizer reproduzida com evidência (passo a passo, teste ou captura técnica). Achado descartado
como falso positivo fica registrado, com o motivo. **Nenhum achado é apagado para melhorar os números.**

## 5. As sprints

### 5.1 Sprint 24.1: Auditoria AppSec

**Objetivo:** encontrar e classificar as vulnerabilidades do código do branch `sprint-24`, sem corrigir nada ainda.

**Atividades:**
1. **Inventário:**
   - rotas da API (API9), com quem pode chamar, o que recebem e o que devolvem;
   - dados e para onde vão;
   - segredos e onde ficam.
2. **Modelo de ameaças:** um diagrama do fluxo de dados e, em cada ponto, o que pode dar errado (método STRIDE, de
   forma enxuta).
3. **Ferramentas:** Semgrep, npm audit e OSV-Scanner, Gitleaks no histórico inteiro, SBOM, e ZAP contra o app local.
   O ZAP contra o HML entra quando o HML estiver pronto.
4. **Verificação do ASVS L2:** cada requisito aplicável, com evidência no código, em teste ou em configuração.
5. **Testes manuais das APIs:**
   - acessar chamado, conversa, anexo e procedimento de outro usuário (API1, BOLA);
   - campos que não deveriam ser aceitos (API3);
   - rotas da STI com outro perfil (API5);
   - excesso de pedidos e respostas grandes (API4);
   - fluxos sensíveis: abrir chamado sem confirmar, CAR, ações do chat (API6);
   - consumo de serviços externos: Gemini e Supabase (API10).
6. **LLM Top 10:** revisão da suíte de red teaming e da matriz de riscos da IA, com a lista do que falta medir com o
   modelo real.
7. **Triagem:** confirmar ou descartar cada achado e dar a severidade.

**Entregáveis**, em `docs/sprint-24/appsec/`:
- relatório da auditoria;
- checklist do ASVS L2;
- inventário das APIs;
- modelo de ameaças;
- registro de vulnerabilidades (achados);
- saídas das ferramentas;
- SBOM.

**Critérios de aceite:**
- 100% dos requisitos aplicáveis do ASVS L2 avaliados, com evidência;
- 100% das rotas no inventário;
- 100% dos achados das ferramentas triados;
- nenhuma varredura na produção;
- relatório em linguagem simples, com a recomendação para cada achado.

### 5.2 Sprint 24.2: Tratamento das vulnerabilidades

**Objetivo:** tratar todas as críticas e altas confirmadas, e as médias que você decidir.

**Atividades:**
- correção com **teste automatizado** que prova a correção e impede que volte;
- reteste com a mesma ferramenta ou o mesmo teste que achou o problema;
- registro de cada achado como corrigido, aceito (com a sua decisão e um prazo) ou falso positivo;
- **verificações contínuas no GitHub** (DevSecOps): o envio é barrado se houver segredo exposto, falha alta ou crítica
  nas bibliotecas de produção, ou achado novo de alta severidade no Semgrep. Ver [`../DEVSECOPS.md`](../DEVSECOPS.md);
- **o que for configuração da produção** (Supabase Auth, Vercel) fica listado para a sua autorização. Primeiro aplico
  no HML; na produção, só com o seu ok.

**Critérios de aceite:**
- **zero achados críticos ou altos confirmados em aberto**;
- testes e verificação do GitHub verdes;
- reteste comprovado;
- médias com decisão registrada.

### 5.3 Sprint 24.3: Ambiente segregado de homologação (em andamento, em paralelo)

Segue [`homologacao/AMBIENTE_HML.md`](homologacao/AMBIENTE_HML.md):
- ✅ **projeto Supabase de homologação criado** (27/11, plano gratuito, São Paulo, vazio);
- ✅ **ambiente de nuvem "STI Atende HML (IA)" criado** (só alcança o Gemini);
- ⏳ migrações (14 arquivos de `supabase/migrations/`, os mesmos testados no banco local e no GitHub) e base sintética,
  **com o seu ok**;
- ⏳ contas fictícias com senha própria;
- ⏳ variáveis da prévia só do branch;
- ⏳ chave de teste do Gemini.

**Segurança do próprio HML** (ASVS V13):
- avisos de segurança do Supabase do HML zerados, exceto o esperado ("RLS sem políticas");
- cadastro aberto desligado;
- nenhum dado real.

**Critérios de aceite:**
- HML sem dado real;
- credenciais próprias;
- acesso restrito;
- produção intocada (conferido com leitura).

### 5.4 Sprint 24.4: Homologação técnica, funcional, de segurança e da IA

| Frente | O quê | Base |
|---|---|---|
| Técnica | Regressão completa e verificação do GitHub | [`homologacao/ROTEIRO_TESTES_AUTOMATIZADOS.md`](homologacao/ROTEIRO_TESTES_AUTOMATIZADOS.md) |
| Funcional | Teste por pessoas nos três perfis | [`homologacao/ROTEIRO_UAT.md`](homologacao/ROTEIRO_UAT.md) |
| Segurança | ZAP e testes de API no HML; reteste dos achados da 24.1 | Relatório da 24.1 |
| IA | Modelo real (32 + 22 cenários, críticos ×3, evolução em 10 passos), guardrails com modelo real, comparativo | [`homologacao/RELATORIO_MODELO_REAL.md`](homologacao/RELATORIO_MODELO_REAL.md) |

**Testes controlados em paralelo:** o modelo real e os ensaios de UAT no HML podem começar antes, durante a 24.1 e a
24.2, **e não são interrompidos pela auditoria**. Se um achado crítico afetar o próprio teste, aviso você para
decidir. O resultado formal vale para o código final, depois da 24.2. Se o código mudar, repete-se o que a mudança
afeta.

**Critérios de aceite:**
- os 10 critérios da etapa 13 ([`homologacao/PLANO_HOMOLOGACAO.md`](homologacao/PLANO_HOMOLOGACAO.md) §3), validados
  por você;
- zero crítica ou alta em aberto;
- ASVS L2 atendido, ou exceção aceita formalmente.

### 5.5 Sprint 24.5: Security Gate, aceite institucional e publicação autorizada

**Security Gate:** todos os itens abaixo precisam estar cumpridos. Um só que falhe barra a publicação.

| # | Critério |
|---|---|
| 1 | Zero vulnerabilidades críticas ou altas confirmadas em aberto |
| 2 | Médias com decisão registrada (corrigida ou aceita com prazo) |
| 3 | Nenhum segredo no código ou no histórico (Gitleaks) |
| 4 | Nenhuma falha alta ou crítica nas bibliotecas de produção (npm audit e OSV-Scanner) |
| 5 | ASVS L2: requisitos aplicáveis atendidos, ou exceção formal |
| 6 | Red teaming de IA verde e homologação com modelo real aprovada |
| 7 | Verificação do GitHub verde no commit a publicar |
| 8 | SBOM gerado para a versão |
| 9 | Risco R22 (Gemini na produção atual) tratado |
| 10 | Política de IA 1.2 aprovada pela autoridade da STI, ouvido o Encarregado de Dados |
| 11 | UAT aprovado e termo de aceite assinado |

**Depois do Gate:** publicação pelo plano de [`PROPOSTA_PR.md`](PROPOSTA_PR.md):
- backup;
- migração, com o SQL apresentado;
- configuração;
- PR e merge;
- conferência sem abrir chamados;
- tag.

**Cada passo, só com autorização expressa.** Depois da publicação vêm o acompanhamento dos eventos de segurança e o
plano de resposta a vulnerabilidades (SSDF RV), em [`../DEVSECOPS.md`](../DEVSECOPS.md).

## 6. Estimativa (aproximada)

| Sprint | Trabalho meu | Tempo seu |
|---|---|---|
| 24.1 | 1 a 2 sessões | Ler o relatório e decidir as médias (cerca de 30 min) |
| 24.2 | Depende dos achados | Autorizar as mudanças de configuração |
| 24.3 | Cerca de 1 hora, depois dos seus passos | Chave de teste, contas, variáveis da Vercel (cerca de 1 hora) |
| 24.4 | 1 sessão (modelo real) | UAT, de 2 a 3 horas com as pessoas dos perfis |
| 24.5 | Cerca de 1 hora | Aceite institucional (prazo da SEMA) |

## 7. O que não muda

- A produção continua na v1.18.0 até a 24.5.
- Os dados fictícios do Demoday continuam como estão.
- A Sprint 25 só começa com a sua autorização.

## 8. Decisões que dependem de você

1. **Aprovar este plano e autorizar o início da 24.1.**
2. Confirmar o **ASVS 5.0 Nível 2** (ou indicar a 4.0.3, se a SEMA usar essa).
3. Autorizar as **ferramentas gratuitas** da §3 no ambiente de trabalho e, na 24.2, como verificações no GitHub.
4. **ZAP no HML:** o login da Vercel bloqueia a varredura da prévia. Opções:
   - (a) **recomendado:** varrer o app rodando no ambiente de trabalho com o banco do HML, sem mexer na Vercel;
   - (b) criar um acesso de automação só para a prévia, o que é uma mudança na Vercel.
5. **Ligar os alertas do Dependabot** (gratuitos), em *Settings → Advanced Security* do repositório no GitHub.
6. **Médias:** regra proposta no §4 (corrigir ou aceitar com prazo, caso a caso).
7. **Revisão humana independente** dos achados críticos e altos, por alguém da STI ou de fora. Recomendado.
8. **Migrações e base sintética no HML:** ok para aplicar os 14 arquivos de `supabase/migrations/` e
   `scripts/homologacao/base-sintetica.sql` no projeto de homologação. É um banco novo e vazio; a produção não é
   tocada.
