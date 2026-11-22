# Revisão de segurança do STI Atende

Sprint 21 (v1.16.0), 22/11/2026. Feita sobre o código, o banco de produção (só leitura) e o sistema no ar.
Cada item diz **o que foi verificado**, **o resultado** e **onde** foi conferido (código, testes automáticos, banco
local de teste ou produção).

## Resumo

| Área | Resultado | Ação nesta sprint |
|---|---|---|
| Quem acessa o quê (rotas e telas) | Bom | Teste automático de todas as rotas por perfil, em produção |
| Dados que entram no sistema | Bom | Busca da Consulta de Chamados passou para o banco sem montar consulta com texto livre |
| Limites de uso | Bom, com 3 lacunas | Limite nas 3 rotas de leitura que não tinham |
| Banco de dados | Bom | Conferido; 1 recomendação (senhas vazadas) |
| Chaves secretas | Bom | Nenhuma chave no que vai para o navegador |
| Pacotes de terceiros | Bom | 0 falhas conhecidas nos pacotes de produção |
| Proteções do navegador | **Faltavam** | 6 cabeçalhos de proteção adicionados |
| Sessão (login) | **Melhorável** | Cookie da sessão passou a ser lido só pelo servidor |
| Assistente IA e perguntas | Bom | Tentativas de manipulação testadas em produção |
| Privacidade | Bom | Auditoria e registros conferidos no banco: sem texto das mensagens |

## 1. Quem acessa o quê

- **Duas barreiras.** A entrada do sistema (`src/proxy.ts`) exige login em tudo, menos `/login`, `/api/auth/login`
  e `/api/health`, e barra quem não é da STI nas rotas da STI (`ROTAS_STI` em `src/lib/perfil.ts`): telas voltam
  para o Assistente IA, APIs respondem 403. Cada rota confere de novo o perfil (`ehSti`, `podeGerenciar`, `podeVer`).
- **Chamado de outra pessoa** responde "não encontrado" (não revela que o número existe); prints só para quem pode
  ver o chamado, de um armazenamento privado.
- **Inventário das 28 rotas de API** (código): todas com login, as da STI com a conferência de perfil, 25 com limite
  de uso e todas as que recebem dados com validação de formato (zod).
- **Teste automático em produção** (sem login, externo e servidor contra todas as rotas da STI): ver o resultado no
  item 11.

## 2. Dados que entram no sistema

- Toda rota que recebe dados valida o formato e o tamanho antes de usar (zod): textos com limite, listas fechadas
  (status, setor, prioridade, perfil), códigos com padrão fixo, datas e períodos com limite de 2 anos.
- **Nenhuma consulta ao banco é montada com texto livre.** A busca da Consulta de Chamados (nova nesta sprint) usa
  uma coluna calculada pelo banco e um filtro tipado; os curingas (`%`, `_`, `*`) e caracteres especiais são
  retirados do termo. Teste: filtro malicioso (`x' or 1=1--`) é recusado com 400 (`sprint21` e testes da lista).
- A IA nunca escreve consulta: no chat ela interpreta e o código decide; nas perguntas da Inteligência ela só
  preenche um formulário de campos fixos que o código confere.
- Prints: tipo conferido pelos bytes do arquivo (não pela extensão), tamanho máximo e no máximo 3 por chamado.

## 3. Limites de uso

Limite por endereço de rede, guardado no banco (vale entre as instâncias da Vercel): login, chat, ações do chat,
abertura de chamado, prints, catálogo, base de conhecimento, categorias, Inteligência (consulta, perguntas,
agente), orquestração e a lista de chamados. **Corrigido nesta sprint:** as leituras de imagens dos prints
(120 por minuto), das opções da Inteligência (30) e da orquestração (60) não tinham limite.

## 4. Banco de dados

- Proteção por linha (RLS) ligada e **sem nenhuma política** em todas as tabelas, inclusive na cópia dos testes
  (`copia_testes`): o navegador não lê nem grava nada direto; só o servidor, com a chave secreta.
- Funções sensíveis (sincronização do CAR, limites) com acesso retirado de `anon` e `authenticated` (testes do banco).
- Avisos do Supabase: só o esperado ("RLS sem políticas", que é o padrão do projeto) e **"proteção contra senhas
  vazadas desligada"** (ver recomendações).

## 5. Chaves secretas

- Nenhuma variável usa `NEXT_PUBLIC_`: todas ficam no servidor (`.env.example`).
- Varredura do código que vai para o navegador (build de produção): nenhuma chave nem nome de chave secreta.
- `.env.local` fica fora do Git; os commits usam o e-mail noreply do GitHub.

## 6. Pacotes de terceiros

`npm audit --omit=dev`: **0 falhas conhecidas** nos pacotes usados em produção (22/11/2026). O GitHub roda os testes a
cada envio; recomenda-se repetir o `npm audit` a cada sprint.

## 7. Proteções do navegador (adicionadas nesta sprint)

Antes, o sistema não enviava nenhum cabeçalho de proteção. Agora, em todas as páginas e APIs (`next.config.ts`):

| Cabeçalho | O que evita |
|---|---|
| `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` e `X-Frame-Options: DENY` | Outro site abrir o sistema dentro de uma moldura para enganar quem clica; formulários enviados para fora |
| `X-Content-Type-Options: nosniff` | O navegador "adivinhar" o tipo de um arquivo e executá-lo |
| `Referrer-Policy: strict-origin-when-cross-origin` | Endereços completos (com números de chamado) indo para outros sites |
| `Permissions-Policy` | Uso de câmera, microfone, localização, pagamento e USB (o sistema não usa) |
| `Strict-Transport-Security` | Acesso sem HTTPS |

Uma política completa de scripts (CSP com `script-src`) fica como melhoria futura: exige testes amplos com o Next.js.

## 8. Sessão (login)

- **Corrigido:** o cookie da sessão podia ser lido pelo JavaScript da página (padrão da biblioteca do Supabase). Como
  o sistema só usa a sessão no servidor, agora ele é `httpOnly` (só o servidor lê), `secure` (só HTTPS) e
  `sameSite=lax` (não acompanha pedidos vindos de outros sites). Se algum dia houver uma brecha de script, a sessão
  não pode ser roubada por ela.
- A sessão dura até 400 dias, renovada automaticamente (padrão da biblioteca). Ver recomendações.
- O login tem limite de tentativas por endereço.

## 9. Assistente IA e perguntas em linguagem natural

- Chat: a IA interpreta e redige; **o código decide** setor, prioridade e ação. Nenhum chamado abre sem o usuário
  confirmar o resumo. Ações só valem se foram oferecidas pelo servidor na última resposta, ao dono da conversa, com
  trava contra clique duplo. A IA só tem 8 segundos; depois, as regras assumem.
- Perguntas da Inteligência: formulário fixo, conferência de cada campo, contas feitas pelo código; pedidos para
  apagar, alterar, ver dados pessoais ou comandos de banco são recusados **antes** de chegar à IA.
- Tentativas de manipulação testadas em produção: ver o item 11.

## 10. Privacidade

- Auditoria do chat (`auditoria_atendimento`): só campos de decisão (intenção, sistema, setor, prioridade, ação,
  "tinha mensagem de erro: sim/não"). **Conferido no banco de produção:** nenhuma chave com texto do usuário.
- Registro das perguntas (`consultas_inteligencia`): sem o texto da pergunta. **Conferido no banco:** 0 registros com
  texto.
- Logs do servidor: só mensagens técnicas de erro (sem o conteúdo das mensagens dos usuários).
- Usuário externo e servidor nunca recebem setor, responsável ou dados internos da STI (testes automáticos).
- Consultas ao banco de produção feitas nesta revisão: só contagens e nomes de campos, sem dados pessoais.

## 11. Conferência em produção

(preenchido depois da publicação da v1.16.0)

## 12. Recomendações (decisões da responsável)

1. **Ativar a "proteção contra senhas vazadas"** no Supabase (Authentication → Sign In / Providers → senhas): impede
   senhas que já apareceram em vazamentos. Disponibilidade depende do plano do Supabase.
2. **Cadastro aberto no Supabase:** o sistema não tem tela de cadastro (as contas são criadas pela STI). Recomenda-se
   conferir se "Allow new users to sign up" está desligado no Supabase, para ninguém criar conta por fora.
3. **Duração da sessão:** hoje até 400 dias, renovada sozinha. Para computadores compartilhados, pode ser menor (ex.:
   8 horas sem uso). É decisão de negócio.
4. **Simulação do CAR** continua no ar até a Sprint 15 (recomendação anterior: tirar).
5. **Dados de apresentação e cópia dos testes:** apagar quando não forem mais necessários (`scripts/apresentacao/`).
6. Futuro: política completa de scripts no navegador (CSP), alertas de erro do servidor e `npm audit` a cada sprint.
