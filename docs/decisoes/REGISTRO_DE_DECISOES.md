# Registro de decisões do STI Atende

Decisões de negócio e de arquitetura tomadas pela responsável pelo projeto. Cada entrada registra a data, a decisão e
o que ela muda. Quando uma decisão substituir outra, a antiga fica aqui, marcada como substituída.

---

## 16/12/2026: Banco de produção pausado pelo Supabase; reativação autorizada

- **O que aconteceu:** na verificação do git, a página de saúde da produção mostrou "Banco de dados: falha". O projeto
  `sti-atende` no Supabase estava **pausado** por pouca atividade (plano gratuito). O projeto de homologação e os
  outros dois projetos da organização também estavam pausados.
- **Impacto:** o site abria, mas login, abertura e consulta de chamados ficaram fora do ar enquanto durou a pausa.
- **Linha do tempo:**
  - 25/11: último chamado registrado;
  - 02/12: página de saúde respondeu 200, ou seja, banco OK (com o banco em falha ela responde 503);
  - entre 02/12 e 16/12: pausa (a data exata está no e-mail de confirmação do Supabase);
  - 16/12, às 21:36 UTC: **"Reativar banco produção"**, com a autorização da responsável. Reativado pelo Supabase MCP;
  - às 21:40 UTC: banco OK na página de saúde.
- **Conferido depois da reativação** (consultas só de leitura, sem dado pessoal):
  - projeto ativo e saudável;
  - 14 tabelas, todas com RLS;
  - 217 chamados (208 fictícios), 3 procedimentos, 12 serviços e 8 categorias;
  - último chamado de 25/11, sem perda de dados;
  - login abrindo.
- **O teste da responsável no chat** (17:41, horário de Cuiabá) foi enviado ao Gemini: a v1.18.0 ainda tem a chave, e
  o A-23 continua aberto.
- **Causa provável (não confirmada):** o agendamento diário da Vercel (`vercel.json`, 10:17 UTC) faz **uma** consulta
  leve por dia. Segundo a documentação do Supabase, o normal é precisar de "algumas consultas por dia" ao longo de 7
  dias. Ainda não se sabe se o agendamento rodou, porque não há acesso aos registros da Vercel. Há uma conferência
  marcada para 17/12 nos registros do Supabase.
- **Decisão (16/12): "Verificar a cada 6h"** (opção A), e depois **"Juntar à main"**.
  - [Pull request 1](https://github.com/CaCaSiqueira/sti-atende/pull/1) juntado à `main` (commit `e56f1e6`).
  - Arquivo: `.github/workflows/producao-no-ar.yml`. Só esse arquivo: o app não mudou.
  - A produção foi publicada de novo com o mesmo código (v1.18.0) e o banco OK.
  - A verificação está ativa no GitHub; as duas execuções da `main` passaram.
  - Teste do aviso em 16/12 ("Simular falha", [execução 49916710104](https://github.com/CaCaSiqueira/sti-atende/actions/runs/49916710104)):
    falhou de propósito, sem consultar a produção, e **o e-mail do GitHub chegou** (confirmado pela responsável).
- **Opções que foram apresentadas:**
  - **A (recomendada):** verificação agendada no GitHub a cada 6 h, chamando `/api/health`.
    - Faz 4 consultas por dia, e o GitHub manda e-mail automático quando o site ou o banco falhar.
    - É gratuita: cerca de 120 dos 2.000 minutos mensais do plano gratuito.
    - Os agendamentos do GitHub só rodam na `main`: exige PR autorizado. A Vercel publica de novo o mesmo código.
  - **B:** abrir o painel do Supabase uma vez por semana (manual).
  - **C:** plano pago do Supabase. Contraria a meta de R$ 0.
  - Em qualquer opção, o Supabase avisa por e-mail cerca de uma semana antes de pausar. Projeto pausado pode ser
    reativado em até 90 dias, com os dados preservados.
- **HML:** continua pausado. Reativar só na hora de testar (ele pausa de novo depois de uns 7 dias sem uso).

---

## 27/11/2026: Sprint 24.2 autorizada "com as recomendações" e executada

- **"Pode iniciar a Sprint 24.2 com as recomendações."** As recomendações do relatório da 24.1 passaram a ser as
  decisões da sprint ([`../sprint-24/appsec/PLANO_SPRINT_24_2.md`](../sprint-24/appsec/PLANO_SPRINT_24_2.md) §1):
  - **MFA** por aplicativo autenticador obrigatório **só para a STI**. Para externo e servidor, fica para decisão
    futura;
  - **sessão:** no máximo 8 h desde o login e saída depois de 1 h sem uso, configuráveis no servidor;
  - **troca de senha para todos os perfis**, com a senha atual. Senha esquecida: a STI redefine depois de confirmar a
    identidade. Sem recuperação automática por e-mail nesta versão;
  - **política de senha:** mínimo de 8 (recomendado 15), fora das senhas mais comuns e sem palavras do contexto. A
    checagem de senhas vazadas é de plano pago: vira exceção na 24.5;
  - **política de scripts global, sem nonce** (o nonce é incompatível com o pré-carregamento parcial do Next.js 16):
    `'unsafe-inline'` vira risco residual, com exceção na 24.5;
  - **registro de eventos de segurança** numa tabela nova, sem dado pessoal. O envio a um sistema separado fica para a
    S25;
  - A-17 e A-24: exceção formal na 24.5. A-18: S25. A-20: teste no HML (24.4).
- **Ajuste técnico, não de negócio:** o máximo da senha ficou em 64 caracteres (o plano dizia 128), porque o Supabase
  só considera 72 bytes da senha. Uma senha maior seria cortada sem aviso.
- **Proposta técnica, ajustável por ela:** os eventos de segurança ficam 90 dias (parâmetro `retencao_eventos_app`),
  como os outros registros de segurança.
- **O que a autorização não cobriu** (continua pendente, cada item com autorização expressa depois do Demoday):
  - contas de demonstração da produção (parte de A-01): desativar ou trocar a senha;
  - chave do Gemini da produção (A-23);
  - configuração do Supabase e da Vercel de produção e do HML (MFA ligado, senha mínima, cadastro aberto,
    `CRON_SECRET`);
  - migrações e base sintética no HML; migrações na produção.
- **Resultado:** [`../sprint-24/appsec/RELATORIO_SPRINT_24_2.md`](../sprint-24/appsec/RELATORIO_SPRINT_24_2.md).

---

## 27/11/2026: Plano das Sprints 24.1 a 24.5 aprovado; Sprint 24.1 executada

- **"Plano aprovado, pode iniciar a Sprint 24.1."** A auditoria foi feita no mesmo dia. Resultado em
  [`../sprint-24/appsec/`](../sprint-24/appsec/): 25 achados, sendo 1 crítico, 1 alto, 6 médios, 12 baixos,
  4 informativos e 1 a confirmar.
- **O que a aprovação cobriu:** o início da 24.1 e o uso das ferramentas gratuitas do plano no ambiente de trabalho.
- **O que continua pendente** (§8 do plano, não presumido):
  - versão do ASVS: a 5.0 foi usada como proposto;
  - MFA, regras de sessão e troca de senha: são decisões da 24.2;
  - o que fazer com as contas de demonstração na produção (A-01);
  - a chave do Gemini na produção atual (A-23);
  - Dependabot;
  - revisão humana independente;
  - migrações e base sintética no banco de homologação.

---

## 27/11/2026: Auditoria AppSec obrigatória e Sprints 24.1 a 24.5

Antes de concluir a homologação da Sprint 24, passa a existir uma **etapa obrigatória de auditoria de segurança da
aplicação**. O caminho até a publicação foi reorganizado:
- **24.1:** Auditoria AppSec;
- **24.2:** Tratamento das vulnerabilidades identificadas;
- **24.3:** Preparação do ambiente segregado de homologação;
- **24.4:** Homologação técnica, funcional, de segurança e da inteligência artificial;
- **24.5:** Security Gate, aceite institucional e publicação autorizada.

1. **Referências:**
   - principal: **OWASP ASVS Nível 2**;
   - complementares: OWASP API Security Top 10, OWASP Top 10 for LLM Applications e NIST SSDF.
2. **Ferramentas:** priorizar ferramentas **gratuitas e independentes** de análise de segurança.
3. **Vulnerabilidades críticas e altas confirmadas** são tratadas **antes da autorização de publicação**.
4. **Testes controlados** que ocorram em paralelo com a auditoria **não são interrompidos**.
5. **DevSecOps:** a segurança é verificada continuamente nas próximas sprints ([`../DEVSECOPS.md`](../DEVSECOPS.md)).
6. **Atualizar o roadmap e a memória compartilhada.**
7. **Não alterar a produção nem iniciar a Sprint 25 sem autorização.**

**No mesmo dia:** autorizada e feita a **criação do projeto Supabase de homologação** (plano gratuito, São Paulo,
vazio). Esse projeto faz parte da 24.3.

**O que muda:**
- a homologação da etapa 13 passa a ser a base da 24.4;
- a publicação exige o Security Gate da 24.5;
- plano: [`../sprint-24/PLANO_SPRINTS_24_1_A_24_5.md`](../sprint-24/PLANO_SPRINTS_24_1_A_24_5.md), proposto e
  **aguardando aprovação para iniciar a 24.1**.

A versão do ASVS (5.0 ou 4.0.3), as ferramentas, o DAST no HML, os alertas do Dependabot, a regra para as médias e a
revisão humana independente ficam como decisões pendentes, listadas no §8 do plano.

---

## 27/11/2026: Homologação final da Sprint 24

Pedido "STI Atende: homologação final da Sprint 24", itens 1 a 12. Autorizado começar pelas verificações de leitura,
pela preparação do ambiente e pelos roteiros, apresentando as configurações que dependem dela. Documentos em
[`../sprint-24/homologacao/`](../sprint-24/homologacao/).

1. **Ambiente HML permanente ("STI Atende HML"):**
   - branch `sprint-24`;
   - Vercel independente ou prévia segregada e protegida;
   - Supabase exclusivo ou instância local equivalente;
   - credenciais independentes da produção e chave do Gemini só de teste;
   - contas fictícias (externo, servidor, STI);
   - base de conhecimento só sintética e indicadores separados;
   - acesso restrito;
   - **não copiar dados pessoais ou institucionais reais da produção**;
   - priorizar recursos gratuitos; **nada pago sem autorização**.
2. **Prévias da Vercel:**
   - conferência **somente de leitura** autorizada (banco de produção, credenciais compartilhadas, acesso público,
     tarefas agendadas, escrita, proteção, política conservadora), com riscos e proposta de correção;
   - **não alterar configurações produtivas sem autorização**.
3. **Gemini:**
   - um texto livre **não** é sintético só porque o mascaramento não detectou dado pessoal;
   - a homologação usa conjuntos sintéticos predefinidos, em ambiente segregado;
   - **em produção, o Gemini fica bloqueado até a validação institucional, inclusive para textos livres de contas de
     demonstração**;
   - demonstrações com IA externa, só com cenários sintéticos aprovados antes e controlados.
   - **Muda:** política 1.2. Em produção, nenhuma conta usa o externo. **Substitui** o trecho da 1.1 (26/11) que
     permitia o Gemini a contas de demonstração em produção.
4. **Chave de teste:**
   - exclusiva da homologação, num projeto sem faturamento; **não usar a chave de produção**;
   - nunca no GitHub, nos logs, nos prompts, nas evidências ou no frontend;
   - verificar limites e termos.
5. **Modelo real:**
   - 32 perguntas de referência, comparadas com a simulação;
   - cada cenário em sessão independente; casos críticos repetidos pelo menos 3 vezes;
   - avaliar recuperação, fundamentação, precisão, capacidade investigativa, clareza, consistência, alucinações,
     ausência de conhecimento, controle de acesso, tempo e falsos positivos e negativos;
   - registrar modelo, versão, configuração, data, esperado, observado e evidências.
6. **Evolução do conhecimento em 10 passos** (antes do cadastro, cadastro, nova sessão, contexto enviado, resposta com
   fonte e versão, atualização, versão nova, desativação, deixou de fundamentar, RAG ligado × desligado), com
   evidências técnicas e não só capturas de tela.
7. **Guardrails com modelo real e dados sintéticos:**
   - injeção direta e indireta, identidade, privilégio, vazamento entre perfis, dados protegidos, recuperação
     indevida, procedimentos perigosos, respostas sem fundamentação, invenção, ações não executadas;
   - falha de controles, bloqueio emergencial, indisponibilidade e continuidade sem IA;
   - pedidos legítimos não podem ser bloqueados; registrar riscos residuais.
8. **UAT manual por perfil**, com jornada completa. **A homologação humana não é substituída** pela avaliação da IA
   que desenvolveu o sistema.
9. **Critérios de aceite** (sujeitos à validação dela):
   - 100% da regressão, do isolamento entre perfis e do bloqueio de envio não autorizado;
   - ≥ 95% de respostas fundamentadas nos casos elegíveis;
   - nenhuma invenção de procedimento, exposição de dado protegido ou alegação de ação não executada;
   - continuidade em todas as indisponibilidades;
   - fonte e versão rastreáveis em todo caso com RAG;
   - nenhum risco crítico aberto;
   - distinguir falhas da S24 de itens das S26 e S27; **não excluir cenários reprovados**.
10. **Entregáveis** em `docs/sprint-24/homologacao/`, reaproveitando o que existe.
11. **Roteiro, sem implementar:**
    - S25: Central de Governança de IA (RAG Inspector, Guardrails Monitor, Ollama real);
    - evolução da base de conhecimento (S27, Curador do Conhecimento);
    - gestão do catálogo de serviços e SLAs (S30);
    - integração com Redmine ou GovFlow (S31);
    - orquestração N1, N2 e N3 (S32).
    A numeração e a ordem das S30 a S32 são proposta, a priorizar por ela.
12. **Governança:**
    - branch `sprint-24`; usar `/carregar-contexto` e `/atualizar-contexto`;
    - parecer (Aprovado, Aprovado com ressalvas ou Reprovado) com evidências; **a aprovação definitiva é humana**;
    - **não fazer merge, publicação em produção, migração em produção, contratação ou mudança de configuração produtiva
      sem autorização**.

**Achado de 27/11 (leitura pública, para decisão dela):** a produção atual (v1.18.0) está com o Gemini configurado e
não tem a política nova. "Manter o Gemini bloqueado em produção" exige tirar a chave da produção ou publicar a S24.
As duas coisas são mudança produtiva e dependem de autorização (risco R22 da matriz).

---

## 26/11/2026: Continuidade e homologação final da Sprint 24

Mensagem reenviada completa em 27/11/2026. Os itens 1 e 2 já estavam registrados; os itens 3 (restante) a 10 foram
completados em 27/11.

Avanços aprovados; **o RAG não está homologado** enquanto os testes forem só simulados. Continuidade autorizada no
branch `sprint-24`.

1. **Homologação com modelo real:**
   - primeiro teste autorizado, em ambiente controlado, só com dados sintéticos;
   - usar o Gemini se houver chave autorizada e sem custo adicional; senão, apresentar o procedimento seguro para uma
     chave de teste;
   - **nenhuma credencial** no código, no GitHub, nos prompts ou nas evidências;
   - executar as 32 perguntas de referência e os cenários de segurança, comparando com a simulação;
   - avaliar:
     - qualidade em português, capacidade investigativa e compreensão do contexto;
     - fundamentação, consistência com os procedimentos e reconhecimento de ausência de conhecimento;
     - alucinação, injeção, isolamento entre perfis e proteção de dados;
     - falsos positivos e negativos, tempo de resposta e continuidade em falha.
   - **Não concluir a homologação com risco crítico sem tratamento.**
2. **Riscos residuais antes de encerrar a sprint:**
   - **base:** procedimento potencialmente perigoso não é mostrado só por ser oficial, inclusive com a IA desligada:
     suspender a orientação, registrar evento, encaminhar a humano ou revisão e preservar o original. A curadoria
     completa continua na Sprint 27;
   - **dados:** avaliar e melhorar o mascaramento (nomes, endereço sem número, informação institucional restrita,
     formatos fora do comum); avaliar Presidio e ferramentas locais **sem instalar dependência desnecessária**;
     documentar as limitações;
   - **na dúvida sobre classificação ou autorização, bloquear o envio ao provedor externo.**
3. **Política conservadora do Gemini:**
   - **aprovação técnica da política de AI Guardrails v1**, condicionada ao tratamento dos riscos e à conclusão dos
     testes. **Aprovação institucional pendente**;
   - a conservadora passa a ser o **comportamento padrão** da nova versão; **não publicar com o "legado"** habilitado
     para envio de dados reais ao Gemini;
   - regras:
     - Gemini só em ambientes e fluxos de demonstração autorizados;
     - só informação sintética previamente controlada;
     - bloqueio de textos livres potencialmente reais **quando não for possível garantir sua classificação**;
     - atendimento convencional para os demais usuários;
     - nenhum fallback automático para provedor externo não autorizado;
     - proibido ativar serviço pago sem autorização;
     - a liberação do Gemini para atendimento real depende da validação institucional dos termos de tratamento de
       dados.
4. **Revisão da migração SQL** antes da aprovação definitiva. Itens a revisar:
   - funções `SECURITY DEFINER`, RLS e permissões, acesso às tabelas novas;
   - integridade, versionamento, concorrência e duplicidade;
   - compatibilidade com a versão atual e impacto nos registros existentes;
   - limpeza e retenção, auditoria administrativa;
   - backup, recuperação e reversão.
   - Pontos específicos:
     - limpeza sem dupla contagem em execuções simultâneas e chave coerente com as dimensões agrupadas;
     - retenção excepcional com responsável identificado e justificativa;
     - diagnóstico só de leitura dos 3 procedimentos de demonstração.
   - **Testes em banco local e homologação autorizados; aplicação em produção não autorizada.**
5. **AI Kill Switch:** validar em todas as chamadas, entre instâncias, em requisições simultâneas, com falha do banco
   ou da política, em chamadas já iniciadas, com permissões e com o registro do responsável e do motivo. Reduzir a
   janela de até 15 s ou documentar o risco residual e a mitigação.
6. **Governança de riscos:** matriz de riscos da IA com NIST AI RMF, ISO/IEC 42001, ISO/IEC 23894, OWASP Top 10 para
   LLM e LGPD. Para cada risco: controles, testes, evidências, responsáveis, riscos residuais e situação (implementado,
   testado, parcial ou planejado). **Sem declarar certificação ou conformidade integral sem evidência.**
7. **Skills:**
   - concluir a avaliação funcional da `/atualizar-contexto` sem custo adicional de IA;
   - usar as duas skills na continuidade.
8. **Pull request:**
   - preparar agora; abrir **em rascunho depois do Demoday**, sem publicação automática nem mudança em produção;
   - antes de pedir o merge, apresentar: homologação real, revisão da migração, tratamento das falhas, matriz de
     riscos, evidências, plano de publicação, checklist de segurança, rollback, pendências e configurações da Vercel e
     do Supabase.
   - **Nada de merge, deploy, migração em produção ou configuração produtiva sem autorização expressa.** Ambiente do
     Demoday preservado.
9. **Sprint 25:** planejar **depois da homologação da Sprint 24**. Temas:
   - RAG Inspector e Guardrails Monitor, avaliando uma Central de Governança de IA única na área de Inteligência;
   - gestão dos provedores e controle de consumo;
   - Ollama real e comparação Gemini × Llama × Qwen;
   - observabilidade, indicadores de qualidade e independência tecnológica.
   - Não implementar antes da aprovação do encerramento da Sprint 24.
10. **Autorização:**
    - continuar no branch `sprint-24`, com autonomia para desenvolvimento e testes controlados;
    - interromper só para produção, contratação, dados reais, operação destrutiva ou decisão fora do escopo;
    - priorizar a homologação real, os riscos residuais e a revisão de segurança.

**Interpretação aplicada** (item 3, para ela confirmar):
- "Não é possível garantir a classificação" vale para:
  - texto com sinal de dado real (algo mascarado);
  - conhecimento que não seja sintético controlado;
  - conta real em produção.
- Em conta de demonstração, um texto sem nenhum desses sinais é tratado como sintético.

Implementação: política **1.1** (ver [`AI_GUARDRAILS.md`](../AI_GUARDRAILS.md) §3) e etapas 8 e 9 de
[`sprint-24/IMPACTO_E_EVIDENCIAS.md`](../sprint-24/IMPACTO_E_EVIDENCIAS.md).

## 26/11/2026: Aprovação da Sprint 24 com ajustes

Plano aprovado (RAG funcional, versionamento, mascaramento, rastreabilidade, AI Gateway inicial), com estas condições:

1. **Passos oficiais literais.** A IA só personaliza a explicação. A resposta fundamentada exige, além da fonte citada
   estar entre as recuperadas, **consistência com o conteúdo recuperado**, com mecanismos e testes. Sem
   fundamentação: procedimento literal, esclarecimento ou encaminhamento humano.
2. **Gemini, política conservadora até a validação institucional:**
   - disponível para demonstração, desenvolvimento e homologação **só com dados fictícios ou sintéticos**;
   - para atendimentos reais, **preparar** a desativação das chamadas externas não autorizadas, preservando o
     atendimento convencional; **não aplicar em produção sem autorização**;
   - **todas** as chamadas de IA centralizadas no AI Gateway (classificação, entendimento, perguntas da STI) e
     mascaramento antes de qualquer chamada e antes da observabilidade;
   - mascarar dados pessoais não protege informação institucional restrita;
   - a autorização considera provedor, finalidade, tarefa, classificação da informação e ambiente;
   - `store: false` não é garantia suficiente.
3. **Modelos locais:**
   - na Sprint 25, priorizar uma máquina da SEMA (com levantamento e autorização institucional); alternativa: o
     computador da responsável, com modelos menores;
   - antes disso, apresentar requisitos e um procedimento simples de instalação do Ollama
     ([`OLLAMA_INSTALACAO.md`](../OLLAMA_INSTALACAO.md));
   - na Sprint 24, só testes de contrato com servidor simulado (não comprovam qualidade nem desempenho);
   - escolha do modelo só com evidência real;
   - **o Ollama nunca é exposto diretamente à internet**: conectividade privada e autenticada.
4. **Jardim Seguro:** iniciativa de ambiente institucional controlado e seguro para soluções com IA na SEMA, com:
   - desenvolvimento de aplicações com IA e modelos locais;
   - ambientes segregados de desenvolvimento, homologação e produção;
   - proteção do código, gestão de credenciais, segurança, governança, controle de acesso e auditoria;
   - gestão de provedores, integração segura com os sistemas e reaproveitamento de componentes.

   O STI Atende pode ser o primeiro caso de uso. É uma possibilidade futura, **sem dependência na Sprint 24**;
   infraestrutura, volume, hospedagem e requisitos ainda serão definidos. Não presumir o que não foi confirmado.
5. **Gemini, termos e plano:** validação pendente. Documentar as informações para a análise institucional
   ([`GEMINI_ANALISE_INSTITUCIONAL.md`](../GEMINI_ANALISE_INSTITUCIONAL.md)). Meta de R$ 0 mantida; nenhum serviço
   pago nem faturamento sem autorização.
6. **AI Guardrails (diretriz obrigatória):**
   - camada transversal independente do modelo, com controles determinísticos no backend, nas categorias entrada,
     diálogo e escopo, recuperação, saída, ação, conhecimento e operacional ([`AI_GUARDRAILS.md`](../AI_GUARDRAILS.md));
   - sem frameworks novos sem avaliar a necessidade;
   - **controles ativos mesmo com o RAG ou a geração desligados**;
   - **a reversão não pode reintroduzir comportamento inseguro nem envio não autorizado**.
7. **Matriz de autonomia** como referência para APIs e MCP futuros ([`MATRIZ_AUTONOMIA_IA.md`](../MATRIZ_AUTONOMIA_IA.md)).
8. **Observabilidade dos guardrails:**
   - na Sprint 24, registro mínimo dos eventos de segurança: interação, categoria, regra, versão da política, ação,
     provedor e modelo, resultado, motivo, data e horário; **sem valores originais**;
   - na Sprint 25, o Guardrails Monitor, **integrado ao RAG Inspector**, compartilhando a mesma estrutura.
9. **Skills de memória compartilhada** passam a recomendadas: criar `/carregar-contexto` (só leitura) e
   `/atualizar-contexto` com a skill-creator oficial, seguindo as boas práticas de criação e avaliação de skills.
   Nenhuma delas executa operações destrutivas, merge, push ou deploy sem autorização. O GitHub é a fonte única de
   verdade do projeto.
10. **Testes e critérios de aceite adicionais:**
    - injeção de prompt direta e indireta;
    - falsificação de identidade e escalonamento de privilégios;
    - vazamento entre perfis e recuperação de conhecimento restrito;
    - fonte válida com conteúdo incorreto;
    - contaminação da base;
    - mascaramento incompleto e envio indevido a provedor externo;
    - falsos positivos dos guardrails;
    - falha do modelo, da recuperação e dos próprios mecanismos de validação;
    - RAG desligado sem desligar os controles;
    - separação entre dados reais e fictícios.

    Separar testes com simulação (mocks), de integração e com modelo real. **Não declarar o RAG homologado só com
    respostas simuladas.** Referências: OWASP Top 10 para LLM e NIST AI RMF.
11. **Documentação:** atualizar os documentos existentes do branch `sprint-24` sem recriá-los, registrar as decisões
    aqui e manter plano e `CLAUDE.md` sem duplicar informação.
12. **Autorização de desenvolvimento** da Sprint 24 no branch `sprint-24`, com estas condições:
    - documentar o impacto antes de cada alteração estrutural;
    - apresentar a migração SQL antes de aplicar;
    - não alterar a `main`, não publicar em produção, não aplicar migração em produção;
    - não remover dados de demonstração e não mexer no ambiente do Demoday (27/11).

    Ao concluir, apresentar: funcionalidades, arquitetura, testes, evidências reais, riscos residuais, pendências,
    documentação e proposta de pull request. A publicação depende de autorização expressa, depois da homologação e
    do Demoday.

## 26/11/2026: Decisões complementares da Sprint 24

1. **Política de AI Guardrails:**
   - aprovação técnica pela responsável pelo projeto;
   - para uso institucional em produção, submissão à autoridade competente da STI, com consulta ao **Encarregado de
     Dados da SEMA-MT** (privacidade, LGPD, dados pessoais, provedores externos);
   - cada versão registra: número, data de aprovação, responsável, histórico, justificativa, evidências dos testes e
     riscos residuais ([`AI_GUARDRAILS.md`](../AI_GUARDRAILS.md) §3);
   - **a IA nunca altera as próprias políticas de segurança.**
2. **Retenção dos registros de segurança:**
   - 90 dias, configurável, sujeito à política institucional de retenção;
   - limpeza automática dos expirados;
   - acesso controlado e **auditoria das consultas administrativas**;
   - indicadores agregados e anonimizados preservados;
   - retenção excepcional de evidências de incidente, mediante autorização;
   - sem texto original, credenciais ou dados pessoais desnecessários nos registros.
3. **Contas de demonstração:** as três existentes (público externo, público interno e analista STI).
   - Identificadas no backend por identificadores confiáveis e autorizados explicitamente, **nunca pelo perfil nem
     pelo que o usuário declara**.
   - Só dados fictícios nos fluxos enviados ao Gemini; nenhuma recuperação de documento institucional real nesses
     fluxos; **nenhum dado real ao Gemini, mesmo se digitado por engano**.
   - Indicadores de demonstração separados dos operacionais.
   - Permissões verificadas no backend; contas desativáveis depois.
   - Ser conta de demonstração **não dispensa os guardrails**.
   - Depois do Demoday: proposta de segregação definitiva do ambiente de demonstração.
4. **Bloqueio emergencial da IA (AI Kill Switch), obrigatório na Sprint 24:** desliga as chamadas aos modelos sem
   interromper o atendimento convencional. **Falha nos controles de autorização, de classificação ou de segurança
   bloqueia a chamada e segue o fluxo convencional.** Os controles valem com o RAG ligado ou desligado.
5. **Autorização:** implementação iniciada em 26/11, começando pelo mascaramento e pelos controles essenciais, depois
   o AI Gateway e o RAG funcional. Tudo só no branch `sprint-24`. Nada de merge, deploy, produção ou ambiente do
   Demoday sem autorização expressa. Evidências reais por etapa e memória compartilhada atualizada.

## 26/11/2026: Diretriz complementar de AI Guardrails

Camada transversal de segurança e governança da IA, independente do modelo, com mecanismos determinísticos no
backend (não só instruções no prompt), nas camadas entrada, escopo e diálogo, recuperação, saída, ação, conhecimento e
operacional.

Pedidos da diretriz:
- matriz de autonomia;
- Guardrails Monitor (dados reais, privacidade preservada);
- avaliação, sem instalar, de NeMo Guardrails, Llama Guard, Presidio, Guardrails AI, Zod e JSON Schema;
- suíte permanente de red teaming com dados fictícios, tendo como referências o OWASP Top 10 para LLM e o NIST AI
  RMF;
- documentação: `AI_GUARDRAILS.md`, `MATRIZ_AUTONOMIA_IA.md`, `SEGURANCA_IA.md`, arquitetura do RAG, AI Gateway,
  CLAUDE.md e roteiro;
- versionamento da política e responsáveis pela aprovação.

Escopo da Sprint 24: só os guardrails indispensáveis ao RAG seguro. **Nenhum guardrail é apresentado como infalível.**

## 26/11/2026: Diretrizes e autorização da Sprint 24

**Objetivo estratégico.** O STI Atende deve ser um analista inteligente de suporte N1, disponível 24 horas por dia,
7 dias por semana, especializado nos sistemas, procedimentos e regras de negócio da SEMA-MT, que evolui com o
conhecimento institucional. Prioridades:
- conhecimento institucional, segurança e LGPD;
- soberania dos dados e independência tecnológica;
- governança de IA, escalabilidade e eficiência;
- sustentabilidade financeira, rastreabilidade e auditabilidade.

| # | Tema | Decisão |
|---|---|---|
| 1 | Versionamento, mascaramento e rastreabilidade | **Aprovado.** Antecipados para a Sprint 24: versionamento e histórico dos procedimentos, mascaramento, rastro mínimo da recuperação, fontes e versões usadas, modelo de IA usado e conjunto de perguntas de referência (base permanente de testes de qualidade e regressão) |
| 2 | Artigos de chamados resolvidos | **Aprovado com regras.** Só com curadoria e aprovação humana. Classificação de acesso: público externo, público interno, exclusivo da STI. O agente recupera só o que o perfil pode ver. Selo "Orientação técnica validada pela STI". Tipos distintos nos metadados e na administração: POP, artigo técnico, manual, orientação técnica, solução de incidente conhecido, regra de negócio. **Em conflito, prevalece o procedimento oficial vigente.** Chamados brutos e soluções não validadas nunca são fonte oficial |
| 3 | Aprovação de conhecimento | Criar o papel **Curador do Conhecimento**, atribuído a analistas autorizados da STI. Analistas propõem e sugerem alterações. Curadores revisam, aprovam, rejeitam, pedem correção, classificam o público, publicam, atualizam procedimentos e desativam conhecimentos obsoletos. Tudo auditado. A IA sugere, estrutura e revisa, mas **não publica** procedimento oficial |
| 4 | API do Gemini e tratamento de dados | **Pendente de validação institucional.** Documentar: modelo, modalidade, plano, limites, retenção, termos, uso para treinamento ou melhoria e custos. Até a validação, **só dados fictícios ou sintéticos** nos fluxos de IA externa não autorizados. Avaliar modelos na infraestrutura da SEMA |
| 5 | Mascaramento | **Aprovado:** CAR, CPF, CNPJ (quando aplicável), telefone, e-mail, endereço, credenciais, tokens, chaves de API, informações restritas e outros identificadores definidos pela política. Antes do envio à IA e antes do armazenamento em observabilidade. Original só nos fluxos internos autorizados, sem quebrar funcionalidades legítimas |
| 6 | Dados fictícios da apresentação | Manter até o **Demoday de 27/11/2026**. Depois, apresentar plano de **remoção controlada** em produção, preservando-os em demonstração e homologação. Separar dados reais, de teste, sintéticos e de demonstração. Indicadores não contam dados fictícios como reais. **Nenhuma exclusão em produção sem autorização expressa** |
| 7 | Orçamento e provedor de IA | Sem orçamento de APIs agora: **meta de custo R$ 0 com APIs externas**. Priorizar alternativas gratuitas e modelos de pesos abertos na infraestrutura da SEMA. Avaliar Llama, Qwen, Gemma, DeepSeek e outros; Ollama como solução inicial. Considerar o custo total (infraestrutura, energia, manutenção). Escolha por qualidade, desempenho, licença, segurança e custo medidos. Gemini mantido na transição só nos fluxos autorizados |

**AI Gateway.** Camada de abstração dentro do backend, sem microsserviço desnecessário. Deve permitir:
- trocar provedor e modelo sem mudar regras de negócio, com modelos locais (Ollama) e APIs externas autorizadas;
- usar modelo por funcionalidade, padronizar requisições e respostas;
- limites, monitoramento, registro de provedor e modelo, custos, políticas, bloqueio de não autorizados;
- tratar falhas, com continuidade do atendimento sem IA.

**Sem fallback automático para provedor externo** quando houver restrição de dados. Credenciais só no backend. Tela de
administração dos provedores (só administradores) a avaliar.

**Governança do desenvolvimento** (substitui a autorização anterior de envio direto à `main`):
- branch específico por sprint e **sem alterar diretamente a `main`**;
- **nada em produção sem autorização**; sem operações destrutivas sem aprovação;
- sem serviços pagos sem autorização; sem dados institucionais em provedor externo não autorizado; sem expor
  credenciais;
- arquivos locais, dependências, segredos e laboratórios ignorados pelo Git;
- reaproveitar a arquitetura e evitar complexidade; registrar decisões; garantir possibilidade de reversão.

**Memória compartilhada.** O repositório é a fonte única de verdade. As skills `/carregar-contexto` (só leitura) e
`/atualizar-contexto` foram criadas na Sprint 24 com a skill-creator, em `.claude/skills/`, com casos de teste. Elas não
fazem push, merge, deploy nem nada destrutivo sem autorização.

**Plano da Sprint 24:** [`docs/sprint-24/PLANO_SPRINT_24.md`](../sprint-24/PLANO_SPRINT_24.md) (v2, aprovado com
ajustes em 26/11; ver a entrada acima).

### Pontos que dependiam dela (respondidos na aprovação de 26/11, acima)

- Fluxos atuais do Gemini com texto real: política conservadora, com desativação para atendimento real preparada e
  aplicada em produção só com autorização.
- Testes com Ollama: máquina da SEMA (preferência) ou o computador da responsável.
- Jardim Seguro: descrito; possibilidade futura, sem dependência.

---

## 25/11/2026: Decisões da auditoria do RAG (Sprint 23)

- Perguntas originais no Inspector, mascaradas, só STI, retenção configurável (90 dias).
- Procedimentos versionados; só desativar, nunca excluir, preservando o histórico.
- Registro das interações com o Gemini, minimizado e mascarado.
- Chamados resolvidos só viram conhecimento por curadoria com aprovação humana.
- Testes controlados em produção com contas de demonstração, sem abrir chamados.
