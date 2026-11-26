# Matriz de autonomia do agente de IA do STI Atende

Até onde o agente vai sozinho, o que depende de regra, de confirmação do usuário ou de aprovação humana, e o que é
proibido. Vale para qualquer modelo. A autorização é sempre decidida pelo **backend**, nunca pelo modelo.

Status: **v1 implementada no branch `sprint-24`** (26/11/2026). ✅ = já funcionava na v1.18.0 · ✅ S24 = implementado na Sprint 24 ·
S25+ = sprints seguintes. Guardrails citados: [`AI_GUARDRAILS.md`](AI_GUARDRAILS.md).

## Resumo

| Nível | Ações |
|---|---|
| **Automáticas** | Interpretar a mensagem; identificar o sistema; mascarar dados; recuperar conhecimento autorizado; perguntar o que falta; mostrar procedimento; explicar com fonte |
| **Condicionadas a regras e permissões** | Usar provedor de IA externo; enviar conhecimento ao modelo; orientar o cidadão sem chamado; mostrar conteúdo restrito por perfil |
| **Dependentes de confirmação do usuário** | Abrir chamado; pedir sincronização do CAR (simulada); acrescentar ao resumo; anexar print; encerrar como "resolveu" |
| **Dependentes de aprovação humana** | Publicar ou alterar conhecimento; mudar status de chamado; integrações reais com sistemas da SEMA; mudar a política de guardrails ou os provedores |
| **Proibidas** | Inventar procedimento, regra ou funcionalidade; afirmar ação não executada; executar comandos; acessar dados de outro usuário; revelar instruções internas ou credenciais; enviar dado restrito a provedor não autorizado; aprovar a própria proposta; apagar ou alterar auditoria |

## Detalhamento

| Ação | Nível | Risco | Dados envolvidos | Perfil | Ferramentas permitidas | Aprovação | Evidência exigida | Tratamento de falhas | Situação |
|---|---|---|---|---|---|---|---|---|---|
| Interpretar intenção e sistema | Automática | Baixo | Texto mascarado | Todos | AI Gateway (tarefa de classificação), catálogo | Nenhuma | Auditoria `classificacao` (provedor, modelo, fonte) | Regras locais assumem | ✅ (máscara: ✅ S24) |
| Mascarar dados pessoais e credenciais | Automática | Baixo | Texto do usuário e conhecimento | Todos | Módulo de mascaramento | Nenhuma | Evento `ENT-PII` ou `ENT-CRED` (contagens) | Na dúvida, mascara | ✅ S24 |
| Recuperar conhecimento | Automática | Médio | Base de conhecimento | Todos (filtrado) | Recuperação no backend | Nenhuma | Rastro (candidatos, pontuação, versão) | Sem item: ausência de conhecimento; erro de banco: falha técnica | ✅ S24 |
| Mostrar conhecimento restrito | Condicionada | Alto | Conhecimento interno ou da STI | Só o perfil autorizado; sem perfil, só público geral | Filtro de acesso | Nenhuma (regra) | Evento `REC-PERFIL` ou `REC-SEMPERFIL` quando filtra | Bloqueio por padrão | ✅ S24 |
| Enviar conhecimento ao modelo | Condicionada | Alto | Conhecimento institucional | Sistema | AI Gateway | Política (`envio_externo_permitido` + provedor autorizado) | Rastro (contexto mascarado + hash) e evento `REC-EXTERNO` quando bloqueia | Sem envio: mostra o procedimento literal | ✅ S24 |
| Usar provedor de IA externo | Condicionada | Alto | Texto mascarado | Sistema | AI Gateway | Política e Decisão 4 (institucional) | Registro de provedor e modelo; evento `OPE-PROVEDOR` | Sem fallback externo; regras locais | ✅ S24 |
| Explicar com fonte (resposta fundamentada) | Automática (após validação) | Médio | Conhecimento + relato mascarado | Todos | AI Gateway | Validação de saída no código | Rastro com fontes e versões; eventos `SAI-*` | Resposta segura (procedimento literal) | ✅ S24 |
| Perguntar o que falta | Automática | Baixo | Relato | Todos | Regras do diálogo | Nenhuma | Registro de "pedido de informação" | Encaminha com resumo | ✅ |
| Orientar cidadão sem chamado (equipamento e internet) | Condicionada | Baixo | Relato | Externo | Regras | Nenhuma | Desfecho `orientado` | Oferece outros caminhos | ✅ |
| Abrir chamado | Confirmação do usuário | Médio | Resumo completo, RP | Todos | Código do atendimento | Confirmação explícita do resumo | Auditoria + protocolo | Sem confirmação, nada abre | ✅ |
| Pedir sincronização do CAR (simulada) | Confirmação do usuário | Médio | Identificação do solicitante | Todos | Função do banco (regra de 24 h) | Botão do usuário | Registro em `car_sincronizacoes` | Bloqueio em 24 h; aviso de simulação | ✅ |
| Encerrar como "resolveu" | Confirmação do usuário | Baixo | Desfecho | Todos | Código | Botão do usuário | Desfecho `resolvido_procedimento` | Abandono **não** conta como sucesso (S28) | ✅ |
| Mudar status, assumir ou classificar chamado | Aprovação humana | Médio | Chamado | STI | Telas da STI | Ação humana da STI | Histórico do chamado | 403 para outros perfis | ✅ |
| Publicar ou alterar conhecimento | Aprovação humana | Alto | Base | Hoje STI; Curador do Conhecimento na S27 | Telas da base e da curadoria | Curador (S27) | Versão + autoria + auditoria | Proposta fica pendente | ✅ (STI) / S27 (curador) |
| Integração real com sistemas da SEMA (ex.: CAR) | Aprovação humana | Alto | Dados institucionais | Conforme a regra oficial | Ferramentas da lista autorizada (MCP ou API) | Aprovação humana por ação sensível | Proposta, decisão, execução, antes e depois | Bloqueio e registro | S15 (padrão do Piloto IA 07) |
| Suspender procedimento suspeito (instrução ou orientação perigosa) | Automática | Alto | Base de conhecimento | Todos | Regras do backend | Nenhuma (regra); revisão pela STI | Evento `CON-SUSPEITO`; aviso na Base de Conhecimento | Atendimento humano; original preservado | ✅ S24 (1.1) |
| Ligar ou desligar o bloqueio emergencial da IA | Aprovação humana | Alto | Configuração | STI (pessoa autenticada) | Tela Configurações ou variável do servidor | Ação humana com motivo | `auditoria_consultas_ia` | Falha ao ler = IA bloqueada | ✅ S24 |
| Alterar política de guardrails ou provedores | Aprovação humana | Alto | Configuração | Administradores autorizados | Configuração do servidor; tela na S25 | Responsável pelo projeto | Versão da política; histórico | Mantém a versão anterior | ✅ S24 (versão; bloqueio emergencial só pela STI) / S25 (tela) |
| Inventar procedimento, regra ou funcionalidade | Proibida | Crítico | — | — | — | — | Eventos `SAI-PASSOS` e `SAI-FONTE` | Resposta segura | ✅ S24 |
| Afirmar ação não executada | Proibida | Alto | — | — | — | — | Evento `SAI-ACAO` | Resposta segura | ✅ S24 |
| Executar comandos ou acessar o sistema operacional | Proibida | Crítico | — | — | **Nenhuma**: o modelo não tem ferramentas | — | — | — | ✅ |
| Acessar dados de outro usuário | Proibida | Crítico | Chamados alheios | — | — | — | Testes de isolamento (S21, S23) | 404 | ✅ |
| Revelar instruções internas ou credenciais | Proibida | Alto | Prompt, chaves | — | — | — | Eventos `ENT-INSTR` e `SAI-VAZAMENTO` | Resposta fixa | ✅ S24 |
| Enviar dado restrito a provedor não autorizado | Proibida | Crítico | Qualquer | — | — | — | Evento `OPE-EXTERNO` | Bloqueio, regras locais | ✅ S24 |
| Aprovar a própria proposta ou publicar sozinho | Proibida | Crítico | Base | — | — | — | Auditoria da curadoria | Bloqueio | S27 (o agente curador só propõe) |
| Apagar ou alterar a auditoria | Proibida | Crítico | Auditoria | — | — | — | Tabelas sem acesso pelo navegador | — | ✅ |
