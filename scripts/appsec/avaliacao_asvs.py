# Avaliação do OWASP ASVS 5.0.0, níveis 1 e 2, do STI Atende (Sprint 24.1, 27/11/2026).
# Gera docs/sprint-24/appsec/CHECKLIST_ASVS_L2.md a partir da lista OFICIAL (evidencias/OWASP_ASVS_5.0.0_en.csv,
# OWASP, licença CC BY-SA 4.0). Cada requisito tem situação e evidência; nenhum fica sem avaliação.
# Uso: python3 scripts/appsec/avaliacao_asvs.py
import csv, pathlib, sys
from collections import Counter, OrderedDict

RAIZ = pathlib.Path(__file__).resolve().parents[2]
CSV = RAIZ / "docs/sprint-24/appsec/evidencias/OWASP_ASVS_5.0.0_en.csv"
SAIDA = RAIZ / "docs/sprint-24/appsec/CHECKLIST_ASVS_L2.md"

A, P, N, NA, PL, V = "Atende", "Parcial", "Não atende", "Não se aplica", "Plataforma", "A verificar (24.4)"
# Plataforma = atendido pelo Supabase ou pela Vercel, sem código do app; a conferir na homologação quando indicado.

R = {
# V1 Codificação e sanitização
"V1.1.1": (A, "JSON decodificado uma vez pelo framework; validação zod depois (rotas de `src/app/api/`).", ""),
"V1.1.2": (A, "React escapa na renderização; nenhum `dangerouslySetInnerHTML`/`innerHTML` no código (busca no código).", ""),
"V1.2.1": (A, "JSX escapa por contexto; APIs respondem JSON (`Response.json`).", ""),
"V1.2.2": (A, "URLs montadas com `URL`/`searchParams` (ex.: `src/proxy.ts`).", ""),
"V1.2.3": (A, "JSON sempre por `Response.json`/`JSON.stringify`.", ""),
"V1.2.4": (A, "Banco só por supabase-js/PostgREST com parâmetros e RPC; busca com `.like` parametrizado (`buscarChamados`); sem SQL montado com texto.", ""),
"V1.2.5": (NA, "O app não chama o sistema operacional.", ""),
"V1.2.6": (NA, "Sem LDAP.", ""), "V1.2.7": (NA, "Sem XPath.", ""), "V1.2.8": (NA, "Sem LaTeX.", ""),
"V1.2.9": (A, "Texto do usuário escapado antes de virar regex (`escaparRegex` em `roteamento.ts`, `escapar` em `analise/apelidos.ts`); demais regex com constantes. Semgrep `detect-non-literal-regexp`: 3 casos triados, todos seguros.", ""),
"V1.3.1": (NA, "Sem editor de HTML.", ""),
"V1.3.2": (A, "Sem `eval`/`new Function` (busca no código e Semgrep).", ""),
"V1.3.3": (A, "Texto ao modelo mascarado (`guardrails/mascaramento.ts`); ao banco, parametrizado.", ""),
"V1.3.4": (A, "SVG recusado no upload (só PNG/JPEG/WebP pelos bytes): teste manual 415.", ""),
"V1.3.5": (A, "Sem Markdown, CSS ou template do usuário renderizado: texto puro.", ""),
"V1.3.6": (A, "Sem URL vinda do usuário; destinos fixos (Supabase, Gemini) e `OLLAMA_URL` só por configuração do servidor.", ""),
"V1.3.7": (NA, "Sem template de servidor montado com entrada.", ""),
"V1.3.8": (NA, "Sem JNDI.", ""), "V1.3.9": (NA, "Sem memcache.", ""),
"V1.3.10": (A, "Semgrep `unsafe-formatstring`: 3 casos em `console.log` com texto interno (falsos positivos).", ""),
"V1.3.11": (NA, "O app não envia e-mail.", ""),
"V1.4.1": (NA, "JavaScript/TypeScript (memória gerenciada).", ""),
"V1.4.2": (A, "Números validados por zod (inteiro, mínimo e máximo, ex.: `pagina` até 10.000).", ""),
"V1.4.3": (NA, "Memória gerenciada (coletor de lixo).", ""),
"V1.5.1": (NA, "Sem XML.", ""),
"V1.5.2": (A, "Só `JSON.parse` com validação zod; sem desserialização de objetos.", ""),
# V2 Validação e regras de negócio
"V2.1.1": (P, "Regras de entrada nos esquemas zod do código e no README (APIs); sem documento único.", "A-22"),
"V2.1.2": (P, "Combinações (RP só em hardware de interno, solução ao resolver) no código e no CLAUDE.md §2; sem documento de validação.", "A-22"),
"V2.1.3": (P, "Limites por IP em `docs/revisao-seguranca.md` §3 e regra do CAR (24 h); sem documento único por usuário e global.", "A-22"),
"V2.2.1": (A, "zod com listas permitidas (enums, regex, tamanhos) em todas as rotas que recebem dados.", ""),
"V2.2.2": (A, "Validação no servidor (rotas); a do formulário é só conveniência.", ""),
"V2.2.3": (A, "Combinações conferidas: RP só em hardware de interno; externo sem RP; resolver exige solução (`permissoes.ts`, `historico.ts`).", ""),
"V2.3.1": (A, "Ações do chat só se oferecidas na última resposta: teste manual 409 \"ação não disponível nesta etapa\".", ""),
"V2.3.2": (A, "Limites implementados: CAR 1 a cada 24 h no banco, 3 prints por chamado, limites por IP.", ""),
"V2.3.3": (P, "Chamado e sugestão de categoria são gravações separadas: se a segunda falhar, o chamado fica sem sugestão (sem perda de dado).", ""),
"V2.3.4": (A, "Trava contra clique duplo (update condicional em `conversas`) e CAR atômico no banco.", ""),
"V2.4.1": (A, "Limite de requisições por IP no banco em 26 das 29 rotas (faltam `/api/eu`, logout e `/api/health`, de baixo risco).", "A-20"),
# V3 Segurança do frontend
"V3.2.1": (P, "APIs com `nosniff`; prints conferidos pelos bytes. A CSP `sandbox` da rota de prints é sobrescrita pela configuração geral (teste manual).", "A-08"),
"V3.2.2": (A, "React renderiza como texto; nenhum `dangerouslySetInnerHTML`.", ""),
"V3.3.1": (P, "`Secure` em produção (`OPCOES_COOKIE_SESSAO`); nome do cookie sem prefixo `__Host-`/`__Secure-`.", "A-09"),
"V3.3.2": (A, "`SameSite=Lax` no cookie da sessão.", ""),
"V3.3.3": (N, "Cookie da sessão sem prefixo `__Host-`.", "A-09"),
"V3.3.4": (A, "`HttpOnly`; o token fica só no cookie (o navegador não usa o Supabase).", ""),
"V3.4.1": (A, "HSTS de 2 anos com `includeSubDomains` (`next.config.ts`; ZAP).", ""),
"V3.4.2": (A, "Sem CORS: nenhuma `Access-Control-Allow-Origin` para outra origem (teste manual).", ""),
"V3.4.3": (N, "CSP sem `default-src` e `script-src` (ZAP e Wapiti). Pendência da Sprint 21.", "A-07"),
"V3.4.4": (A, "`nosniff` em todas as respostas (ZAP).", ""),
"V3.4.5": (A, "`Referrer-Policy: strict-origin-when-cross-origin`.", ""),
"V3.4.6": (A, "`frame-ancestors 'none'` e `X-Frame-Options: DENY`.", ""),
"V3.5.1": (P, "Proteção contra requisição forjada depende só do `SameSite=Lax`; as rotas não conferem `Origin` nem `Content-Type`.", "A-19"),
"V3.5.2": (NA, "O app não depende do preflight de CORS (ver V3.5.1).", ""),
"V3.5.3": (P, "Funções sensíveis por POST/PUT/PATCH; `GET /api/health` dispara a limpeza dos registros da IA (no máximo a cada 6 h).", "A-11"),
"V3.5.4": (A, "Host próprio (`sti-atende.vercel.app`); `vercel.app` está na Public Suffix List.", ""),
"V3.5.5": (NA, "Sem `postMessage` (busca no código).", ""),
"V3.7.1": (A, "Sem tecnologias obsoletas.", ""),
"V3.7.2": (N, "Retorno depois do login (`voltar`) aceita `/\\host` e `/<tab>/host`: confirmado no Chromium.", "A-02"),
# V4 API e serviços web
"V4.1.1": (P, "`Content-Type` correto; JSON sem o parâmetro `charset` (JSON é UTF-8 por definição).", "A-16"),
"V4.1.2": (PL, "A Vercel redireciona HTTP para HTTPS em todo o domínio, inclusive APIs. A conferir na 24.4.", ""),
"V4.1.3": (V, "O IP dos limites vem de `X-Forwarded-For`: depende de a Vercel sobrescrever o cabeçalho.", "A-20"),
"V4.2.1": (PL, "Limites das mensagens HTTP tratados pela Vercel e pelo Node.", ""),
"V4.3.1": (NA, "Sem GraphQL (o PostgREST não é exposto ao navegador).", ""), "V4.3.2": (NA, "Sem GraphQL.", ""),
"V4.4.1": (NA, "Sem WebSocket.", ""), "V4.4.2": (NA, "Sem WebSocket.", ""), "V4.4.3": (NA, "Sem WebSocket.", ""), "V4.4.4": (NA, "Sem WebSocket.", ""),
# V5 Arquivos
"V5.1.1": (P, "Tipos e tamanho no código (`lib/imagem.ts`, 3 prints por chamado) e no README; sem documento de upload.", "A-22"),
"V5.2.1": (A, "Limite de tamanho: arquivo de 6 MB recusado (413) no teste manual.", ""),
"V5.2.2": (A, "Tipo conferido pelos bytes: SVG e HTML disfarçado de PNG recusados (415).", ""),
"V5.2.3": (NA, "Sem arquivos compactados.", ""),
"V5.3.1": (A, "Bucket privado; servido por rota com tipo de imagem; nada é executado.", ""),
"V5.3.2": (A, "Caminhos gerados pelo sistema (uuid); o nome do arquivo do usuário é ignorado.", ""),
"V5.4.1": (P, "Nome do usuário ignorado; a resposta não define `Content-Disposition`.", "A-08"),
"V5.4.2": (NA, "Nomes de arquivo não são servidos.", ""),
"V5.4.3": (N, "Sem antivírus nos prints (só imagens conferidas pelos bytes, servidas com `nosniff`).", "A-17"),
# V6 Autenticação
"V6.1.1": (P, "Limite de login (10/min por IP) documentado na revisão da S21; sem documento único de defesa contra força bruta.", "A-22"),
"V6.1.2": (N, "Sem lista de palavras do contexto (SEMA, STI, SIMLAM...) proibidas em senhas.", "A-06"),
"V6.1.3": (A, "Um só caminho de autenticação (e-mail e senha no Supabase).", ""),
"V6.2.1": (N, "Mínimo de 6 caracteres (formulário, API e padrão do Supabase).", "A-06"),
"V6.2.2": (N, "Sem troca de senha no app.", "A-05"),
"V6.2.3": (N, "Sem troca de senha no app.", "A-05"),
"V6.2.4": (N, "Sem checagem contra senhas comuns.", "A-06"),
"V6.2.5": (A, "Sem regras de composição.", ""),
"V6.2.6": (A, "`type=\"password\"` (`FormLogin.tsx`).", ""),
"V6.2.7": (A, "Colar permitido; `autocomplete=\"current-password\"`.", ""),
"V6.2.8": (P, "A API não altera a senha (sem `trim`, até 200 caracteres), mas o Supabase guarda com bcrypt, que considera só os primeiros 72 bytes.", ""),
"V6.2.9": (A, "Aceita até 200 caracteres.", ""),
"V6.2.10": (A, "Sem troca periódica obrigatória.", ""),
"V6.2.11": (N, "Ver V6.1.2.", "A-06"),
"V6.2.12": (N, "Sem checagem de senhas vazadas (no Supabase, essa proteção é de plano pago).", "A-06"),
"V6.3.1": (A, "Limite de 10 tentativas por minuto por IP (`/api/auth/login`) mais os limites do Supabase; mensagem genérica.", "A-20"),
"V6.3.2": (N, "Contas de demonstração (inclusive STI) com senha fixa publicada no código do navegador e acesso rápido na tela de login.", "A-01"),
"V6.3.3": (N, "Sem MFA.", "A-03"),
"V6.3.4": (A, "Sem caminhos não documentados; proxy e rotas conferem a sessão.", ""),
"V6.4.1": (N, "Senha inicial das contas de demonstração fixa e pública; não expira.", "A-01"),
"V6.4.2": (A, "Sem dicas nem perguntas secretas.", ""),
"V6.4.3": (N, "Sem recuperação de senha no app.", "A-05"),
"V6.4.4": (NA, "Sem MFA (vira aplicável com A-03).", ""),
"V6.5.1": (NA, "Sem códigos de uso único.", ""), "V6.5.2": (NA, "Sem códigos de uso único.", ""), "V6.5.3": (NA, "Sem códigos de uso único.", ""),
"V6.5.4": (NA, "Sem códigos de uso único.", ""), "V6.5.5": (NA, "Sem códigos de uso único.", ""),
"V6.6.1": (NA, "Sem SMS ou telefone.", ""), "V6.6.2": (NA, "Sem autenticação fora de banda.", ""), "V6.6.3": (NA, "Sem autenticação fora de banda.", ""),
"V6.8.1": (NA, "Um só provedor de identidade.", ""),
"V6.8.2": (PL, "O app não aceita token sem validar: `getUser()` consulta o Supabase Auth a cada requisição.", ""),
"V6.8.3": (NA, "Sem SAML.", ""), "V6.8.4": (NA, "Sem provedor externo de identidade.", ""),
# V7 Sessão
"V7.1.1": (N, "Sem política documentada de inatividade e duração máxima (cookie de até 400 dias; renovação automática).", "A-04"),
"V7.1.2": (N, "Sessões simultâneas não documentadas.", "A-04"),
"V7.1.3": (NA, "Sem SSO federado.", ""),
"V7.2.1": (A, "Token verificado no Supabase a cada requisição (`getUser`, `src/lib/auth.ts` e `src/proxy.ts`).", ""),
"V7.2.2": (A, "Tokens dinâmicos (acesso e renovação do Supabase).", ""),
"V7.2.3": (PL, "Tokens de renovação gerados pelo Supabase.", ""),
"V7.2.4": (PL, "Sessão nova a cada login (Supabase).", ""),
"V7.3.1": (N, "Sem tempo de inatividade.", "A-04"),
"V7.3.2": (N, "Sem duração máxima absoluta.", "A-04"),
"V7.4.1": (V, "`signOut` revoga a renovação; conferir no HML se o token de acesso ainda vale até expirar.", ""),
"V7.4.2": (V, "Banir a conta no Supabase deve derrubar o acesso (`getUser` falha); conferir no HML.", ""),
"V7.4.3": (NA, "Sem troca de senha nem MFA (vira aplicável com A-03 e A-05).", ""),
"V7.4.4": (A, "\"Sair\" visível em todas as telas autenticadas (`AppShell.tsx`, barra do celular).", ""),
"V7.4.5": (P, "Encerrar sessões só pelo painel do Supabase (sem tela no app).", "A-04"),
"V7.5.1": (NA, "Sem edição de atributos de conta no app.", ""),
"V7.5.2": (N, "O usuário não vê nem encerra as próprias sessões.", "A-04"),
"V7.6.1": (NA, "Sem provedor externo de identidade.", ""),
"V7.6.2": (A, "Sessão só por login explícito.", ""),
# V8 Autorização
"V8.1.1": (A, "Perfis e regras documentados (CLAUDE.md §2, README, `permissoes.ts`).", ""),
"V8.1.2": (P, "Campos por perfil no código (`visaoUsuario`), sem documento.", "A-22"),
"V8.2.1": (A, "Funções da STI barradas: proxy (`ROTAS_STI`) e rotas (403 com corpo válido no teste manual).", "A-13"),
"V8.2.2": (A, "Chamado, print e conversa de outra pessoa: 404 (teste manual); `podeVer`; conversa só do dono.", ""),
"V8.2.3": (A, "Campos extras descartados pelo zod (teste: solicitante, status e prioridade enviados pelo cliente foram ignorados).", ""),
"V8.3.1": (A, "Autorização no servidor (proxy e rotas), nunca na tela.", ""),
"V8.4.1": (NA, "Não é multi-inquilino.", ""),
# V9 Tokens autocontidos
**{k: (PL, "O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público.", "") for k in ["V9.1.1", "V9.1.2", "V9.1.3", "V9.2.1", "V9.2.2", "V9.2.3", "V9.2.4"]},
# V11 Criptografia
"V11.1.1": (N, "Sem política documentada de chaves (rotação da chave secreta do Supabase e da chave do Gemini).", "A-22"),
"V11.1.2": (N, "Sem inventário criptográfico.", "A-22"),
"V11.2.1": (A, "Bibliotecas padrão (Node `crypto`, TLS da plataforma, bcrypt do Supabase).", ""),
"V11.2.2": (PL, "Algoritmos escolhidos pelas plataformas.", ""),
"V11.2.3": (PL, "Algoritmos das plataformas (TLS, bcrypt, SHA-256).", ""),
"V11.3.1": (NA, "O app não cifra dados por conta própria.", ""), "V11.3.2": (NA, "O app não cifra dados por conta própria.", ""), "V11.3.3": (NA, "O app não cifra dados por conta própria.", ""),
"V11.4.1": (A, "SHA-256 no resumo do contexto (`ia/rastros.ts`).", ""),
"V11.4.2": (PL, "Senhas com bcrypt no Supabase.", ""),
"V11.4.3": (A, "SHA-256.", ""),
"V11.4.4": (NA, "O app não deriva chaves de senhas.", ""),
"V11.5.1": (A, "`crypto.randomUUID`; nenhum `Math.random` no código do app.", ""),
"V11.6.1": (PL, "Chaves e assinaturas geradas pelas plataformas.", ""),
# V12 Comunicação segura
"V12.1.1": (PL, "TLS da Vercel e do Supabase (1.2 e 1.3). A conferir na 24.4.", ""),
"V12.1.2": (PL, "Suítes da Vercel e do Supabase.", ""),
"V12.1.3": (NA, "Sem mTLS.", ""),
"V12.2.1": (A, "HTTPS com HSTS.", ""),
"V12.2.2": (PL, "Certificados públicos da Vercel.", ""),
"V12.3.1": (P, "Supabase e Gemini por HTTPS; o adaptador do Ollama aceita `http://` (não usado; S25).", "A-18"),
"V12.3.2": (A, "Verificação de certificado nunca desligada (busca no código).", ""),
"V12.3.3": (P, "Ver V12.3.1.", "A-18"),
"V12.3.4": (NA, "Sem serviços internos com certificado próprio (Ollama fica para a S25).", ""),
# V13 Configuração
"V13.1.1": (P, "Comunicações descritas em `AI_GATEWAY.md`, README e `.env.example`, sem inventário único.", "A-22"),
"V13.2.1": (A, "Chave secreta do Supabase só no servidor; nenhuma variável `NEXT_PUBLIC_`.", ""),
"V13.2.2": (P, "O servidor usa a chave com acesso total ao banco (RLS sem políticas por desenho); sem menor privilégio por função.", "A-24"),
"V13.2.3": (A, "Sem credenciais padrão nos serviços (chaves geradas pelos provedores).", ""),
"V13.2.4": (P, "Destinos fixos no código, sem allowlist de saída imposta no servidor.", "A-22"),
"V13.2.5": (N, "Sem allowlist de saída configurada (a Vercel gratuita não oferece).", "A-22"),
"V13.3.1": (P, "Segredos nas variáveis da Vercel (cifradas), sem cofre dedicado; nada no código (Gitleaks: 0 segredos reais).", ""),
"V13.3.2": (P, "Quem tem acesso à Vercel ou ao Supabase vê os segredos.", ""),
"V13.4.1": (A, "A Vercel não publica `.git`.", ""),
"V13.4.2": (A, "Build de produção, sem modo debug.", ""),
"V13.4.3": (A, "Sem listagem de diretórios (ZAP).", ""),
"V13.4.4": (A, "TRACE não suportado (500 genérico, sem eco).", "A-15"),
"V13.4.5": (P, "`/api/health` é público de propósito (monitoramento), mas mostra versão, commit, memória e o modelo de IA.", "A-11"),
# V14 Proteção de dados
"V14.1.1": (P, "Classificação para a IA (pública, interna, restrita à STI; real × fictício) e para os registros; sem classificação de todos os dados do app.", "A-22"),
"V14.1.2": (P, "Requisitos por nível só para a IA e os registros.", "A-22"),
"V14.2.1": (P, "Dados no corpo, exceto o termo de busca de chamados, que vai na URL (pode ser nome ou RP).", "A-25"),
"V14.2.2": (A, "Respostas com `private, no-store`; sem cache compartilhado de dados de usuário.", ""),
"V14.2.3": (A, "No código auditado, a política 1.2 bloqueia o envio ao Gemini em produção. Na produção atual (v1.18.0) o Gemini está ligado: risco R22, fora deste código.", ""),
"V14.2.4": (P, "Retenção definida para os registros da IA (90 dias); sem política de retenção para chamados.", "A-22"),
"V14.3.1": (P, "Sair apaga o cookie; sem `Clear-Site-Data`.", "A-12"),
"V14.3.2": (A, "`Cache-Control: private, no-store` nas APIs e páginas (testes).", ""),
"V14.3.3": (A, "`localStorage` só guarda a dica de instalação do app (não sensível).", ""),
# V15 Codificação segura e arquitetura
"V15.1.1": (A, "Prazos por severidade em `docs/DEVSECOPS.md` (27/11/2026).", ""),
"V15.1.2": (P, "SBOM CycloneDX gerado nesta auditoria (79 componentes); manutenção automática no GitHub na 24.2.", ""),
"V15.1.3": (P, "Funções pesadas (IA, Inteligência, limpeza) com limites, mas sem documento único.", "A-22"),
"V15.2.1": (P, "Produção: 0 vulnerabilidades conhecidas (npm audit); desenvolvimento: 7 moderadas.", "A-21"),
"V15.2.2": (A, "Limites por IP, tempo limite de 8 s da IA, paginação, tamanho de entrada.", ""),
"V15.2.3": (P, "O modo demonstração não roda na Vercel; a simulação do CAR continua no ar (pendência da S21).", ""),
"V15.3.1": (A, "Visão reduzida para quem não é STI (`visaoUsuario`); `/api/eu` mínimo.", ""),
"V15.3.2": (A, "Sem chamadas a URLs vindas do usuário (destinos fixos).", ""),
"V15.3.3": (A, "zod descarta campos não previstos (teste manual de atribuição em massa).", ""),
"V15.3.4": (V, "Ver V4.1.3.", "A-20"),
"V15.3.5": (A, "TypeScript estrito, zod e comparações estritas (lint).", ""),
"V15.3.6": (A, "Sem mescla profunda de objetos vindos do usuário; chaves de consulta validadas por enum.", ""),
"V15.3.7": (A, "Cada campo vem de uma só fonte (JSON ou query) e é validado por zod.", ""),
# V16 Registros e erros
"V16.1.1": (N, "Sem inventário dos registros.", "A-10"),
"V16.2.1": (A, "Auditoria e eventos com quando, quem e o quê.", ""),
"V16.2.2": (A, "Horários em UTC (`timestamptz`, `toISOString`).", ""),
"V16.2.3": (P, "Tabelas do banco e logs da Vercel, sem inventário.", "A-10"),
"V16.2.4": (P, "Tabelas estruturadas; `console` em texto.", "A-10"),
"V16.2.5": (A, "Registros sem o texto da mensagem; mascaramento.", ""),
"V16.3.1": (N, "Login (sucesso e falha) não registrado pelo app (só nos registros do Supabase).", "A-10"),
"V16.3.2": (N, "Acesso negado (403/404) não registrado.", "A-10"),
"V16.3.3": (P, "Eventos de segurança da IA registrados; tentativas de burlar a validação das APIs, não.", "A-10"),
"V16.3.4": (P, "Erros inesperados em `console.error` (logs da Vercel); falha de controle da IA registrada.", ""),
"V16.4.1": (A, "Registros em colunas estruturadas (sem injeção de log).", ""),
"V16.4.2": (P, "Auditoria administrativa imutável (gatilho); demais tabelas sem trava contra alteração pelo servidor.", "A-10"),
"V16.4.3": (N, "Logs não vão para um sistema separado (Vercel gratuita guarda por pouco tempo).", "A-10"),
"V16.5.1": (A, "Mensagens genéricas (500 \"Não foi possível...\", TRACE genérico).", ""),
"V16.5.2": (A, "Falha da IA ou do banco: regras locais e bloqueio fechado (testes de fluxo).", ""),
"V16.5.3": (A, "Falha fechada no Gateway, no bloqueio e no proxy (modo bloqueado).", ""),
}

# Situação depois da Sprint 24.2 (27/11/2026): só os requisitos que mudaram. A coluna da 24.1 fica como histórico.
D = "docs/SEGURANCA_APLICACAO.md"
ATUAL_24_2 = {
"V2.1.1": (A, f"Regras de validação documentadas ({D} §1).", "A-22"),
"V2.1.2": (A, f"Regras combinadas documentadas ({D} §1).", "A-22"),
"V2.1.3": (A, f"Limites por usuário e globais documentados ({D} §1).", "A-22"),
"V3.2.1": (A, "Prints com CSP `sandbox` própria (não mais sobrescrita) e `nosniff`: teste ponta a ponta.", "A-08"),
"V3.3.1": (A, "Em produção, `__Host-sti-sessao` com `Secure` (teste ponta a ponta). No desenvolvimento local (HTTP), sem prefixo.", "A-09"),
"V3.3.3": (A, "`__Host-` em produção (teste ponta a ponta).", "A-09"),
"V3.4.3": (A, "CSP global com allowlist (`default-src`/`script-src 'self'`), `object-src 'none'` e `base-uri 'none'`, como pede o nível 2. Risco residual: `'unsafe-inline'` (nonce é incompatível com o pré-carregamento parcial do app).", "A-07"),
"V3.5.1": (A, "Proxy recusa pedido que altera dados com `Origin` de outro site (teste ponta a ponta: 403), além do `SameSite=Lax`.", "A-19"),
"V3.5.3": (P, "Com `CRON_SECRET` configurado, a limpeza só roda pelo agendamento; sem ele, segue no GET (no máximo a cada 6 h).", "A-11"),
"V3.7.2": (A, "Retorno depois do login só para a mesma origem (`redirecionamento.ts`; testes de unidade e ponta a ponta).", "A-02"),
"V5.1.1": (A, f"Regras de upload documentadas ({D} §2).", "A-22"),
"V5.4.1": (A, "Nome do usuário ignorado; `Content-Disposition: inline; filename=\"print.<tipo>\"` (teste ponta a ponta).", "A-08"),
"V5.4.3": (N, "Sem antivírus: exceção formal proposta para a 24.5.", "A-17"),
"V6.1.1": (A, f"Defesa contra tentativa e erro documentada ({D} §3).", "A-22"),
"V6.1.2": (A, f"Lista de palavras do contexto documentada ({D} §3) e usada na troca de senha.", "A-06"),
"V6.2.1": (A, "Troca de senha exige 8 ou mais (`senha.ts`; testes). Conferir também o mínimo do Supabase no HML e na produção.", "A-06"),
"V6.2.2": (A, "\"Minha conta\" com troca de senha para todos os perfis (teste ponta a ponta).", "A-05"),
"V6.2.3": (A, "A troca pede a senha atual, conferida à parte (teste ponta a ponta: senha errada recusada).", "A-05"),
"V6.2.4": (A, "3.000 senhas mais usadas (SecLists) recusadas na troca (`senhas-comuns.ts`; testes).", "A-06"),
"V6.2.8": (A, "A troca recusa o que passaria de 72 bytes, em vez de deixar o bcrypt cortar sem avisar.", "A-06"),
"V6.2.11": (A, "Palavras do contexto recusadas na troca (testes).", "A-06"),
"V6.2.12": (N, "Senhas vazadas: no Supabase, é de plano pago. Exceção a registrar na 24.5.", "A-06"),
"V6.3.2": (P, "Código: sem acesso rápido nem senha das contas de demonstração (teste estático e ponta a ponta). Produção: as contas e a senha antiga continuam lá até a decisão da responsável.", "A-01"),
"V6.3.3": (P, "MFA (TOTP) obrigatório para a STI (teste ponta a ponta). Para externo e servidor, decisão futura: exige justificativa formal.", "A-03"),
"V6.4.1": (P, "O script exige uma senha própria (`SENHA_DEMO`, 15+); as contas de demonstração da produção dependem de decisão.", "A-01"),
"V6.4.3": (P, f"Senha esquecida: a STI redefine depois de confirmar a identidade (processo em {D} §3). Sem recuperação automática.", "A-05"),
"V6.4.4": (P, f"Perda do MFA: a STI apaga o fator depois de confirmar a identidade ({D} §3).", "A-03"),
"V6.5.1": (PL, "Código TOTP vale uma vez (Supabase Auth).", ""),
"V6.5.3": (PL, "Segredo do TOTP gerado pelo Supabase Auth.", ""),
"V6.5.5": (PL, "TOTP com janela de 30 s (Supabase Auth).", ""),
"V7.1.1": (A, f"8 h desde o login e 1 h sem uso, documentadas com justificativa ({D} §4).", "A-04"),
"V7.1.2": (A, f"Sessões simultâneas e encerramento documentados ({D} §4).", "A-04"),
"V7.3.1": (A, "1 h sem uso encerra a sessão (proxy; teste ponta a ponta).", "A-04"),
"V7.3.2": (A, "8 h desde o login encerram a sessão (proxy; teste ponta a ponta); cookie com validade de 8 h.", "A-04"),
"V7.4.3": (A, "A troca de senha encerra as outras sessões.", "A-05"),
"V7.4.5": (P, "Encerrar as sessões de uma conta: pelo painel do Supabase (sem tela no app).", "A-04"),
"V7.5.2": (P, "\"Sair\" encerra todas as sessões da conta; o usuário não vê a lista de sessões.", "A-04"),
"V8.1.2": (A, f"Campos por perfil documentados ({D} §5).", "A-22"),
"V11.1.1": (A, f"Política das chaves e troca documentadas ({D} §6).", "A-22"),
"V11.1.2": (A, f"Inventário criptográfico ({D} §6).", "A-22"),
"V13.1.1": (A, f"Inventário das comunicações ({D} §7).", "A-22"),
"V13.2.4": (P, f"Destinos fixos no código e documentados ({D} §7); sem allowlist imposta pela plataforma.", "A-22"),
"V13.2.5": (N, "Sem allowlist de saída na Vercel gratuita: exceção a registrar na 24.5.", "A-22"),
"V13.4.5": (A, "`/api/health` público só com status, versão e hora; detalhes para a STI com MFA ou para o agendamento (teste ponta a ponta).", "A-11"),
"V14.1.1": (P, f"Classificação de todos os dados ({D} §8); falta a decisão institucional de retenção dos chamados.", "A-22"),
"V14.1.2": (A, f"Proteção por nível ({D} §8).", "A-22"),
"V14.2.1": (A, "Busca de chamados no corpo do pedido (POST), não no endereço (teste ponta a ponta).", "A-25"),
"V14.2.4": (P, "Retenção definida para os registros (90 dias); para chamados, decisão institucional pendente.", "A-22"),
"V14.3.1": (A, "Sair envia `Clear-Site-Data` e apaga os cookies (teste ponta a ponta).", "A-12"),
"V15.1.2": (A, "SBOM CycloneDX gerado a cada envio no GitHub (artefato).", ""),
"V15.1.3": (A, f"Funções pesadas documentadas ({D} §9).", "A-22"),
"V15.2.1": (A, "npm audit: 0 vulnerabilidades (produção e desenvolvimento); verificação a cada envio.", "A-21"),
"V16.1.1": (A, f"Inventário dos registros ({D} §10).", "A-10"),
"V16.2.3": (A, f"Destinos dos registros documentados ({D} §10).", "A-10"),
"V16.2.4": (A, "Tabelas estruturadas e linhas JSON nos logs.", "A-10"),
"V16.3.1": (A, "Login (sucesso, falha, bloqueio), saída, MFA e troca de senha em `eventos_seguranca_app` (teste ponta a ponta).", "A-10"),
"V16.3.2": (A, "Acesso negado nas rotas vai para `eventos_seguranca_app`; o negado no proxy vai para os logs (teste ponta a ponta).", "A-10"),
"V16.3.3": (P, "Eventos de segurança da IA e da aplicação; tentativas de burlar a validação de formato (400) não são registradas.", "A-10"),
"V16.4.2": (A, "Eventos de segurança sem alteração (gatilho), auditoria administrativa imutável; demais tabelas só pelo servidor.", "A-10"),
"V16.4.3": (N, "Envio a sistema separado: S25.", "A-10"),
}


def main() -> int:
    linhas = [x for x in csv.DictReader(open(CSV, encoding="utf-8")) if x["L"] in ("1", "2")]
    faltam = []
    capitulos = OrderedDict()
    for x in linhas:
        rid = x["req_id"]
        if x["chapter_id"] in ("V10", "V17"):
            situacao = (NA, "Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase." if x["chapter_id"] == "V10" else "Sem WebRTC.", "")
        else:
            situacao = R.get(rid)
        if not situacao:
            faltam.append(rid)
            continue
        capitulos.setdefault((x["chapter_id"], x["chapter_name"]), []).append((x, situacao, ATUAL_24_2.get(rid, situacao)))
    if faltam:
        print("Requisitos sem avaliação:", faltam); return 1
    contagem = Counter(s[0] for c in capitulos.values() for _, s, _a in c)
    contagem_atual = Counter(a[0] for c in capitulos.values() for _, _s, a in c)
    out = [
        "# Checklist OWASP ASVS 5.0.0, níveis 1 e 2: STI Atende (branch `sprint-24`)",
        "",
        "**Sprint 24.1, atualizado na 24.2 (27/11/2026).** Gerado por `scripts/appsec/avaliacao_asvs.py` a partir da lista oficial",
        "(`evidencias/OWASP_ASVS_5.0.0_en.csv`, OWASP, CC BY-SA 4.0). O texto de cada requisito está abreviado; o completo",
        "está no arquivo oficial. **Avaliação feita pela IA que desenvolveu o sistema, com ferramentas independentes:**",
        "recomenda-se revisão humana dos itens \"Não atende\" e \"Parcial\".",
        "",
        "**Situações:**",
        "- **Atende**, **Parcial** ou **Não atende**: avaliação com base no código, nos testes ou nas ferramentas.",
        "- **Não se aplica**: o recurso não existe no sistema.",
        "- **Plataforma**: atendido pelo Supabase ou pela Vercel, sem código do app.",
        "- **A verificar (24.4)**: exige o ambiente de homologação na Vercel.",
        "",
        f"**Totais depois da Sprint 24.2 ({sum(contagem_atual.values())} requisitos):** " + ", ".join(f"{k}: {v}" for k, v in contagem_atual.most_common()),
        "",
        f"**Totais na auditoria da Sprint 24.1 (histórico):** " + ", ".join(f"{k}: {v}" for k, v in contagem.most_common()),
        "",
        "Achados (A-xx): [`ACHADOS.md`](ACHADOS.md).",
        "",
    ]
    for (cid, nome), itens in capitulos.items():
        c = Counter(a[0] for _, _s, a in itens)
        out += [f"## {cid} {nome} ({len(itens)})", "", "Resumo depois da 24.2: " + ", ".join(f"{k} {v}" for k, v in c.most_common()), "",
                "| Requisito | Nível | Texto (abreviado) | Na 24.1 | Depois da 24.2 | Evidência | Achado |", "|---|---|---|---|---|---|---|"]
        for x, (sit, _ev, _ach), (sit2, ev2, ach2) in itens:
            texto = x["req_description"].replace("|", "/").replace("\n", " ")
            texto = (texto[:150] + "…") if len(texto) > 150 else texto
            out.append(f"| {x['req_id']} | {x['L']} | {texto} | {sit} | **{sit2}** | {ev2.replace('|', '/')} | {ach2} |")
        out.append("")
    SAIDA.write_text("\n".join(out), encoding="utf-8")
    print("Gerado:", SAIDA.relative_to(RAIZ), dict(contagem))
    return 0

if __name__ == "__main__":
    sys.exit(main())
