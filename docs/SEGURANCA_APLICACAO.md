# Segurança da aplicação: regras documentadas (OWASP ASVS 5.0, nível 2)

**Desde a Sprint 24.2 (27/11/2026)**, achado A-22 da auditoria AppSec. Este documento reúne o que o ASVS pede **por
escrito**. A segurança da IA está em [`AI_GUARDRAILS.md`](AI_GUARDRAILS.md) e [`SEGURANCA_IA.md`](SEGURANCA_IA.md); o
processo contínuo, em [`DEVSECOPS.md`](DEVSECOPS.md). **Nenhum controle é infalível.**

## 1. Validação de entrada e regras de negócio (V2.1.1, V2.1.2, V2.1.3)

- **Toda entrada é validada no servidor** com zod (formato, tamanho, listas permitidas). Campos não previstos são
  descartados. A validação na tela é só conveniência.
- **Regras combinadas** (código em `src/lib/permissoes.ts` e `src/lib/historico.ts`, regras no CLAUDE.md §2):
  - o RP só existe em chamado de hardware de servidor ou da STI, só com números, e o externo nunca informa;
  - concluir um chamado exige a nota de solução;
  - o chamado do chat só abre depois de o usuário confirmar o resumo;
  - a ação do chat só vale se foi oferecida na última resposta, com trava contra clique duplo.
- **Limites por usuário e globais:**
  - pedidos por minuto por IP em cada rota, contados no banco ([`sprint-24/appsec/INVENTARIO_APIS.md`](sprint-24/appsec/INVENTARIO_APIS.md));
  - CAR: 1 pedido a cada 24 h por solicitante, decidido no banco;
  - 3 prints por chamado;
  - mensagem do chat com até 1.000 caracteres.

## 2. Upload de arquivos (V5.1.1)

| Item | Regra |
|---|---|
| Onde | Só prints de erro em chamados (`/api/chamados/[id]/anexos`) |
| Tipos | PNG, JPEG e WebP, **conferidos pelos bytes** (`src/lib/imagem.ts`); SVG e outros são recusados |
| Tamanho | Até 4 MB por arquivo (`TAMANHO_MAX_ANEXO`, abaixo dos 4,5 MB da Vercel); 3 por chamado; sem arquivos compactados |
| Guarda | Bucket privado `prints`, nome gerado pelo sistema (o nome do usuário é ignorado) |
| Entrega | Só para quem vê o chamado; `Content-Security-Policy: default-src 'none'; sandbox`, `nosniff`, `no-store` e `Content-Disposition` com nome gerado |
| Antivírus | Não há (exceção formal proposta: A-17) |

## 3. Autenticação (V6.1.1, V6.1.2, V6.1.3)

- **Um só caminho de login:** e-mail e senha no Supabase Auth. As contas são criadas pela STI. Não há cadastro
  aberto no app.
- **Contra tentativa e erro:**
  - 10 tentativas por minuto por IP no login;
  - os limites do próprio Supabase;
  - mensagem genérica ("e-mail ou senha incorretos");
  - cada tentativa vai para os eventos de segurança.
- **Senha nova** (troca em "Minha conta", `src/lib/senha.ts`):
  - de 8 a 64 caracteres, no máximo 72 bytes (o bcrypt do Supabase só usa 72), recomendado 15 ou mais;
  - sem regras de composição;
  - fora das 3.000 senhas mais usadas (SecLists);
  - sem o próprio e-mail;
  - sem estas palavras do contexto: **sema, siga, simlam, sisflora, sigpas, matogrosso, cuiaba, atende, senha,
    password, admin, usuario, demo, teste**.
- **Troca de senha:**
  - pede a senha atual;
  - encerra as outras sessões da conta;
  - nunca registra a senha.
- **Senha esquecida:** a STI redefine pelo painel do Supabase, **depois de confirmar a identidade** da pessoa (por um
  canal oficial da SEMA). Não há recuperação automática por e-mail nesta versão.
- **MFA (aplicativo autenticador, TOTP):**
  - obrigatório para o perfil STI: sem o segundo fator, a STI só vê a tela do MFA;
  - opcional e não oferecido aos demais perfis, por decisão de 27/11;
  - perdeu o celular: a STI apaga o fator no painel do Supabase depois de confirmar a identidade, e a pessoa inscreve
    de novo;
  - **o MFA por TOTP precisa estar ligado no projeto Supabase** (Authentication → Multi-Factor).
- **Contas de demonstração:**
  - não têm acesso rápido nem senha no código;
  - a senha vem de `SENHA_DEMO`, com pelo menos 15 caracteres, fora do GitHub;
  - na produção, o destino delas depende de decisão da responsável (A-01).
- **Senhas vazadas (V6.2.12):** a proteção do Supabase é de plano pago (exceção registrada).

## 4. Sessão (V7.1.1, V7.1.2)

| Regra | Valor | Onde |
|---|---|---|
| Duração máxima desde o login | **8 horas** (configurável: `SESSAO_MAX_HORAS`, de 1 a 24) | `src/lib/sessao.ts`, `src/proxy.ts` |
| Saída por inatividade | **1 hora sem uso** (configurável: `SESSAO_INATIVIDADE_MIN`, de 5 a 480) | Idem; cookie de atividade só do servidor |
| Cookie da sessão | `__Host-sti-sessao` (em produção), `httpOnly`, `Secure`, `SameSite=Lax`, validade de até 8 h | `opcoesCookieSessao`, `limitarValidade` |
| Sessões simultâneas | Sem limite de quantidade | — |
| Encerrar sessões | **"Sair" encerra todas as sessões da conta**; a troca de senha encerra as outras; a STI encerra as de qualquer conta pelo painel do Supabase | `/api/auth/logout`, `/api/auth/senha` |
| Saída | Apaga o cookie e pede ao navegador para limpar o que guardou (`Clear-Site-Data`) | `/api/auth/logout` |

Justificativa (decisão de 27/11/2026):
- o horário de trabalho cabe em 8 horas;
- 1 hora sem uso protege o computador compartilhado sem atrapalhar o atendimento.

## 5. Autorização por campo (V8.1.2)

| Dado | Externo e servidor | STI |
|---|---|---|
| Chamados | Só os próprios, na lista reduzida (`visaoUsuario`: número, assunto, solicitante, status simplificado, RP e quantidade de prints; sem setor, prioridade nem responsável) | Todos, completos |
| RP do equipamento | Servidor: só no próprio chamado de hardware em aberto | Sempre |
| Status, responsável, solução | Só leitura | Altera |
| Classificação técnica, parecidos, indicadores, base, catálogo, registros da IA | Não vê | Vê e altera |

## 6. Chaves e criptografia (V11.1.1, V11.1.2)

**Inventário** (o app não faz criptografia própria; tudo vem de bibliotecas padrão e das plataformas):

| Item | Algoritmo | Quem cuida |
|---|---|---|
| HTTPS (navegador ↔ Vercel; servidor ↔ Supabase e Gemini) | TLS 1.2/1.3 | Vercel, Supabase, Google |
| Senhas | bcrypt | Supabase Auth |
| Tokens da sessão | JWT assinado e token de renovação | Supabase Auth |
| MFA | TOTP (RFC 6238), segredo gerado pelo Supabase | Supabase Auth |
| Resumo do contexto da IA | SHA-256 | App (`ia/rastros.ts`) |
| IP nos eventos de segurança | HMAC-SHA256, chave `REGISTRO_CHAVE_IP` (ou a chave secreta do Supabase) | App |
| Identificadores | UUID aleatório (`crypto.randomUUID`) | App |

**Chaves** (todas só no servidor, nas variáveis da Vercel; nenhuma no código, verificado pelo Gitleaks a cada envio):

| Chave | Para quê | Troca |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Acesso do servidor ao banco | No painel do Supabase, depois na Vercel; na suspeita de vazamento, na hora |
| `SUPABASE_PUBLISHABLE_KEY` | Login e sessão | Idem |
| `GEMINI_API_KEY` | IA externa (bloqueada em produção pela política 1.2) | No Google AI Studio; a de homologação é outra |
| `CRON_SECRET` | Autoriza o agendamento diário | Vercel (gerar com 32+ caracteres aleatórios) |
| `REGISTRO_CHAVE_IP` | Resumo do IP nos eventos | Vercel; trocar quebra só a comparação com os eventos antigos |

Revisão: a cada sprint de segurança e em todo incidente. Quem pode ver as chaves: quem tem acesso aos painéis da Vercel
e do Supabase (recomendado MFA nessas contas).

## 7. Comunicações (V13.1.1, V13.2.4, V13.2.5)

| De | Para | Para quê | Como |
|---|---|---|---|
| Navegador | Vercel (o app) | Telas e APIs | HTTPS + HSTS; cookie de sessão |
| Servidor | Supabase (Auth, banco, Storage) | Login, dados, prints | HTTPS, chaves do servidor |
| Servidor | Google Gemini | IA (só fora de produção, dados fictícios) | HTTPS, só pelo AI Gateway |
| Servidor | Ollama (S25) | IA local na rede da SEMA | Ainda não usado (A-18) |
| Vercel (agendamento) | `/api/health` | Saúde, retenção e manter o banco ativo | HTTPS, `CRON_SECRET` |

O servidor só chama esses destinos, que estão fixos no código e nunca vêm de URL informada pelo usuário. Não há
allowlist de saída imposta pela plataforma (a Vercel gratuita não oferece): exceção registrada.

## 8. Classificação e retenção dos dados (V14.1.1, V14.1.2, V14.2.4)

| Dado | Nível | Proteção | Retenção |
|---|---|---|---|
| Chamados, conversas, prints | **Restrito** (pode ter nome, RP, descrição de problema) | Só o dono e a STI; RLS sem políticas; prints em bucket privado | **Sem prazo definido**: decisão institucional pendente |
| Eventos de segurança da aplicação e da IA, rastros do RAG | Interno (sem dado pessoal; IP pseudonimizado) | Só a STI, pela API; registro sem alteração | 90 dias (parâmetros) |
| Auditoria do atendimento e administrativa | Interno (sem texto das mensagens) | Só o servidor; auditoria administrativa imutável | Sem prazo definido |
| Base de conhecimento, catálogo | Interno ou restrito à STI (por item) | Edição só da STI; versões | Permanente (só desativa) |
| Senhas, segredos do MFA | Secreto | Só no Supabase Auth (bcrypt e segredo do TOTP) | Enquanto a conta existir |

## 9. Funções pesadas (V15.1.3)

| Função | Defesa |
|---|---|
| Chamadas à IA | Tempo limite de 8 s, limites por IP, bloqueio emergencial |
| Inteligência de Chamados e indicadores | Só STI, limite de 30 por minuto, leitura em páginas de 1.000 |
| Busca de chamados | Páginas de 50, até 10.000 páginas, termo até 100 caracteres, feita no banco |
| Limpeza dos registros | No máximo a cada 6 h, com trava no banco |
| Upload de prints | Tamanho e quantidade limitados, conferidos antes de ler o corpo |

## 10. Inventário dos registros (V16.1.1)

| Registro | O que guarda | Onde | Quem lê | Retenção |
|---|---|---|---|---|
| `eventos_seguranca_app` | Login (sucesso, falha, bloqueio), saída, MFA, troca de senha, acesso negado: tipo, id da conta, perfil, rota, método, IP pseudonimizado | Supabase | Servidor (STI) | 90 dias |
| Logs do proxy | Origem recusada, sessão encerrada, MFA pendente, acesso negado a rota da STI: rota, método, perfil, motivo | Logs da Vercel | Quem tem acesso à Vercel | O da Vercel (curto no plano gratuito) |
| `eventos_seguranca_ia`, `rag_rastros` | Guardrails e recuperação da IA, sem texto | Supabase | STI (API) | 90 dias, com agregados |
| `auditoria_atendimento` | Ações do chat, sem o texto | Supabase | Servidor | Sem prazo |
| `auditoria_consultas_ia` | Uso da administração da IA | Supabase | STI | Imutável |
| Erros inesperados | `console.error` sem dado pessoal | Logs da Vercel | Quem tem acesso à Vercel | O da Vercel |

**Formato:** JSON (linhas estruturadas nos logs e colunas nas tabelas) e horários em UTC. O envio a um sistema
separado de análise fica para a S25 (A-10, parte pendente).
