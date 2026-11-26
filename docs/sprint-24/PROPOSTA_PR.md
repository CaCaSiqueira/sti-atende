# Proposta de pull request: Sprint 24 (não aberto)

**Situação:** proposta. O PR só será aberto **com autorização expressa da responsável**, depois do Demoday (27/11/2026)
e da homologação. Antes de abrir, conferir que a `main` remota está contida no branch
(`git merge-base --is-ancestor origin/main HEAD`).

**De** `sprint-24` **para** `main`. **Título:** `feat: Sprint 24 com RAG fundamentado, AI Gateway e AI Guardrails`

## Ordem de publicação (cada passo depende de autorização)

1. Ok do SQL da migração `supabase/migrations/20261126120000_sprint24.sql`. A migração só acrescenta e **altera 3
   registros de produção**: os procedimentos fictícios da apresentação recebem a classificação "demonstração" e o envio
   externo permitido.
2. Aplicar a migração no Supabase (`apply_migration`) e conferir as tabelas, o RLS e os avisos de segurança.
3. Configurar na Vercel `IA_CONTAS_DEMONSTRACAO` com os ids das 3 contas de demonstração. A política conservadora
   (1.1) é o padrão e a única: em produção, conta real não usa o Gemini.
4. Fazer o merge do PR. A Vercel publica.
5. Conferir em produção sem abrir chamados, com as contas de demonstração:
   - `/api/health` com a versão nova;
   - resposta fundamentada;
   - cartão "Segurança da IA";
   - eventos e rastros no banco (consultas só de leitura).
6. Primeiro teste com modelo real (Gemini) usando só conta de demonstração e conhecimento fictício. Calibrar o limiar
   de consistência.
7. Ela cria a tag pelo Codespaces.

**Reversão:** primeiro o bloqueio emergencial (ou `IA_PROVEDOR=nenhum`), depois voltar o código.
- **Não voltar à v1.18.0 com a chave do Gemini ativa**: ela envia o texto sem mascaramento.
- Script do banco só em último caso: `docs/sprint-24/reversao_banco_sprint24.sql`.

## Descrição proposta

### O que muda
- **Todas as chamadas de IA passam pelo AI Gateway:**
  - controles: bloqueio emergencial, política em 5 dimensões, mascaramento, tempo limite, validação e registro;
  - falha fechada em qualquer controle;
  - sem troca automática de provedor.
- **AI Guardrails v1:**
  - entrada: mascaramento, senha, injeção, instruções internas, identidade e privilégio;
  - recuperação: autorização antes da pontuação, bloqueio sem perfil, real × demonstração, POP prevalece;
  - saída: fontes, consistência, passos próprios, ação, perigo, vazamento.
- **RAG fundamentado:** a IA só explica; os passos são os do banco; o chat mostra o selo e a versão.
- **Versões e histórico dos procedimentos**, gravados pelo banco.
- **Registros e operação:**
  - eventos de segurança e rastros sem texto, com retenção de 90 dias, agregados, retenção excepcional e auditoria
    das consultas;
  - cartão "Segurança da IA" e API só da STI;
  - limpeza pelo agendamento diário.
- **Contas de demonstração** pelo identificador, fora dos indicadores operacionais (regras dos indicadores na versão 4).
- **Ajustes:**
  - o CAR não afirma mais procedimento inexistente;
  - as perguntas da Inteligência mandam apelidos dos analistas;
  - os rótulos não citam o provedor.
- **Adaptador Ollama** (só contrato).

### Testes

| Suíte | Tipo | Resultado |
|---|---|---|
| `npm test` | Unidade | Todos aprovados |
| `npm run test:rag` | Simulação (atendimento real em memória, modelo substituído) | Aprovados; 4 `todo` das Sprints 26 e 27 |
| `npm run test:seguranca` | Simulação (red teaming, OWASP LLM) | 29 aprovados; 2 limitações conhecidas |
| `npm run test:banco` | Integração (Postgres local) | Todos aprovados |
| Navegador | Integração (modo demonstração, modelo simulado) | 13 de 13 |
| **Modelo real** | — | **Não executado** |

**O RAG não está homologado com modelo real.**

### Riscos residuais
Ver `docs/SEGURANCA_IA.md` §4, principalmente:
- nomes de pessoas e endereços sem número não são mascarados;
- base contaminada aparece literalmente;
- limiar de consistência sem calibração;
- detecção de "texto possivelmente real" por padrão de texto;
- bloqueio leva até 15 s entre instâncias.

### Documentos
`docs/sprint-24/IMPACTO_E_EVIDENCIAS.md`, `docs/AI_GUARDRAILS.md`, `docs/AI_GATEWAY.md`, `docs/ARQUITETURA_RAG.md`,
`docs/SEGURANCA_IA.md` e `docs/MATRIZ_AUTONOMIA_IA.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
