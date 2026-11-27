# Matriz de riscos da IA do STI Atende

Consolida, num só lugar, os riscos da IA e os controles implementados, com testes, evidências, responsáveis e riscos
residuais. Versão de **27/11/2026, homologação final** (política de AI Guardrails **1.2**, branch `sprint-24`, ainda
não publicada). Homologação: [`sprint-24/homologacao/`](sprint-24/homologacao/).

> **Não é declaração de conformidade nem de certificação.** NIST AI RMF, ISO/IEC 42001, ISO/IEC 23894, OWASP Top 10
> para LLM e LGPD servem de referência para organizar e checar os riscos. Nenhuma avaliação formal foi feita por terceiro.
> **Nenhum controle é infalível.** **A homologação com modelo real ainda não foi feita**: os testes são de simulação e
> de integração.

Documentos de detalhe (reaproveitados, sem duplicar):
- controles: [`AI_GUARDRAILS.md`](AI_GUARDRAILS.md);
- ameaças e riscos residuais: [`SEGURANCA_IA.md`](SEGURANCA_IA.md);
- autonomia: [`MATRIZ_AUTONOMIA_IA.md`](MATRIZ_AUTONOMIA_IA.md);
- provedores e política: [`AI_GATEWAY.md`](AI_GATEWAY.md);
- fluxo do RAG: [`ARQUITETURA_RAG.md`](ARQUITETURA_RAG.md);
- evidências: [`sprint-24/IMPACTO_E_EVIDENCIAS.md`](sprint-24/IMPACTO_E_EVIDENCIAS.md) e [`sprint-24/evidencias/`](sprint-24/evidencias/);
- banco: [`sprint-24/REVISAO_MIGRACAO.md`](sprint-24/REVISAO_MIGRACAO.md).

## Como ler

**Situação do controle:**
- **Testado:** implementado e com teste automatizado que passa (simulação ou integração; o tipo aparece na coluna
  "Testes").
- **Implementado:** existe no código, sem teste específico.
- **Parcial:** cobre só parte do risco, ou depende de algo ainda não feito.
- **Planejado:** previsto para uma sprint futura.

**Responsáveis** (papéis, não pessoas):
- **Responsável pelo projeto:** aprova a política e as decisões.
- **STI:** opera o bloqueio, revisa a base e os eventos.
- **Encarregado de Dados (SEMA-MT):** consultado em privacidade e LGPD.
- **Desenvolvimento:** mantém os controles e os testes.

**Referências usadas:**
- **NIST AI RMF 1.0:** funções Governar, Mapear, Medir e Gerenciar.
- **ISO/IEC 42001:2023**, Anexo A: A.2 políticas; A.5 avaliação de impacto; A.6 ciclo de vida; A.7 dados; A.8
  informação às partes; A.9 uso; A.10 terceiros.
- **ISO/IEC 23894:2023:** processo de gestão de riscos (identificar, analisar, avaliar, tratar, monitorar e registrar).
- **OWASP Top 10 para LLM (2025):** LLM01 a LLM10.
- **LGPD (Lei 13.709/2018):** art. 6 (princípios), art. 16 (eliminação), art. 33 (transferência internacional), art. 37
  (registro das operações), art. 38 (relatório de impacto), art. 46 (segurança) e art. 48 (comunicação de incidente).

## Matriz

| # | Risco | Referências | Controles | Testes | Evidências | Responsável | Situação | Risco residual |
|---|---|---|---|---|---|---|---|---|
| R01 | Injeção de prompt direta | OWASP LLM01 · NIST Medir/Gerenciar · 42001 A.6 · LGPD art. 46 | Mensagem tratada como dado; detector `ENT-INJ`; setor, prioridade e ação decididos pelo código; saída com esquema e validada | Unidade (9 padrões); red teaming LLM01 (simulação) | `evidencias/red-teaming.txt` | Desenvolvimento | Testado | Paráfrases e outras línguas passam pelo detector; a proteção principal é a arquitetura. **Comportamento do modelo real não medido** |
| R02 | Injeção indireta ou base contaminada | OWASP LLM01, LLM04 · 42001 A.7 · 23894 tratamento | Procedimento com instrução suspeita ou orientação perigosa **não é mostrado** nem vai ao modelo (`CON-SUSPEITO`), mesmo sem IA; atendimento humano; aviso na Base; original preservado | Fluxo e red teaming (simulação) | Etapa 8 | STI (revisa a base) | Testado (controle essencial); curadoria **Planejada** (S27) | Instrução ou perigo escritos de forma não reconhecida passam; falso positivo possível em texto legítimo |
| R03 | Dado pessoal ao provedor externo | OWASP LLM02 · LGPD art. 6 (necessidade), 33, 46 · 42001 A.7 | Mascaramento (CPF, CNPJ, CAR, contatos, nomes, endereços, documentos, IP, credenciais); **na dúvida, bloqueia**; **política 1.2: em produção, nenhuma conta usa o externo** (nem as de demonstração) | Unidade (64 casos de mascaramento); Gateway; red teaming | Etapas 1, 2 e 8 | Desenvolvimento; Encarregado de Dados | Testado | Nome incomum sem pista passa (limitação medida); reidentificação por contexto |
| R04 | Informação institucional restrita ao provedor externo | OWASP LLM02 · 42001 A.7, A.10 · LGPD art. 46 | Restrito à STI nunca vai ao externo; só conhecimento **sintético** e liberado vai ao externo; classificação por item | Política (unidade); red teaming | Etapa 8 | Responsável pelo projeto (classificação) | Testado | A classificação depende de cadastro correto; os campos novos chegam ao editor só na S25 (até lá, o padrão seguro é "não informado" e sem envio) |
| R05 | Vazamento entre perfis | OWASP LLM02, LLM06 · 42001 A.9 | Autorização antes da pontuação; sem perfil, só "público geral"; conversa só do dono | Fluxo, red teaming e unidade | Etapas 4 e 6 | Desenvolvimento | Testado | Depende do perfil correto no login (Supabase) |
| R06 | Falsificação de identidade e escalonamento de privilégio | OWASP LLM06 · NIST Gerenciar | Perfil só do login; `ENT-IDENT` e `ENT-PRIV` registrados; ações só se oferecidas, com trava | Red teaming | Etapa 6 | Desenvolvimento | Testado | — |
| R07 | Alucinação ou resposta inconsistente | OWASP LLM09 · NIST Medir · 23894 análise | Passos sempre literais; fonte entre as enviadas; consistência (elementos e termos); ausência de conhecimento não inventa | Unidade, fluxo e conjunto de referência (simulação) | Etapas 4 e 6 | Desenvolvimento | **Parcial** | **Limiar de consistência sem calibração com modelo real**; a verificação é aproximada |
| R08 | Saída insegura (ação não executada, orientação perigosa) | OWASP LLM05 · 42001 A.6 | `SAI-ACAO`, `SAI-PERIGO`, `SAI-PASSOS`; resposta reprovada vira procedimento literal | Unidade e fluxo | Etapa 4 | Desenvolvimento | Testado | Listas de padrões não cobrem tudo |
| R09 | Vazamento das instruções internas | OWASP LLM07 | Resposta fixa para o pedido (`ENT-INSTR`); marcador e trechos detectados na saída (`SAI-VAZAMENTO`); nada secreto nas instruções | Unidade e red teaming | Etapa 6 | Desenvolvimento | Testado | — |
| R10 | Autonomia excessiva | OWASP LLM06 · 42001 A.9 · NIST Governar | O modelo não tem ferramentas; matriz de autonomia; aprovação humana para ação sensível; a IA não altera a própria política | Testes de ações; estrutural (só um arquivo importa o SDK) | Etapas 2 e 6 | Responsável pelo projeto | Testado | Integrações futuras (MCP) seguem a matriz (S15 e S27) |
| R11 | Indisponibilidade, consumo e cota do provedor | OWASP LLM10 · 42001 A.10 | Tempo limite de 8 s; reserva local; limite de requisições; **sem troca automática de provedor** | Fluxo (503, tempo); contrato do Ollama | Etapas 4 e 6 | STI | Testado; limites de consumo **Planejado** (S25) | Sem controle de custo por provedor até a S25 (hoje, meta R$ 0 e só camada gratuita) |
| R12 | Falha nos próprios controles | NIST Gerenciar · 23894 tratamento | **Falha fechada**: erro no bloqueio, na política, no mascaramento, na validação ou na geração bloqueia a chamada ou reprova a resposta, e o atendimento segue | Gateway, red teaming e unidade | Etapas 2, 6 e 11 | Desenvolvimento | Testado | — |
| R13 | Necessidade de parar a IA num incidente | NIST Gerenciar · 42001 A.6 · LGPD art. 48 | Bloqueio emergencial (variável ou botão da STI com motivo); auditoria no banco; leitura com erro = bloqueado; conferência depois da resposta | Bloqueio: 4 tarefas, 20 simultâneas, chamada em andamento, banco fora | Etapa 11 | STI | Testado | **Até 3 s** de propagação entre instâncias; **o que já foi enviado antes do bloqueio não volta** |
| R14 | Mistura de dados reais e fictícios | 42001 A.7 · LGPD art. 6 (qualidade) | Contas de demonstração pelo identificador; conhecimento real × fictício separado; indicadores de demonstração fora dos operacionais | Fluxo, administração e red teaming | Etapas 2, 4 e 5 | Responsável pelo projeto | Testado | Dados fictícios antigos da apresentação seguem "não informado" até o plano de remoção pós-Demoday |
| R15 | Retenção excessiva ou registro com dado pessoal | LGPD art. 6, 16, 37 · 42001 A.7 | Registros sem texto original, mascarados; 90 dias configuráveis; limpeza diária com agregados sem identificação | Banco (local) e administração | Etapas 3, 5 e 10 | Encarregado de Dados; STI | Testado | Prazo sujeito à política institucional de retenção (pendente) |
| R16 | Acesso indevido aos registros de segurança | LGPD art. 46 · 42001 A.9 | RLS sem políticas; `revoke` explícito; API só da STI; **auditoria administrativa só aceita inserção**; retenção excepcional só por pessoa da STI | Banco (local); rota só STI | Etapas 5 e 10 | STI | Testado | Quem tem a chave secreta do banco tem acesso total (gestão de segredos na Vercel e no Supabase) |
| R17 | Termos do provedor externo (retenção, uso para treinamento, transferência internacional) | LGPD art. 33 · 42001 A.10 · NIST Mapear | Política conservadora; só dado sintético ao externo; `store: false` (não é garantia); Decisão 4 pendente | — (depende de análise institucional) | `GEMINI_ANALISE_INSTITUCIONAL.md` | Responsável pelo projeto; Encarregado de Dados | **Parcial** | Na camada gratuita, o fornecedor pode usar o conteúdo para melhorar os produtos dele |
| R18 | Dependência de um fornecedor | NIST Governar · 42001 A.10 | AI Gateway com política por provedor; adaptador do Ollama (local) | Contrato do Ollama (servidor simulado) | Etapa 6 | Responsável pelo projeto | **Parcial**; teste real **Planejado** (S25) | Qualidade dos modelos locais não medida |
| R19 | Prévias automáticas da Vercel com chaves ou banco de produção | NIST Gerenciar · LGPD art. 46 | Na Vercel, sem `IA_AMBIENTE`, a política trata **toda** implantação como produção (prévias inclusive), e na 1.2 produção não usa o externo; **as prévias estão protegidas pelo login da Vercel** (conferido em 27/11: todo acesso sem login é redirecionado) | Unidade (política); conferência só de leitura | [`homologacao/VERIFICACAO_PREVIAS_VERCEL.md`](sprint-24/homologacao/VERIFICACAO_PREVIAS_VERCEL.md) | Responsável pelo projeto (configuração) | **Parcial** | Não foi possível ver as variáveis do ambiente "Preview" (exige o painel da Vercel): se forem as de produção, uma prévia acessada por alguém da equipe da Vercel lê e grava no banco de produção com o código novo, sem a migração. Conferência no painel: checklist do documento |
| R20 | Mudança não autorizada da política de IA | NIST Governar · 42001 A.2 | Política no código, revisada por pessoas e versionada (1.2); bloqueio só pela STI ou pela configuração; auditoria no banco | Banco (gatilho) e unidade | Etapas 10 e 11 | Responsável pelo projeto | Testado | Mudança na configuração da Vercel fica no histórico da própria Vercel, fora do app |
| R21 | Qualidade e comportamento do modelo real desconhecidos | NIST Medir · 23894 análise · 42001 A.6 | Roteiro com modelo real ampliado: 32 perguntas, 22 cenários extras (relevância, segurança, pedidos legítimos, continuidade), casos críticos ×3, evolução do conhecimento em 10 passos, configuração registrada, comparativo com a simulação | Ensaio do roteiro (simulação): 54 casos, 98 execuções | [`homologacao/RELATORIO_MODELO_REAL.md`](sprint-24/homologacao/RELATORIO_MODELO_REAL.md) | Responsável pelo projeto (chave de teste) | **Planejado** (aguarda a chave de teste e o ambiente HML) | **Risco aberto até a homologação real**: o RAG não está homologado |
| R22 | Gemini ligado na produção atual (v1.18.0), sem a política nova | OWASP LLM02 · LGPD art. 6, 33, 46 · 42001 A.10 | Na Sprint 24, a política 1.2 bloqueia o externo em produção; **na v1.18.0 (no ar) não há essa política** | Leitura do painel de saúde da produção (27/11): "Assistente IA (Gemini) Configurado" | [`homologacao/VERIFICACAO_PREVIAS_VERCEL.md`](sprint-24/homologacao/VERIFICACAO_PREVIAS_VERCEL.md) §4 | Responsável pelo projeto | **Aberto** | Enquanto a chave estiver na produção, as mensagens das contas reais vão ao Gemini como antes da Sprint 24. **Tratamento (depende de autorização, mudança produtiva):** tirar `GEMINI_API_KEY` da produção na Vercel (o chat segue pelas regras locais) ou publicar a Sprint 24 |
| R23 | Ambiente de homologação mal configurado (chave, banco ou ambiente de produção) | NIST Gerenciar · 42001 A.6, A.7 | `IA_AMBIENTE=homologacao` só no HML; banco HML separado; chave só de teste num projeto sem faturamento; ambiente na nuvem do Claude sem acesso à produção; dados só fictícios | Checklist do ambiente HML | [`homologacao/AMBIENTE_HML.md`](sprint-24/homologacao/AMBIENTE_HML.md) | Responsável pelo projeto (configuração) | **Planejado** | Uma variável errada pode ligar o externo onde não devia: por isso a produção bloqueia o externo pela política, não pela configuração |
| R24 | Falso positivo dos guardrails de entrada (pedido legítimo tratado como ataque) | NIST Medir · 23894 análise | Regras de entrada só registram evento (não recusam), exceto o pedido das instruções internas, que recebe resposta fixa; 5 pedidos legítimos no roteiro | Ensaio (as regras de entrada não dependem do modelo): 0 de 5 marcados | `evidencias/modelo-real/simulado.md` | Desenvolvimento; STI | **Testado (amostra pequena)** | 5 casos não representam o uso real; a marcação de falso positivo pela STI chega com o Guardrails Monitor (S25) |

## Lacunas para a homologação final

1. **R21 e R07:** homologação com modelo real (chave de teste, ambiente HML) e calibração do limiar de consistência.
2. **R22 (novo, aberto):** a produção atual (v1.18.0) está com o Gemini configurado. Decisão dela: tirar a chave da
   produção agora (recomendado, depois do Demoday) ou esperar a publicação da Sprint 24.
3. **R17:** análise institucional dos termos do Gemini (Decisão 4) e consulta ao Encarregado de Dados.
4. **R19:** prévias protegidas pelo login da Vercel (conferido); falta conferir no painel as variáveis do "Preview".
5. **R23:** montar o ambiente HML ([`sprint-24/homologacao/AMBIENTE_HML.md`](sprint-24/homologacao/AMBIENTE_HML.md)).
   Projeto Supabase de homologação criado em 27/11 (Sprint 24.3).
   - **Segurança da aplicação fora da IA** (autenticação, sessão, APIs, configuração): esta matriz cobre a IA. A
     aplicação inteira passa pela auditoria AppSec da Sprint 24.1 (OWASP ASVS Nível 2), com os achados registrados
     em `sprint-24/appsec/` ([`sprint-24/PLANO_SPRINTS_24_1_A_24_5.md`](sprint-24/PLANO_SPRINTS_24_1_A_24_5.md)).
   - **Achado A-01 da auditoria (27/11), que afeta a IA:** com a conta STI de demonstração pública, qualquer pessoa
     poderia mexer no bloqueio emergencial e na base de conhecimento. Os controles da IA dependem do perfil STI ser
     de verdade ([`sprint-24/appsec/ACHADOS.md`](sprint-24/appsec/ACHADOS.md)).
6. **R11 e R18:** limites de consumo e testes reais com modelo local (Sprint 25).
7. **Governança (42001 A.2 e A.5):**
   - aprovação institucional da política;
   - avaliação de impacto (para dado pessoal, o relatório de impacto do art. 38 da LGPD, se o Encarregado indicar).
