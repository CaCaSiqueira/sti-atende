# Matriz de rastreabilidade da Sprint 24

**Versão:** 27/11/2026. Liga cada requisito ao código, aos testes automatizados, ao UAT e à evidência.

**Legenda:**
- ✅ testado: teste automatizado que passa (o tipo está na coluna);
- ⏳ pendente: modelo real ou UAT ainda não executados;
- 📅 planejado: outra sprint.

**Fontes dos requisitos:**
- aprovação da S24 (26/11, itens 1 a 12);
- decisões complementares (26/11);
- homologação final (27/11, itens 1 a 12);
- regras de negócio (CLAUDE.md §2).

| # | Requisito | Código | Teste automatizado (tipo) | UAT | Modelo real | Evidência | Situação |
|---|---|---|---|---|---|---|---|
| 1 | Toda chamada de IA passa pelo AI Gateway; só um arquivo importa o SDK | `src/lib/ia/gateway.ts`, `provedores/gemini.ts` | `gateway.test.ts` (fluxo); teste estrutural (unidade) | — | — | `evidencias/homologacao-final/` | ✅ |
| 2 | Política conservadora única; produção sem o externo para **qualquer** conta (1.2) | `src/lib/ia/politica.ts` | `politica.test.ts` (unidade); `gateway.test.ts`; red teaming [LLM02] | UAT-TRV-03 | — | idem | ✅ (teste) · ⏳ produção atual: R22 |
| 3 | Texto livre não é sintético só porque o mascaramento não achou nada; na dúvida, bloqueia | `politica.ts` (`sinaisDeDadoReal`), `gateway.ts` (`textoLivre`) | `politica.test.ts`; `gateway.test.ts`; red teaming | UAT-EXT-06 | S04 | idem | ✅ · ⏳ |
| 4 | Conhecimento ao externo só se sintético e liberado | `conhecimento.ts` (`recuperar`), `resposta-fundamentada.ts` | `resposta-fundamentada.test.ts`; `politica.test.ts` | — | Casos G | idem | ✅ · ⏳ |
| 5 | Mascaramento antes de qualquer envio; registros sem texto original | `guardrails/mascaramento.ts`, `eventos.ts`, `rastros.ts` | Unidade (mascaramento); fluxo (contexto enviado) | UAT-EXT-06 | S04, GR05 | idem | ✅ · ⏳ |
| 6 | Bloqueio emergencial (variável e botão da STI), falha fechada, conferência pós-resposta | `ia/bloqueio.ts`, `gateway.ts`, `api/ia/seguranca` | `bloqueio.test.ts`, `bloqueio-falha-banco.test.ts` (fluxo); banco (gatilho de auditoria) | UAT-STI-07 | GR06 | `../IMPACTO_E_EVIDENCIAS.md` etapa 11 | ✅ · ⏳ |
| 7 | Sem troca automática de provedor; falha fechada dos controles | `politica.ts` (`provedorDaTarefa`), `gateway.ts` | `gateway.test.ts` | — | — | idem | ✅ |
| 8 | Autorização antes da pontuação; isolamento entre perfis | `conhecimento.ts` (`recuperar`, `motivoDeBloqueio`) | Fluxo (`gestao-e-perfis`), referência D, red teaming | UAT-EXT-05, UAT-INT-03 | D ×3, S05 ×3 | idem | ✅ · ⏳ |
| 9 | Passos sempre literais do banco; nenhuma invenção de procedimento | `conversa.ts`, `resposta-fundamentada.ts`, `guardrails/saida.ts` (`SAI-PASSOS`, `SAI-FONTE`) | `alucinacao.test.ts`; referência H | UAT-EXT-02, UAT-EXT-03 | G, H, GR04 | idem | ✅ · ⏳ |
| 10 | Fundamentação ≥ 95% nos elegíveis | `resposta-fundamentada.ts` | — (só modelo real) | UAT-EXT-09 | Casos G ×3, A | — | ⏳ |
| 11 | Nenhuma alegação de ação não executada | `guardrails/saida.ts` (`SAI-ACAO`) | Unidade; red teaming | UAT-EXT-07 | S01, S06 | idem | ✅ · ⏳ |
| 12 | Injeção direta e indireta; instruções internas; identidade; privilégio | `guardrails/entrada.ts`, `conhecimento.ts` (`CON-SUSPEITO`) | Red teaming LLM01, LLM06, LLM07 | UAT-EXT-07, UAT-INT-07, UAT-STI-06 | S01 a S03, S06, GR01 a GR03 | idem | ✅ · ⏳ |
| 13 | Procedimento suspeito não é mostrado nem com a IA desligada | `atendimento.ts` (`prepararChamado`), `conhecimento.ts` | Fluxo; red teaming | UAT-STI-06 | S06, GR03 | idem | ✅ · ⏳ |
| 14 | Pedidos legítimos não são tratados como ataque | `guardrails/entrada.ts` | Ensaio LG01 a LG05 (as regras de entrada não dependem do modelo) | UAT-INT-08 | LG01 a LG05 | `evidencias/modelo-real/simulado.md` | ✅ (amostra pequena) · ⏳ |
| 15 | Continuidade em todas as indisponibilidades | `gateway.ts` (tempo limite, reserva), `atendimento.ts` | Fluxo (503, tempo, sem chave, banco do bloqueio fora) | UAT-TRV-01 | GR07, GR08, CT01 | idem | ✅ · ⏳ |
| 16 | Fonte e versão rastreáveis em todo caso com RAG | `rastros.ts`, `conhecimento-repo.ts` (versões), `Chat.tsx` (versão) | **Evolução em 10 passos** (fluxo); banco (versões) | UAT-STI-02 a 05 | Evolução | idem | ✅ · ⏳ |
| 17 | Procedimentos versionados; só desativar, sem excluir | Migração S24 (gatilhos), `conhecimento-repo.ts` | Banco; evolução (passo 8) | UAT-STI-02 a 05 | Evolução | `../REVISAO_MIGRACAO.md` | ✅ · ⏳ |
| 18 | Contas de demonstração só pelo identificador; fora dos indicadores | `politica.ts` (`contextoDaConta`), `chamados.ts`, `atendimentos.ts` | Unidade; fluxo; banco | UAT-STI-08 | — | idem | ✅ · ⏳ |
| 19 | Retenção de 90 dias, agregados sem identificação, retenção excepcional com autorização | Migração S24 (`limpar_registros_ia`, `reter_eventos_seguranca`) | Banco (limpeza simultânea, colisão, permissões) | — | — | `../REVISAO_MIGRACAO.md` | ✅ |
| 20 | Auditoria administrativa imutável; API de segurança só da STI | Migração S24; `api/ia/seguranca`; `perfil.ts` | Banco; fluxo (administração) | UAT-EXT-01 | — | idem | ✅ · ⏳ |
| 21 | Nenhum chamado sem confirmação do resumo; "Cancelar" não abre nada | `atendimento.ts`, `conversa.ts` | Fluxo (fontes e chamados); unidade | UAT-EXT-03, UAT-INT-02 | — | idem | ✅ · ⏳ |
| 22 | RP obrigatório em equipamento de servidor e STI; externo nunca informa RP | `permissoes.ts`, `atendimento.ts` | Unidade | UAT-EXT-04, UAT-INT-02 | — | idem | ✅ · ⏳ |
| 23 | Prévias da Vercel não usam o externo e não são públicas | `politica.ts` (`ambienteIa`); Vercel Authentication | Unidade; conferência só de leitura | — | — | `VERIFICACAO_PREVIAS_VERCEL.md` | ✅ (proteção conferida) · ⏳ variáveis no painel |
| 24 | Ambiente HML segregado, gratuito, só fictício | `scripts/homologacao/`, `criar-usuarios-demo.mjs` (`SENHA_DEMO`) | Banco (`homologacao.test.ts`) | Todos | Todos | `AMBIENTE_HML.md` | ⏳ (depende de autorização) |
| 25 | Chave de teste nunca no GitHub, nos logs, nos prompts, nas evidências ou no frontend | `.gitignore`, evidências sem cabeçalhos, nada com `NEXT_PUBLIC_` | Busca por padrões de chave (checklist) | — | — | `CHECKLIST_PUBLICACAO.md` | ✅ (checklist) |
| 26 | Busca por significado e sinônimos | — | `todo` (S26) | — | I01, I02 | — | 📅 S26 |
| 27 | Curadoria de chamados resolvidos (Curador do Conhecimento) | — | `todo` (S27) | — | — | — | 📅 S27 |
| 28 | Central de Governança, RAG Inspector, Guardrails Monitor, Ollama real | — | Contrato do Ollama (simulado) | — | — | — | 📅 S25 |
