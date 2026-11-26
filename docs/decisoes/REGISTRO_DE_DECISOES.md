# Registro de decisões do STI Atende

Decisões de negócio e de arquitetura tomadas pela responsável pelo projeto. Cada entrada registra a data, a decisão e
o que ela muda. Quando uma decisão substituir outra, a antiga fica aqui, marcada como substituída.

---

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

**Memória compartilhada.** O repositório é a fonte única de verdade. As skills `/carregar-contexto` e
`/atualizar-contexto` ainda não existem: até lá, usar o `CLAUDE.md`, este registro e os documentos de cada sprint.

**Plano da Sprint 24:** [`docs/sprint-24/PLANO_SPRINT_24.md`](../sprint-24/PLANO_SPRINT_24.md), aguardando aprovação.

### Pontos que ainda dependem dela

- Fluxos atuais do Gemini com o texto real dos usuários (classificação, "Entendi assim", perguntas da STI): manter,
  passando a mascarar (recomendado), ou desligar até a validação da Decisão 4?
- Rede para os testes com Ollama: liberar este ambiente, usar uma máquina da SEMA ou o computador da responsável?
- Descrição do projeto Jardim Seguro, para avaliar a integração.

---

## 25/11/2026: Decisões da auditoria do RAG (Sprint 23)

- Perguntas originais no Inspector, mascaradas, só STI, retenção configurável (90 dias).
- Procedimentos versionados; só desativar, nunca excluir, preservando o histórico.
- Registro das interações com o Gemini, minimizado e mascarado.
- Chamados resolvidos só viram conhecimento por curadoria com aprovação humana.
- Testes controlados em produção com contas de demonstração, sem abrir chamados.
