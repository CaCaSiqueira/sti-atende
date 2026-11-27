export type StatusSprint = "concluida" | "em_andamento" | "pendente";

export interface Sprint {
  numero: number;
  titulo: string;
  entrega: string;
  status: StatusSprint;
}

/** Fonte única do Plano de Entrega exibido em Configurações. Atualize ao fechar cada sprint. */
export const SPRINTS: Sprint[] = [
  {
    numero: 0,
    titulo: "Protótipo e arquitetura",
    entrega: "Protótipo navegável, regras de negócio e stack gratuita definida.",
    status: "concluida",
  },
  {
    numero: 1,
    titulo: "Setup",
    entrega: "Next.js 16, TypeScript, Tailwind, Git/GitHub e rota /api/health.",
    status: "concluida",
  },
  {
    numero: 2,
    titulo: "Front-end responsivo",
    entrega: "Telas do protótipo em React, roteamento N1 testado e Saúde do Sistema ao vivo.",
    status: "concluida",
  },
  {
    numero: 3,
    titulo: "Cérebro do agente (back-end)",
    entrega: "Supabase com RLS, IA Gemini com fallback para regras, SLA calculado e limite de 24h do CAR no servidor.",
    status: "concluida",
  },
  {
    numero: 4,
    titulo: "Refinamento e deploy",
    entrega: "Login por perfil (interno e externo) com proxy, deploy na Vercel em São Paulo e testes de permissão.",
    status: "concluida",
  },
  {
    numero: 5,
    titulo: "Atendimento por perfil",
    entrega: "Perfis externo, interno e STI; RP do equipamento; print do erro; STI assume e muda o status do chamado.",
    status: "concluida",
  },
  {
    numero: 6,
    titulo: "Histórico e solução",
    entrega: "Histórico do chamado, nota de solução obrigatória ao concluir, filtros da STI e banco sempre ativo (cron diário).",
    status: "concluida",
  },
  {
    numero: 7,
    titulo: "Proteções de produção",
    entrega: "Limites de requisição no banco (valem para todas as instâncias) e sistema bloqueado sem configuração completa.",
    status: "concluida",
  },
  {
    numero: 8,
    titulo: "Prova de execução dos testes",
    entrega: "Verificação automática no GitHub (testes, tipos, lint, build) e banco de teste que aplica as migrações e testa as funções.",
    status: "concluida",
  },
  {
    numero: 9,
    titulo: "Sincronização do CAR confiável",
    entrega: "Regra de 24h atômica no banco, estados solicitada/em processamento/concluída e aviso de simulação sem a integração real.",
    status: "concluida",
  },
  {
    numero: 10,
    titulo: "Ajustes do teste com usuários",
    entrega: "Sugestões do chat por perfil, sistemas do público (SIGA, SIMLAM, SISFLORA) na CSTI, RP obrigatório em hardware e legendas da Visão Geral.",
    status: "concluida",
  },
  {
    numero: 11,
    titulo: "Agentes e orquestração",
    entrega: "Agentes com estado ao vivo, diagrama do fluxo e 'Testar a orquestração' na Saúde do Sistema, com a mesma decisão do chat.",
    status: "concluida",
  },
  {
    numero: 12,
    titulo: "Equipamento do cidadão",
    entrega: "Equipamento e internet do usuário externo não viram chamado: o sistema orienta em linguagem simples.",
    status: "concluida",
  },
  {
    numero: 13,
    titulo: "Conversa com estado",
    entrega: "O agente lembra a conversa, responde de forma estruturada, só executa ações que ofereceu e registra auditoria.",
    status: "concluida",
  },
  {
    numero: 14,
    titulo: "Catálogo de serviços e intenções",
    entrega: "Catálogo configurável pela STI (sinônimos, perguntas, ações, responsáveis, SLA), erros de digitação tolerados e pergunta do sistema quando falta.",
    status: "concluida",
  },
  {
    numero: 15,
    titulo: "Fluxo do CAR (próxima etapa do MVP)",
    entrega: "Etapas do CAR, número do CAR validado e regra por cadastro. Aguarda o formato oficial do número e a decisão sobre a sincronização sem integração.",
    status: "pendente",
  },
  {
    numero: 16,
    titulo: "Base de conhecimento e chamado preparado",
    entrega: "Pergunta a mensagem de erro, oferece o procedimento oficial cadastrado e só abre o chamado depois que o usuário confirma o resumo.",
    status: "concluida",
  },
  {
    numero: 17,
    titulo: "Inteligência de Chamados: modelo analítico",
    entrega: "Regras dos indicadores documentadas e testadas, atendimentos do agente com desfecho e API de indicadores para a STI.",
    status: "concluida",
  },
  {
    numero: 18,
    titulo: "Inteligência de Chamados: tela",
    entrega: "Filtros, 8 cartões, 5 gráficos interativos e tabela detalhada (ordenação, paginação e busca).",
    status: "concluida",
  },
  {
    numero: 19,
    titulo: "Erros e recorrência",
    entrega: "Categorias técnicas validadas pela STI, classificação sugerida com correção humana, recorrência e chamados parecidos.",
    status: "concluida",
  },
  {
    numero: 20,
    titulo: "Perguntas em linguagem natural",
    entrega: "“O que você deseja saber sobre os chamados?”: a IA monta uma consulta estruturada e validada, nunca SQL.",
    status: "concluida",
  },
  {
    numero: 21,
    titulo: "Efetividade do agente e validação",
    entrega: "Indicadores do agente, teste de desempenho com 5 mil chamados e revisão de segurança.",
    status: "concluida",
  },
  {
    numero: 22,
    titulo: "App no celular",
    entrega: "Instalável no Android e no iPhone, barra de abas no celular e tela “Sem conexão”.",
    status: "concluida",
  },
  {
    numero: 23,
    titulo: "Auditoria do RAG",
    entrega: "Testes do atendimento real (o que vai para a IA), homologação, produção controlada e arquitetura revisada.",
    status: "concluida",
  },
  {
    numero: 24,
    titulo: "RAG funcional com AI Guardrails",
    entrega: "Respostas fundamentadas e consistentes com a base, AI Gateway, bloqueio emergencial, mascaramento, versões e eventos de segurança. Implementada e revisada; falta a homologação com modelo real; publicação com autorização, depois do Demoday.",
    status: "em_andamento",
  },
  {
    numero: 25,
    titulo: "RAG Inspector e Guardrails Monitor",
    entrega: "Tela única de observabilidade (RAG e segurança), provedores de IA e teste com modelos locais.",
    status: "pendente",
  },
  {
    numero: 26,
    titulo: "Busca híbrida",
    entrega: "Sinônimos, pontuação por campo e avaliação medida de embeddings.",
    status: "pendente",
  },
  {
    numero: 27,
    titulo: "Gestor do Conhecimento",
    entrega: "Propostas a partir de chamados resolvidos, com aprovação de analista da STI.",
    status: "pendente",
  },
  {
    numero: 28,
    titulo: "Indicadores reais",
    entrega: "Efetividade e resolutividade com dados reais, ou o aviso de dados insuficientes.",
    status: "pendente",
  },
  {
    numero: 29,
    titulo: "Avaliação automatizada",
    entrega: "Conjunto de referência e medição contínua da qualidade das respostas.",
    status: "pendente",
  },
];
