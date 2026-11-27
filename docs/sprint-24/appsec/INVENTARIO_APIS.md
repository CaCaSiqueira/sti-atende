# Inventário das APIs (OWASP API9)

**Sprint 24.1, 27/11/2026, branch `sprint-24`.** São 29 arquivos de rota em `src/app/api/`.

**Atualizado na Sprint 24.2:** rotas de troca de senha e MFA, lista por POST e saúde restrita. O proxy também recusa
pedidos que alteram dados vindos de outra origem, encerra a sessão vencida e exige o MFA da STI.

**Camadas de proteção:**
1. **Proxy** (`src/proxy.ts`): exige login em tudo, exceto `/login`, `/api/auth/login`, `/api/health` e os arquivos
   do app instalável. Barra quem não é STI nos prefixos `ROTAS_STI` (`src/lib/perfil.ts`) com 403.
2. **Rota:** `sessaoDaApi()` (segunda checagem do login), regra de perfil ou de dono, validação zod e limite por IP
   (`permitir`, contado no banco).
3. **Banco:** RLS ligado e sem políticas. Só o servidor, com a chave secreta, lê e grava.

**Legenda da coluna "Quem":**
- **todos** = qualquer perfil logado;
- **dono** = só os próprios dados (STI vê tudo);
- **STI (proxy)** = barrado no proxy e na rota;
- **STI (rota)** = barrado só na rota.

| Rota | Métodos | Quem | Entrada validada | Limite por IP | Dados e observações |
|---|---|---|---|---|---|
| `/api/auth/login` | POST | Público | zod (e-mail, senha de 6 a 200) | 10/min | Mensagem genérica no erro. A-06, A-20 |
| `/api/auth/logout` | POST | Logado | — | — | Encerra todas as sessões da conta; `Clear-Site-Data` (24.2) |
| `/api/auth/senha` | POST | Logado (STI com MFA) | zod + política de senha | 5 a cada 15 min | Troca de senha: senha atual conferida à parte; encerra as outras sessões (24.2) |
| `/api/auth/mfa` | GET | STI logada | — | — | Situação do MFA (nível, fator confirmado) (24.2) |
| `/api/auth/mfa/inscrever` | POST | STI logada | — | 5 a cada 15 min | Inscreve o aplicativo autenticador (só sem fator confirmado) (24.2) |
| `/api/auth/mfa/verificar` | POST | STI logada | zod (6 dígitos) | 10 a cada 5 min | Confere o código e eleva a sessão ao segundo fator (24.2) |
| `/api/eu` | GET | Logado | — | — | Id, nome, e-mail e perfil do próprio usuário (`no-store`). A-14 |
| `/api/health` | GET | **Público** (resumo) / STI com MFA ou agendamento (detalhes) | — | Limpeza no máximo 1 a cada 6 h; com `CRON_SECRET`, só pelo agendamento | Público: status, versão e hora (24.2, A-11) |
| `/api/chat` | POST | todos | zod (até 1.000 caracteres, uuid) | 15/min | Conversa só do dono; guardrails da IA |
| `/api/chat/acao` | POST | todos (dono da conversa) | zod (lista fechada de ações) | 20/min | Só ação oferecida na última resposta; trava de clique duplo |
| `/api/chamados` | POST | todos | zod (assunto, descrição, categoria, RP, serviço) | 10/min | Campos extras descartados (teste). RP só em hardware de interno |
| `/api/chamados/lista` | **POST** (24.2) | dono / STI | zod no corpo (busca até 100, enums, página até 10.000) | 60/min | Visão reduzida para quem não é STI; a busca não vai mais no endereço (A-25) |
| `/api/chamados/[id]` | PATCH | dono (RP) / STI (status, assumir) | zod | 30/min | 404 para chamado de outra pessoa (teste) |
| `/api/chamados/[id]/anexos` | POST | dono (aberto) / STI | Bytes (PNG, JPEG, WebP), tamanho e 3 por chamado | 12/min | 404/403/413/415 (testes). A-17 |
| `/api/anexos/[id]` | GET | quem vê o chamado | uuid | 120/min | Bucket privado, `no-store`, `nosniff`. A-08 |
| `/api/chamados/[id]/categoria` | PUT | **STI (rota)** | zod | Limite de alterações | Fora dos prefixos do proxy: só a rota barra (403, teste) |
| `/api/catalogo` | GET, POST | STI (proxy) | zod | 30/min | Catálogo de serviços |
| `/api/catalogo/[id]` | PUT | STI (proxy) | zod | 30/min | — |
| `/api/catalogo/testar` | POST | STI (proxy) | zod | 30/min | — |
| `/api/conhecimento` | GET, POST | STI (proxy) | zod | 30/min | Procedimentos, com versões |
| `/api/conhecimento/[id]` | PUT | STI (proxy) | zod | 30/min | Só desativa, não exclui |
| `/api/conhecimento/testar` | POST | STI (proxy) | zod | 30/min | Aviso de conteúdo suspeito |
| `/api/categorias` | GET, POST | STI (proxy) | zod | Limite de alterações | Categorias técnicas |
| `/api/categorias/[id]` | PUT | STI (proxy) | zod | Limite de alterações | — |
| `/api/categorias/sugerir` | POST | STI (proxy) | — | 5/min | Recalcula sugestões |
| `/api/categorias/testar` | POST | STI (proxy) | zod | 30/min | — |
| `/api/inteligencia/opcoes` | GET | STI (proxy) | — | 30/min | Filtros (apelidos dos analistas) |
| `/api/inteligencia/consulta` | POST | STI (proxy) | zod | 30/min | Indicadores |
| `/api/inteligencia/pergunta` | POST | STI (proxy) | zod (formulário fixo; nunca SQL) | 12/min | Pedidos de alterar dados recusados antes da IA |
| `/api/inteligencia/agente` | POST | STI (proxy) | zod | 30/min | Efetividade do agente |
| `/api/orquestracao` | GET | STI (proxy) | — | 60/min | Agentes e saúde |
| `/api/orquestracao/simular` | POST | STI (proxy) | zod | 10/min | Testar a orquestração |
| `/api/ia/seguranca` | GET, POST | STI (proxy e rota) | zod (bloquear, desbloquear, reter, liberar) | 30/min (ler), 10/min (mudar) | Bloqueio emergencial e retenção; cada uso vai para a auditoria |

**Serviços externos que o servidor chama** (ASVS V13.1.1):
- **Supabase**, por HTTPS:
  - Auth, com a chave publicável;
  - banco e armazenamento, com a chave secreta.
- **Gemini**, por HTTPS e só pelo AI Gateway: em produção, bloqueado pela política 1.2.
- **Ollama:** só com `OLLAMA_URL` configurado. Não usado; fica para a S25 (A-18).

**Nada é chamado a partir de URL informada pelo usuário.**

**Sem documentação pública de API.** Não há OpenAPI, e nada fica exposto além das rotas acima (V13.4.5).
