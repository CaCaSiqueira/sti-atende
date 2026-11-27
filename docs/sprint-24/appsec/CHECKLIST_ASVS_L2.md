# Checklist OWASP ASVS 5.0.0, níveis 1 e 2: STI Atende (branch `sprint-24`)

**Sprint 24.1, 27/11/2026.** Gerado por `scripts/appsec/avaliacao_asvs.py` a partir da lista oficial
(`evidencias/OWASP_ASVS_5.0.0_en.csv`, OWASP, CC BY-SA 4.0). O texto de cada requisito está abreviado; o completo
está no arquivo oficial. **Avaliação feita pela IA que desenvolveu o sistema, com ferramentas independentes:**
recomenda-se revisão humana dos itens "Não atende" e "Parcial".

**Situações:**
- **Atende**, **Parcial** ou **Não atende**: avaliação com base no código, nos testes ou nas ferramentas.
- **Não se aplica**: o recurso não existe no sistema.
- **Plataforma**: atendido pelo Supabase ou pela Vercel, sem código do app.
- **A verificar (24.4)**: exige o ambiente de homologação na Vercel.

**Totais (253 requisitos):** Atende: 85, Não se aplica: 81, Parcial: 37, Não atende: 27, Plataforma: 19, A verificar (24.4): 4

Achados (A-xx): [`ACHADOS.md`](ACHADOS.md).

## V1 Encoding and Sanitization (27)

Resumo: Atende 15, Não se aplica 12

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V1.1.1 | 2 | Verify that input is decoded or unescaped into a canonical form only once, it is only decoded when encoded data in that form is expected, and that thi… | **Atende** | JSON decodificado uma vez pelo framework; validação zod depois (rotas de `src/app/api/`). |  |
| V1.1.2 | 2 | Verify that the application performs output encoding and escaping either as a final step before being used by the interpreter for which it is intended… | **Atende** | React escapa na renderização; nenhum `dangerouslySetInnerHTML`/`innerHTML` no código (busca no código). |  |
| V1.2.1 | 1 | Verify that output encoding for an HTTP response, HTML document, or XML document is relevant for the context required, such as encoding the relevant c… | **Atende** | JSX escapa por contexto; APIs respondem JSON (`Response.json`). |  |
| V1.2.2 | 1 | Verify that when dynamically building URLs, untrusted data is encoded according to its context (e.g., URL encoding or base64url encoding for query or … | **Atende** | URLs montadas com `URL`/`searchParams` (ex.: `src/proxy.ts`). |  |
| V1.2.3 | 1 | Verify that output encoding or escaping is used when dynamically building JavaScript content (including JSON), to avoid changing the message or docume… | **Atende** | JSON sempre por `Response.json`/`JSON.stringify`. |  |
| V1.2.4 | 1 | Verify that data selection or database queries (e.g., SQL, HQL, NoSQL, Cypher) use parameterized queries, ORMs, entity frameworks, or are otherwise pr… | **Atende** | Banco só por supabase-js/PostgREST com parâmetros e RPC; busca com `.like` parametrizado (`buscarChamados`); sem SQL montado com texto. |  |
| V1.2.5 | 1 | Verify that the application protects against OS command injection and that operating system calls use parameterized OS queries or use contextual comma… | **Não se aplica** | O app não chama o sistema operacional. |  |
| V1.2.6 | 2 | Verify that the application protects against LDAP injection vulnerabilities, or that specific security controls to prevent LDAP injection have been im… | **Não se aplica** | Sem LDAP. |  |
| V1.2.7 | 2 | Verify that the application is protected against XPath injection attacks by using query parameterization or precompiled queries. | **Não se aplica** | Sem XPath. |  |
| V1.2.8 | 2 | Verify that LaTeX processors are configured securely (such as not using the "--shell-escape" flag) and an allowlist of commands is used to prevent LaT… | **Não se aplica** | Sem LaTeX. |  |
| V1.2.9 | 2 | Verify that the application escapes special characters in regular expressions (typically using a backslash) to prevent them from being misinterpreted … | **Atende** | Texto do usuário escapado antes de virar regex (`escaparRegex` em `roteamento.ts`, `escapar` em `analise/apelidos.ts`); demais regex com constantes. Semgrep `detect-non-literal-regexp`: 3 casos triados, todos seguros. |  |
| V1.3.1 | 1 | Verify that all untrusted HTML input from WYSIWYG editors or similar is sanitized using a well-known and secure HTML sanitization library or framework… | **Não se aplica** | Sem editor de HTML. |  |
| V1.3.2 | 1 | Verify that the application avoids the use of eval() or other dynamic code execution features such as Spring Expression Language (SpEL). Where there i… | **Atende** | Sem `eval`/`new Function` (busca no código e Semgrep). |  |
| V1.3.3 | 2 | Verify that data being passed to a potentially dangerous context is sanitized beforehand to enforce safety measures, such as only allowing characters … | **Atende** | Texto ao modelo mascarado (`guardrails/mascaramento.ts`); ao banco, parametrizado. |  |
| V1.3.4 | 2 | Verify that user-supplied Scalable Vector Graphics (SVG) scriptable content is validated or sanitized to contain only tags and attributes (such as dra… | **Atende** | SVG recusado no upload (só PNG/JPEG/WebP pelos bytes): teste manual 415. |  |
| V1.3.5 | 2 | Verify that the application sanitizes or disables user-supplied scriptable or expression template language content, such as Markdown, CSS or XSL style… | **Atende** | Sem Markdown, CSS ou template do usuário renderizado: texto puro. |  |
| V1.3.6 | 2 | Verify that the application protects against Server-side Request Forgery (SSRF) attacks, by validating untrusted data against an allowlist of protocol… | **Atende** | Sem URL vinda do usuário; destinos fixos (Supabase, Gemini) e `OLLAMA_URL` só por configuração do servidor. |  |
| V1.3.7 | 2 | Verify that the application protects against template injection attacks by not allowing templates to be built based on untrusted input. Where there is… | **Não se aplica** | Sem template de servidor montado com entrada. |  |
| V1.3.8 | 2 | Verify that the application appropriately sanitizes untrusted input before use in Java Naming and Directory Interface (JNDI) queries and that JNDI is … | **Não se aplica** | Sem JNDI. |  |
| V1.3.9 | 2 | Verify that the application sanitizes content before it is sent to memcache to prevent injection attacks. | **Não se aplica** | Sem memcache. |  |
| V1.3.10 | 2 | Verify that format strings which might resolve in an unexpected or malicious way when used are sanitized before being processed. | **Atende** | Semgrep `unsafe-formatstring`: 3 casos em `console.log` com texto interno (falsos positivos). |  |
| V1.3.11 | 2 | Verify that the application sanitizes user input before passing to mail systems to protect against SMTP or IMAP injection. | **Não se aplica** | O app não envia e-mail. |  |
| V1.4.1 | 2 | Verify that the application uses memory-safe string, safer memory copy and pointer arithmetic to detect or prevent stack, buffer, or heap overflows. | **Não se aplica** | JavaScript/TypeScript (memória gerenciada). |  |
| V1.4.2 | 2 | Verify that sign, range, and input validation techniques are used to prevent integer overflows. | **Atende** | Números validados por zod (inteiro, mínimo e máximo, ex.: `pagina` até 10.000). |  |
| V1.4.3 | 2 | Verify that dynamically allocated memory and resources are released, and that references or pointers to freed memory are removed or set to null to pre… | **Não se aplica** | Memória gerenciada (coletor de lixo). |  |
| V1.5.1 | 1 | Verify that the application configures XML parsers to use a restrictive configuration and that unsafe features such as resolving external entities are… | **Não se aplica** | Sem XML. |  |
| V1.5.2 | 2 | Verify that deserialization of untrusted data enforces safe input handling, such as using an allowlist of object types or restricting client-defined o… | **Atende** | Só `JSON.parse` com validação zod; sem desserialização de objetos. |  |

## V2 Validation and Business Logic (11)

Resumo: Atende 7, Parcial 4

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V2.1.1 | 1 | Verify that the application's documentation defines input validation rules for how to check the validity of data items against an expected structure. … | **Parcial** | Regras de entrada nos esquemas zod do código e no README (APIs); sem documento único. | A-22 |
| V2.1.2 | 2 | Verify that the application's documentation defines how to validate the logical and contextual consistency of combined data items, such as checking th… | **Parcial** | Combinações (RP só em hardware de interno, solução ao resolver) no código e no CLAUDE.md §2; sem documento de validação. | A-22 |
| V2.1.3 | 2 | Verify that expectations for business logic limits and validations are documented, including both per-user and globally across the application. | **Parcial** | Limites por IP em `docs/revisao-seguranca.md` §3 e regra do CAR (24 h); sem documento único por usuário e global. | A-22 |
| V2.2.1 | 1 | Verify that input is validated to enforce business or functional expectations for that input. This should either use positive validation against an al… | **Atende** | zod com listas permitidas (enums, regex, tamanhos) em todas as rotas que recebem dados. |  |
| V2.2.2 | 1 | Verify that the application is designed to enforce input validation at a trusted service layer. While client-side validation improves usability and sh… | **Atende** | Validação no servidor (rotas); a do formulário é só conveniência. |  |
| V2.2.3 | 2 | Verify that the application ensures that combinations of related data items are reasonable according to the pre-defined rules. | **Atende** | Combinações conferidas: RP só em hardware de interno; externo sem RP; resolver exige solução (`permissoes.ts`, `historico.ts`). |  |
| V2.3.1 | 1 | Verify that the application will only process business logic flows for the same user in the expected sequential step order and without skipping steps. | **Atende** | Ações do chat só se oferecidas na última resposta: teste manual 409 "ação não disponível nesta etapa". |  |
| V2.3.2 | 2 | Verify that business logic limits are implemented per the application's documentation to avoid business logic flaws being exploited. | **Atende** | Limites implementados: CAR 1 a cada 24 h no banco, 3 prints por chamado, limites por IP. |  |
| V2.3.3 | 2 | Verify that transactions are being used at the business logic level such that either a business logic operation succeeds in its entirety or it is roll… | **Parcial** | Chamado e sugestão de categoria são gravações separadas: se a segunda falhar, o chamado fica sem sugestão (sem perda de dado). |  |
| V2.3.4 | 2 | Verify that business logic level locking mechanisms are used to ensure that limited quantity resources (such as theater seats or delivery slots) canno… | **Atende** | Trava contra clique duplo (update condicional em `conversas`) e CAR atômico no banco. |  |
| V2.4.1 | 2 | Verify that anti-automation controls are in place to protect against excessive calls to application functions that could lead to data exfiltration, ga… | **Atende** | Limite de requisições por IP no banco em 26 das 29 rotas (faltam `/api/eu`, logout e `/api/health`, de baixo risco). | A-20 |

## V3 Web Frontend Security (19)

Resumo: Atende 10, Parcial 4, Não atende 3, Não se aplica 2

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V3.2.1 | 1 | Verify that security controls are in place to prevent browsers from rendering content or functionality in HTTP responses in an incorrect context (e.g.… | **Parcial** | APIs com `nosniff`; prints conferidos pelos bytes. A CSP `sandbox` da rota de prints é sobrescrita pela configuração geral (teste manual). | A-08 |
| V3.2.2 | 1 | Verify that content intended to be displayed as text, rather than rendered as HTML, is handled using safe rendering functions (such as createTextNode … | **Atende** | React renderiza como texto; nenhum `dangerouslySetInnerHTML`. |  |
| V3.3.1 | 1 | Verify that cookies have the 'Secure' attribute set, and if the '\__Host-' prefix is not used for the cookie name, the '__Secure-' prefix must be used… | **Parcial** | `Secure` em produção (`OPCOES_COOKIE_SESSAO`); nome do cookie sem prefixo `__Host-`/`__Secure-`. | A-09 |
| V3.3.2 | 2 | Verify that each cookie's 'SameSite' attribute value is set according to the purpose of the cookie, to limit exposure to user interface redress attack… | **Atende** | `SameSite=Lax` no cookie da sessão. |  |
| V3.3.3 | 2 | Verify that cookies have the '__Host-' prefix for the cookie name unless they are explicitly designed to be shared with other hosts. | **Não atende** | Cookie da sessão sem prefixo `__Host-`. | A-09 |
| V3.3.4 | 2 | Verify that if the value of a cookie is not meant to be accessible to client-side scripts (such as a session token), the cookie must have the 'HttpOnl… | **Atende** | `HttpOnly`; o token fica só no cookie (o navegador não usa o Supabase). |  |
| V3.4.1 | 1 | Verify that a Strict-Transport-Security header field is included on all responses to enforce an HTTP Strict Transport Security (HSTS) policy. A maximu… | **Atende** | HSTS de 2 anos com `includeSubDomains` (`next.config.ts`; ZAP). |  |
| V3.4.2 | 1 | Verify that the Cross-Origin Resource Sharing (CORS) Access-Control-Allow-Origin header field is a fixed value by the application, or if the Origin HT… | **Atende** | Sem CORS: nenhuma `Access-Control-Allow-Origin` para outra origem (teste manual). |  |
| V3.4.3 | 2 | Verify that HTTP responses include a Content-Security-Policy response header field which defines directives to ensure the browser only loads and execu… | **Não atende** | CSP sem `default-src` e `script-src` (ZAP e Wapiti). Pendência da Sprint 21. | A-07 |
| V3.4.4 | 2 | Verify that all HTTP responses contain an 'X-Content-Type-Options: nosniff' header field. This instructs browsers not to use content sniffing and MIME… | **Atende** | `nosniff` em todas as respostas (ZAP). |  |
| V3.4.5 | 2 | Verify that the application sets a referrer policy to prevent leakage of technically sensitive data to third-party services via the 'Referer' HTTP req… | **Atende** | `Referrer-Policy: strict-origin-when-cross-origin`. |  |
| V3.4.6 | 2 | Verify that the web application uses the frame-ancestors directive of the Content-Security-Policy header field for every HTTP response to ensure that … | **Atende** | `frame-ancestors 'none'` e `X-Frame-Options: DENY`. |  |
| V3.5.1 | 1 | Verify that, if the application does not rely on the CORS preflight mechanism to prevent disallowed cross-origin requests to use sensitive functionali… | **Parcial** | Proteção contra requisição forjada depende só do `SameSite=Lax`; as rotas não conferem `Origin` nem `Content-Type`. | A-19 |
| V3.5.2 | 1 | Verify that, if the application relies on the CORS preflight mechanism to prevent disallowed cross-origin use of sensitive functionality, it is not po… | **Não se aplica** | O app não depende do preflight de CORS (ver V3.5.1). |  |
| V3.5.3 | 1 | Verify that HTTP requests to sensitive functionality use appropriate HTTP methods such as POST, PUT, PATCH, or DELETE, and not methods defined by the … | **Parcial** | Funções sensíveis por POST/PUT/PATCH; `GET /api/health` dispara a limpeza dos registros da IA (no máximo a cada 6 h). | A-11 |
| V3.5.4 | 2 | Verify that separate applications are hosted on different hostnames to leverage the restrictions provided by same-origin policy, including how documen… | **Atende** | Host próprio (`sti-atende.vercel.app`); `vercel.app` está na Public Suffix List. |  |
| V3.5.5 | 2 | Verify that messages received by the postMessage interface are discarded if the origin of the message is not trusted, or if the syntax of the message … | **Não se aplica** | Sem `postMessage` (busca no código). |  |
| V3.7.1 | 2 | Verify that the application only uses client-side technologies which are still supported and considered secure. Examples of technologies which do not … | **Atende** | Sem tecnologias obsoletas. |  |
| V3.7.2 | 2 | Verify that the application will only automatically redirect the user to a different hostname or domain (which is not controlled by the application) w… | **Não atende** | Retorno depois do login (`voltar`) aceita `/\host` e `/<tab>/host`: confirmado no Chromium. | A-02 |

## V4 API and Web Service (10)

Resumo: Não se aplica 6, Plataforma 2, Parcial 1, A verificar (24.4) 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V4.1.1 | 1 | Verify that every HTTP response with a message body contains a Content-Type header field that matches the actual content of the response, including th… | **Parcial** | `Content-Type` correto; JSON sem o parâmetro `charset` (JSON é UTF-8 por definição). | A-16 |
| V4.1.2 | 2 | Verify that only user-facing endpoints (intended for manual web-browser access) automatically redirect from HTTP to HTTPS, while other services or end… | **Plataforma** | A Vercel redireciona HTTP para HTTPS em todo o domínio, inclusive APIs. A conferir na 24.4. |  |
| V4.1.3 | 2 | Verify that any HTTP header field used by the application and set by an intermediary layer, such as a load balancer, a web proxy, or a backend-for-fro… | **A verificar (24.4)** | O IP dos limites vem de `X-Forwarded-For`: depende de a Vercel sobrescrever o cabeçalho. | A-20 |
| V4.2.1 | 2 | Verify that all application components (including load balancers, firewalls, and application servers) determine boundaries of incoming HTTP messages u… | **Plataforma** | Limites das mensagens HTTP tratados pela Vercel e pelo Node. |  |
| V4.3.1 | 2 | Verify that a query allowlist, depth limiting, amount limiting, or query cost analysis is used to prevent GraphQL or data layer expression Denial of S… | **Não se aplica** | Sem GraphQL (o PostgREST não é exposto ao navegador). |  |
| V4.3.2 | 2 | Verify that GraphQL introspection queries are disabled in the production environment unless the GraphQL API is meant to be used by other parties. | **Não se aplica** | Sem GraphQL. |  |
| V4.4.1 | 1 | Verify that WebSocket over TLS (WSS) is used for all WebSocket connections. | **Não se aplica** | Sem WebSocket. |  |
| V4.4.2 | 2 | Verify that, during the initial HTTP WebSocket handshake, the Origin header field is checked against a list of origins allowed for the application. | **Não se aplica** | Sem WebSocket. |  |
| V4.4.3 | 2 | Verify that, if the application's standard session management cannot be used, dedicated tokens are being used for this, which comply with the relevant… | **Não se aplica** | Sem WebSocket. |  |
| V4.4.4 | 2 | Verify that dedicated WebSocket session management tokens are initially obtained or validated through the previously authenticated HTTPS session when … | **Não se aplica** | Sem WebSocket. |  |

## V5 File Handling (9)

Resumo: Atende 4, Parcial 2, Não se aplica 2, Não atende 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V5.1.1 | 2 | Verify that the documentation defines the permitted file types, expected file extensions, and maximum size (including unpacked size) for each upload f… | **Parcial** | Tipos e tamanho no código (`lib/imagem.ts`, 3 prints por chamado) e no README; sem documento de upload. | A-22 |
| V5.2.1 | 1 | Verify that the application will only accept files of a size which it can process without causing a loss of performance or a denial of service attack. | **Atende** | Limite de tamanho: arquivo de 6 MB recusado (413) no teste manual. |  |
| V5.2.2 | 1 | Verify that when the application accepts a file, either on its own or within an archive such as a zip file, it checks if the file extension matches an… | **Atende** | Tipo conferido pelos bytes: SVG e HTML disfarçado de PNG recusados (415). |  |
| V5.2.3 | 2 | Verify that the application checks compressed files (e.g., zip, gz, docx, odt) against maximum allowed uncompressed size and against maximum number of… | **Não se aplica** | Sem arquivos compactados. |  |
| V5.3.1 | 1 | Verify that files uploaded or generated by untrusted input and stored in a public folder, are not executed as server-side program code when accessed d… | **Atende** | Bucket privado; servido por rota com tipo de imagem; nada é executado. |  |
| V5.3.2 | 1 | Verify that when the application creates file paths for file operations, instead of user-submitted filenames, it uses internally generated or trusted … | **Atende** | Caminhos gerados pelo sistema (uuid); o nome do arquivo do usuário é ignorado. |  |
| V5.4.1 | 2 | Verify that the application validates or ignores user-submitted filenames, including in a JSON, JSONP, or URL parameter and specifies a filename in th… | **Parcial** | Nome do usuário ignorado; a resposta não define `Content-Disposition`. | A-08 |
| V5.4.2 | 2 | Verify that file names served (e.g., in HTTP response header fields or email attachments) are encoded or sanitized (e.g., following RFC 6266) to prese… | **Não se aplica** | Nomes de arquivo não são servidos. |  |
| V5.4.3 | 2 | Verify that files obtained from untrusted sources are scanned by antivirus scanners to prevent serving of known malicious content. | **Não atende** | Sem antivírus nos prints (só imagens conferidas pelos bytes, servidas com `nosniff`). | A-17 |

## V6 Authentication (35)

Resumo: Não se aplica 12, Não atende 11, Atende 9, Parcial 2, Plataforma 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V6.1.1 | 1 | Verify that application documentation defines how controls such as rate limiting, anti-automation, and adaptive response, are used to defend against a… | **Parcial** | Limite de login (10/min por IP) documentado na revisão da S21; sem documento único de defesa contra força bruta. | A-22 |
| V6.1.2 | 2 | Verify that a list of context-specific words is documented in order to prevent their use in passwords. The list could include permutations of organiza… | **Não atende** | Sem lista de palavras do contexto (SEMA, STI, SIMLAM...) proibidas em senhas. | A-06 |
| V6.1.3 | 2 | Verify that, if the application includes multiple authentication pathways, these are all documented together with the security controls and authentica… | **Atende** | Um só caminho de autenticação (e-mail e senha no Supabase). |  |
| V6.2.1 | 1 | Verify that user set passwords are at least 8 characters in length although a minimum of 15 characters is strongly recommended. | **Não atende** | Mínimo de 6 caracteres (formulário, API e padrão do Supabase). | A-06 |
| V6.2.2 | 1 | Verify that users can change their password. | **Não atende** | Sem troca de senha no app. | A-05 |
| V6.2.3 | 1 | Verify that password change functionality requires the user's current and new password. | **Não atende** | Sem troca de senha no app. | A-05 |
| V6.2.4 | 1 | Verify that passwords submitted during account registration or password change are checked against an available set of, at least, the top 3000 passwor… | **Não atende** | Sem checagem contra senhas comuns. | A-06 |
| V6.2.5 | 1 | Verify that passwords of any composition can be used, without rules limiting the type of characters permitted. There must be no requirement for a mini… | **Atende** | Sem regras de composição. |  |
| V6.2.6 | 1 | Verify that password input fields use type=password to mask the entry. Applications may allow the user to temporarily view the entire masked password,… | **Atende** | `type="password"` (`FormLogin.tsx`). |  |
| V6.2.7 | 1 | Verify that "paste" functionality, browser password helpers, and external password managers are permitted. | **Atende** | Colar permitido; `autocomplete="current-password"`. |  |
| V6.2.8 | 1 | Verify that the application verifies the user's password exactly as received from the user, without any modifications such as truncation or case trans… | **Parcial** | A API não altera a senha (sem `trim`, até 200 caracteres), mas o Supabase guarda com bcrypt, que considera só os primeiros 72 bytes. |  |
| V6.2.9 | 2 | Verify that passwords of at least 64 characters are permitted. | **Atende** | Aceita até 200 caracteres. |  |
| V6.2.10 | 2 | Verify that a user's password stays valid until it is discovered to be compromised or the user rotates it. The application must not require periodic c… | **Atende** | Sem troca periódica obrigatória. |  |
| V6.2.11 | 2 | Verify that the documented list of context specific words is used to prevent easy to guess passwords being created. | **Não atende** | Ver V6.1.2. | A-06 |
| V6.2.12 | 2 | Verify that passwords submitted during account registration or password changes are checked against a set of breached passwords. | **Não atende** | Sem checagem de senhas vazadas (no Supabase, essa proteção é de plano pago). | A-06 |
| V6.3.1 | 1 | Verify that controls to prevent attacks such as credential stuffing and password brute force are implemented according to the application's security d… | **Atende** | Limite de 10 tentativas por minuto por IP (`/api/auth/login`) mais os limites do Supabase; mensagem genérica. | A-20 |
| V6.3.2 | 1 | Verify that default user accounts (e.g., "root", "admin", or "sa") are not present in the application or are disabled. | **Não atende** | Contas de demonstração (inclusive STI) com senha fixa publicada no código do navegador e acesso rápido na tela de login. | A-01 |
| V6.3.3 | 2 | Verify that either a multi-factor authentication mechanism or a combination of single-factor authentication mechanisms, must be used in order to acces… | **Não atende** | Sem MFA. | A-03 |
| V6.3.4 | 2 | Verify that, if the application includes multiple authentication pathways, there are no undocumented pathways and that security controls and authentic… | **Atende** | Sem caminhos não documentados; proxy e rotas conferem a sessão. |  |
| V6.4.1 | 1 | Verify that system generated initial passwords or activation codes are securely randomly generated, follow the existing password policy, and expire af… | **Não atende** | Senha inicial das contas de demonstração fixa e pública; não expira. | A-01 |
| V6.4.2 | 1 | Verify that password hints or knowledge-based authentication (so-called "secret questions") are not present. | **Atende** | Sem dicas nem perguntas secretas. |  |
| V6.4.3 | 2 | Verify that a secure process for resetting a forgotten password is implemented, that does not bypass any enabled multi-factor authentication mechanism… | **Não atende** | Sem recuperação de senha no app. | A-05 |
| V6.4.4 | 2 | Verify that if a multi-factor authentication factor is lost, evidence of identity proofing is performed at the same level as during enrollment. | **Não se aplica** | Sem MFA (vira aplicável com A-03). |  |
| V6.5.1 | 2 | Verify that lookup secrets, out-of-band authentication requests or codes, and time-based one-time passwords (TOTPs) are only successfully usable once. | **Não se aplica** | Sem códigos de uso único. |  |
| V6.5.2 | 2 | Verify that, when being stored in the application's backend, lookup secrets with less than 112 bits of entropy (19 random alphanumeric characters or 3… | **Não se aplica** | Sem códigos de uso único. |  |
| V6.5.3 | 2 | Verify that lookup secrets, out-of-band authentication code, and time-based one-time password seeds, are generated using a Cryptographically Secure Ps… | **Não se aplica** | Sem códigos de uso único. |  |
| V6.5.4 | 2 | Verify that lookup secrets and out-of-band authentication codes have a minimum of 20 bits of entropy (typically 4 random alphanumeric characters or 6 … | **Não se aplica** | Sem códigos de uso único. |  |
| V6.5.5 | 2 | Verify that out-of-band authentication requests, codes, or tokens, as well as time-based one-time passwords (TOTPs) have a defined lifetime. Out of ba… | **Não se aplica** | Sem códigos de uso único. |  |
| V6.6.1 | 2 | Verify that authentication mechanisms using the Public Switched Telephone Network (PSTN) to deliver One-time Passwords (OTPs) via phone or SMS are off… | **Não se aplica** | Sem SMS ou telefone. |  |
| V6.6.2 | 2 | Verify that out-of-band authentication requests, codes, or tokens are bound to the original authentication request for which they were generated and a… | **Não se aplica** | Sem autenticação fora de banda. |  |
| V6.6.3 | 2 | Verify that a code based out-of-band authentication mechanism is protected against brute force attacks by using rate limiting. Consider also using a c… | **Não se aplica** | Sem autenticação fora de banda. |  |
| V6.8.1 | 2 | Verify that, if the application supports multiple identity providers (IdPs), the user's identity cannot be spoofed via another supported identity prov… | **Não se aplica** | Um só provedor de identidade. |  |
| V6.8.2 | 2 | Verify that the presence and integrity of digital signatures on authentication assertions (for example on JWTs or SAML assertions) are always validate… | **Plataforma** | O app não aceita token sem validar: `getUser()` consulta o Supabase Auth a cada requisição. |  |
| V6.8.3 | 2 | Verify that SAML assertions are uniquely processed and used only once within the validity period to prevent replay attacks. | **Não se aplica** | Sem SAML. |  |
| V6.8.4 | 2 | Verify that, if an application uses a separate Identity Provider (IdP) and expects specific authentication strength, methods, or recentness for specif… | **Não se aplica** | Sem provedor externo de identidade. |  |

## V7 Session Management (18)

Resumo: Não atende 5, Não se aplica 4, Atende 4, Plataforma 2, A verificar (24.4) 2, Parcial 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V7.1.1 | 2 | Verify that the user's session inactivity timeout and absolute maximum session lifetime are documented, are appropriate in combination with other cont… | **Não atende** | Sem política documentada de inatividade e duração máxima (cookie de até 400 dias; renovação automática). | A-04 |
| V7.1.2 | 2 | Verify that the documentation defines how many concurrent (parallel) sessions are allowed for one account as well as the intended behaviors and action… | **Não atende** | Sessões simultâneas não documentadas. | A-04 |
| V7.1.3 | 2 | Verify that all systems that create and manage user sessions as part of a federated identity management ecosystem (such as SSO systems) are documented… | **Não se aplica** | Sem SSO federado. |  |
| V7.2.1 | 1 | Verify that the application performs all session token verification using a trusted, backend service. | **Atende** | Token verificado no Supabase a cada requisição (`getUser`, `src/lib/auth.ts` e `src/proxy.ts`). |  |
| V7.2.2 | 1 | Verify that the application uses either self-contained or reference tokens that are dynamically generated for session management, i.e. not using stati… | **Atende** | Tokens dinâmicos (acesso e renovação do Supabase). |  |
| V7.2.3 | 1 | Verify that if reference tokens are used to represent user sessions, they are unique and generated using a cryptographically secure pseudo-random numb… | **Plataforma** | Tokens de renovação gerados pelo Supabase. |  |
| V7.2.4 | 1 | Verify that the application generates a new session token on user authentication, including re-authentication, and terminates the current session toke… | **Plataforma** | Sessão nova a cada login (Supabase). |  |
| V7.3.1 | 2 | Verify that there is an inactivity timeout such that re-authentication is enforced according to risk analysis and documented security decisions. | **Não atende** | Sem tempo de inatividade. | A-04 |
| V7.3.2 | 2 | Verify that there is an absolute maximum session lifetime such that re-authentication is enforced according to risk analysis and documented security d… | **Não atende** | Sem duração máxima absoluta. | A-04 |
| V7.4.1 | 1 | Verify that when session termination is triggered (such as logout or expiration), the application disallows any further use of the session. For refere… | **A verificar (24.4)** | `signOut` revoga a renovação; conferir no HML se o token de acesso ainda vale até expirar. |  |
| V7.4.2 | 1 | Verify that the application terminates all active sessions when a user account is disabled or deleted (such as an employee leaving the company). | **A verificar (24.4)** | Banir a conta no Supabase deve derrubar o acesso (`getUser` falha); conferir no HML. |  |
| V7.4.3 | 2 | Verify that the application gives the option to terminate all other active sessions after a successful change or removal of any authentication factor … | **Não se aplica** | Sem troca de senha nem MFA (vira aplicável com A-03 e A-05). |  |
| V7.4.4 | 2 | Verify that all pages that require authentication have easy and visible access to logout functionality. | **Atende** | "Sair" visível em todas as telas autenticadas (`AppShell.tsx`, barra do celular). |  |
| V7.4.5 | 2 | Verify that application administrators are able to terminate active sessions for an individual user or for all users. | **Parcial** | Encerrar sessões só pelo painel do Supabase (sem tela no app). | A-04 |
| V7.5.1 | 2 | Verify that the application requires full re-authentication before allowing modifications to sensitive account attributes which may affect authenticat… | **Não se aplica** | Sem edição de atributos de conta no app. |  |
| V7.5.2 | 2 | Verify that users are able to view and (having authenticated again with at least one factor) terminate any or all currently active sessions. | **Não atende** | O usuário não vê nem encerra as próprias sessões. | A-04 |
| V7.6.1 | 2 | Verify that session lifetime and termination between Relying Parties (RPs) and Identity Providers (IdPs) behave as documented, requiring re-authentica… | **Não se aplica** | Sem provedor externo de identidade. |  |
| V7.6.2 | 2 | Verify that creation of a session requires either the user's consent or an explicit action, preventing the creation of new application sessions withou… | **Atende** | Sessão só por login explícito. |  |

## V8 Authorization (7)

Resumo: Atende 5, Parcial 1, Não se aplica 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V8.1.1 | 1 | Verify that authorization documentation defines rules for restricting function-level and data-specific access based on consumer permissions and resour… | **Atende** | Perfis e regras documentados (CLAUDE.md §2, README, `permissoes.ts`). |  |
| V8.1.2 | 2 | Verify that authorization documentation defines rules for field-level access restrictions (both read and write) based on consumer permissions and reso… | **Parcial** | Campos por perfil no código (`visaoUsuario`), sem documento. | A-22 |
| V8.2.1 | 1 | Verify that the application ensures that function-level access is restricted to consumers with explicit permissions. | **Atende** | Funções da STI barradas: proxy (`ROTAS_STI`) e rotas (403 com corpo válido no teste manual). | A-13 |
| V8.2.2 | 1 | Verify that the application ensures that data-specific access is restricted to consumers with explicit permissions to specific data items to mitigate … | **Atende** | Chamado, print e conversa de outra pessoa: 404 (teste manual); `podeVer`; conversa só do dono. |  |
| V8.2.3 | 2 | Verify that the application ensures that field-level access is restricted to consumers with explicit permissions to specific fields to mitigate broken… | **Atende** | Campos extras descartados pelo zod (teste: solicitante, status e prioridade enviados pelo cliente foram ignorados). |  |
| V8.3.1 | 1 | Verify that the application enforces authorization rules at a trusted service layer and doesn't rely on controls that an untrusted consumer could mani… | **Atende** | Autorização no servidor (proxy e rotas), nunca na tela. |  |
| V8.4.1 | 2 | Verify that multi-tenant applications use cross-tenant controls to ensure consumer operations will never affect tenants with which they do not have pe… | **Não se aplica** | Não é multi-inquilino. |  |

## V9 Self-contained Tokens (7)

Resumo: Plataforma 7

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V9.1.1 | 1 | Verify that self-contained tokens are validated using their digital signature or MAC to protect against tampering before accepting the token's content… | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.1.2 | 1 | Verify that only algorithms on an allowlist can be used to create and verify self-contained tokens, for a given context. The allowlist must include th… | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.1.3 | 1 | Verify that key material that is used to validate self-contained tokens is from trusted pre-configured sources for the token issuer, preventing attack… | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.2.1 | 1 | Verify that, if a validity time span is present in the token data, the token and its content are accepted only if the verification time is within this… | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.2.2 | 2 | Verify that the service receiving a token validates the token to be the correct type and is meant for the intended purpose before accepting the token'… | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.2.3 | 2 | Verify that the service only accepts tokens which are intended for use with that service (audience). For JWTs, this can be achieved by validating the … | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |
| V9.2.4 | 2 | Verify that, if a token issuer uses the same private key for issuing tokens to different audiences, the issued tokens contain an audience restriction … | **Plataforma** | O app não valida JWT por conta própria: usa `getUser()` no Supabase Auth, que confere assinatura, validade e público. |  |

## V10 OAuth and OIDC (29)

Resumo: Não se aplica 29

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V10.1.1 | 2 | Verify that tokens are only sent to components that strictly need them. For example, when using a backend-for-frontend pattern for browser-based JavaS… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.1.2 | 2 | Verify that the client only accepts values from the authorization server (such as the authorization code or ID Token) if these values result from an a… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.2.1 | 2 | Verify that, if the code flow is used, the OAuth client has protection against browser-based request forgery attacks, commonly known as cross-site req… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.2.2 | 2 | Verify that, if the OAuth client can interact with more than one authorization server, it has a defense against mix-up attacks. For example, it could … | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.3.1 | 2 | Verify that the resource server only accepts access tokens that are intended for use with that service (audience). The audience may be included in a s… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.3.2 | 2 | Verify that the resource server enforces authorization decisions based on claims from the access token that define delegated authorization. If claims … | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.3.3 | 2 | Verify that if an access control decision requires identifying a unique user from an access token (JWT or related token introspection response), the r… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.3.4 | 2 | Verify that, if the resource server requires specific authentication strength, methods, or recentness, it verifies that the presented access token sat… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.1 | 1 | Verify that the authorization server validates redirect URIs based on a client-specific allowlist of pre-registered URIs using exact string comparison… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.2 | 1 | Verify that, if the authorization server returns the authorization code in the authorization response, it can be used only once for a token request. F… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.3 | 1 | Verify that the authorization code is short-lived. The maximum lifetime can be up to 10 minutes for L1 and L2 applications and up to 1 minute for L3 a… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.4 | 1 | Verify that for a given client, the authorization server only allows the usage of grants that this client needs to use. Note that the grants 'token' (… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.5 | 1 | Verify that the authorization server mitigates refresh token replay attacks for public clients, preferably using sender-constrained refresh tokens, i.… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.6 | 2 | Verify that, if the code grant is used, the authorization server mitigates authorization code interception attacks by requiring proof key for code exc… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.7 | 2 | Verify that if the authorization server supports unauthenticated dynamic client registration, it mitigates the risk of malicious client applications. … | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.8 | 2 | Verify that refresh tokens have an absolute expiration, including if sliding refresh token expiration is applied. | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.9 | 2 | Verify that refresh tokens and reference access tokens can be revoked by an authorized user using the authorization server user interface, to mitigate… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.10 | 2 | Verify that confidential client is authenticated for client-to-authorized server backchannel requests such as token requests, pushed authorization req… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.4.11 | 2 | Verify that the authorization server configuration only assigns the required scopes to the OAuth client. | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.5.1 | 2 | Verify that the client (as the relying party) mitigates ID Token replay attacks. For example, by ensuring that the 'nonce' claim in the ID Token match… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.5.2 | 2 | Verify that the client uniquely identifies the user from ID Token claims, usually the 'sub' claim, which cannot be reassigned to other users (for the … | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.5.3 | 2 | Verify that the client rejects attempts by a malicious authorization server to impersonate another authorization server through authorization server m… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.5.4 | 2 | Verify that the client validates that the ID Token is intended to be used for that client (audience) by checking that the 'aud' claim from the token i… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.5.5 | 2 | Verify that, when using OIDC back-channel logout, the relying party mitigates denial of service through forced logout and cross-JWT confusion in the l… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.6.1 | 2 | Verify that the OpenID Provider only allows values 'code', 'ciba', 'id_token', or 'id_token code' for response mode. Note that 'code' is preferred ove… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.6.2 | 2 | Verify that the OpenID Provider mitigates denial of service through forced logout. By obtaining explicit confirmation from the end-user or, if present… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.7.1 | 2 | Verify that the authorization server ensures that the user consents to each authorization request. If the identity of the client cannot be assured, th… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.7.2 | 2 | Verify that when the authorization server prompts for user consent, it presents sufficient and clear information about what is being consented to. Whe… | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |
| V10.7.3 | 2 | Verify that the user can review, modify, and revoke consents which the user has granted through the authorization server. | **Não se aplica** | Sem OAuth/OIDC: login próprio por e-mail e senha no Supabase. |  |

## V11 Cryptography (14)

Resumo: Atende 4, Plataforma 4, Não se aplica 4, Não atende 2

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V11.1.1 | 2 | Verify that there is a documented policy for management of cryptographic keys and a cryptographic key lifecycle that follows a key management standard… | **Não atende** | Sem política documentada de chaves (rotação da chave secreta do Supabase e da chave do Gemini). | A-22 |
| V11.1.2 | 2 | Verify that a cryptographic inventory is performed, maintained, regularly updated, and includes all cryptographic keys, algorithms, and certificates u… | **Não atende** | Sem inventário criptográfico. | A-22 |
| V11.2.1 | 2 | Verify that industry-validated implementations (including libraries and hardware-accelerated implementations) are used for cryptographic operations. | **Atende** | Bibliotecas padrão (Node `crypto`, TLS da plataforma, bcrypt do Supabase). |  |
| V11.2.2 | 2 | Verify that the application is designed with crypto agility such that random number, authenticated encryption, MAC, or hashing algorithms, key lengths… | **Plataforma** | Algoritmos escolhidos pelas plataformas. |  |
| V11.2.3 | 2 | Verify that all cryptographic primitives utilize a minimum of 128-bits of security based on the algorithm, key size, and configuration. For example, a… | **Plataforma** | Algoritmos das plataformas (TLS, bcrypt, SHA-256). |  |
| V11.3.1 | 1 | Verify that insecure block modes (e.g., ECB) and weak padding schemes (e.g., PKCS#1 v1.5) are not used. | **Não se aplica** | O app não cifra dados por conta própria. |  |
| V11.3.2 | 1 | Verify that only approved ciphers and modes such as AES with GCM are used. | **Não se aplica** | O app não cifra dados por conta própria. |  |
| V11.3.3 | 2 | Verify that encrypted data is protected against unauthorized modification preferably by using an approved authenticated encryption method or by combin… | **Não se aplica** | O app não cifra dados por conta própria. |  |
| V11.4.1 | 1 | Verify that only approved hash functions are used for general cryptographic use cases, including digital signatures, HMAC, KDF, and random bit generat… | **Atende** | SHA-256 no resumo do contexto (`ia/rastros.ts`). |  |
| V11.4.2 | 2 | Verify that passwords are stored using an approved, computationally intensive, key derivation function (also known as a "password hashing function"), … | **Plataforma** | Senhas com bcrypt no Supabase. |  |
| V11.4.3 | 2 | Verify that hash functions used in digital signatures, as part of data authentication or data integrity are collision resistant and have appropriate b… | **Atende** | SHA-256. |  |
| V11.4.4 | 2 | Verify that the application uses approved key derivation functions with key stretching parameters when deriving secret keys from passwords. The parame… | **Não se aplica** | O app não deriva chaves de senhas. |  |
| V11.5.1 | 2 | Verify that all random numbers and strings which are intended to be non-guessable must be generated using a cryptographically secure pseudo-random num… | **Atende** | `crypto.randomUUID`; nenhum `Math.random` no código do app. |  |
| V11.6.1 | 2 | Verify that only approved cryptographic algorithms and modes of operation are used for key generation and seeding, and digital signature generation an… | **Plataforma** | Chaves e assinaturas geradas pelas plataformas. |  |

## V12 Secure Communication (9)

Resumo: Plataforma 3, Não se aplica 2, Atende 2, Parcial 2

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V12.1.1 | 1 | Verify that only the latest recommended versions of the TLS protocol are enabled, such as TLS 1.2 and TLS 1.3. The latest version of the TLS protocol … | **Plataforma** | TLS da Vercel e do Supabase (1.2 e 1.3). A conferir na 24.4. |  |
| V12.1.2 | 2 | Verify that only recommended cipher suites are enabled, with the strongest cipher suites set as preferred. L3 applications must only support cipher su… | **Plataforma** | Suítes da Vercel e do Supabase. |  |
| V12.1.3 | 2 | Verify that the application validates that mTLS client certificates are trusted before using the certificate identity for authentication or authorizat… | **Não se aplica** | Sem mTLS. |  |
| V12.2.1 | 1 | Verify that TLS is used for all connectivity between a client and external facing, HTTP-based services, and does not fall back to insecure or unencryp… | **Atende** | HTTPS com HSTS. |  |
| V12.2.2 | 1 | Verify that external facing services use publicly trusted TLS certificates. | **Plataforma** | Certificados públicos da Vercel. |  |
| V12.3.1 | 2 | Verify that an encrypted protocol such as TLS is used for all inbound and outbound connections to and from the application, including monitoring syste… | **Parcial** | Supabase e Gemini por HTTPS; o adaptador do Ollama aceita `http://` (não usado; S25). | A-18 |
| V12.3.2 | 2 | Verify that TLS clients validate certificates received before communicating with a TLS server. | **Atende** | Verificação de certificado nunca desligada (busca no código). |  |
| V12.3.3 | 2 | Verify that TLS or another appropriate transport encryption mechanism used for all connectivity between internal, HTTP-based services within the appli… | **Parcial** | Ver V12.3.1. | A-18 |
| V12.3.4 | 2 | Verify that TLS connections between internal services use trusted certificates. Where internally generated or self-signed certificates are used, the c… | **Não se aplica** | Sem serviços internos com certificado próprio (Ollama fica para a S25). |  |

## V13 Configuration (13)

Resumo: Parcial 6, Atende 6, Não atende 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V13.1.1 | 2 | Verify that all communication needs for the application are documented. This must include external services which the application relies upon and case… | **Parcial** | Comunicações descritas em `AI_GATEWAY.md`, README e `.env.example`, sem inventário único. | A-22 |
| V13.2.1 | 2 | Verify that communications between backend application components that don't support the application's standard user session mechanism, including APIs… | **Atende** | Chave secreta do Supabase só no servidor; nenhuma variável `NEXT_PUBLIC_`. |  |
| V13.2.2 | 2 | Verify that communications between backend application components, including local or operating system services, APIs, middleware, and data layers, ar… | **Parcial** | O servidor usa a chave com acesso total ao banco (RLS sem políticas por desenho); sem menor privilégio por função. | A-24 |
| V13.2.3 | 2 | Verify that if a credential has to be used for service authentication, the credential being used by the consumer is not a default credential (e.g., ro… | **Atende** | Sem credenciais padrão nos serviços (chaves geradas pelos provedores). |  |
| V13.2.4 | 2 | Verify that an allowlist is used to define the external resources or systems with which the application is permitted to communicate (e.g., for outboun… | **Parcial** | Destinos fixos no código, sem allowlist de saída imposta no servidor. | A-22 |
| V13.2.5 | 2 | Verify that the web or application server is configured with an allowlist of resources or systems to which the server can send requests or load data o… | **Não atende** | Sem allowlist de saída configurada (a Vercel gratuita não oferece). | A-22 |
| V13.3.1 | 2 | Verify that a secrets management solution, such as a key vault, is used to securely create, store, control access to, and destroy backend secrets. The… | **Parcial** | Segredos nas variáveis da Vercel (cifradas), sem cofre dedicado; nada no código (Gitleaks: 0 segredos reais). |  |
| V13.3.2 | 2 | Verify that access to secret assets adheres to the principle of least privilege. | **Parcial** | Quem tem acesso à Vercel ou ao Supabase vê os segredos. |  |
| V13.4.1 | 1 | Verify that the application is deployed either without any source control metadata, including the .git or .svn folders, or in a way that these folders… | **Atende** | A Vercel não publica `.git`. |  |
| V13.4.2 | 2 | Verify that debug modes are disabled for all components in production environments to prevent exposure of debugging features and information leakage. | **Atende** | Build de produção, sem modo debug. |  |
| V13.4.3 | 2 | Verify that web servers do not expose directory listings to clients unless explicitly intended. | **Atende** | Sem listagem de diretórios (ZAP). |  |
| V13.4.4 | 2 | Verify that using the HTTP TRACE method is not supported in production environments, to avoid potential information leakage. | **Atende** | TRACE não suportado (500 genérico, sem eco). | A-15 |
| V13.4.5 | 2 | Verify that documentation (such as for internal APIs) and monitoring endpoints are not exposed unless explicitly intended. | **Parcial** | `/api/health` é público de propósito (monitoramento), mas mostra versão, commit, memória e o modelo de IA. | A-11 |

## V14 Data Protection (9)

Resumo: Parcial 5, Atende 4

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V14.1.1 | 2 | Verify that all sensitive data created and processed by the application has been identified and classified into protection levels. This includes data … | **Parcial** | Classificação para a IA (pública, interna, restrita à STI; real × fictício) e para os registros; sem classificação de todos os dados do app. | A-22 |
| V14.1.2 | 2 | Verify that all sensitive data protection levels have a documented set of protection requirements. This must include (but not be limited to) requireme… | **Parcial** | Requisitos por nível só para a IA e os registros. | A-22 |
| V14.2.1 | 1 | Verify that sensitive data is only sent to the server in the HTTP message body or header fields, and that the URL and query string do not contain sens… | **Parcial** | Dados no corpo, exceto o termo de busca de chamados, que vai na URL (pode ser nome ou RP). | A-25 |
| V14.2.2 | 2 | Verify that the application prevents sensitive data from being cached in server components, such as load balancers and application caches, or ensures … | **Atende** | Respostas com `private, no-store`; sem cache compartilhado de dados de usuário. |  |
| V14.2.3 | 2 | Verify that defined sensitive data is not sent to untrusted parties (e.g., user trackers) to prevent unwanted collection of data outside of the applic… | **Atende** | No código auditado, a política 1.2 bloqueia o envio ao Gemini em produção. Na produção atual (v1.18.0) o Gemini está ligado: risco R22, fora deste código. |  |
| V14.2.4 | 2 | Verify that controls around sensitive data related to encryption, integrity verification, retention, how the data is to be logged, access controls aro… | **Parcial** | Retenção definida para os registros da IA (90 dias); sem política de retenção para chamados. | A-22 |
| V14.3.1 | 1 | Verify that authenticated data is cleared from client storage, such as the browser DOM, after the client or session is terminated. The 'Clear-Site-Dat… | **Parcial** | Sair apaga o cookie; sem `Clear-Site-Data`. | A-12 |
| V14.3.2 | 2 | Verify that the application sets sufficient anti-caching HTTP response header fields (i.e., Cache-Control: no-store) so that sensitive data is not cac… | **Atende** | `Cache-Control: private, no-store` nas APIs e páginas (testes). |  |
| V14.3.3 | 2 | Verify that data stored in browser storage (such as localStorage, sessionStorage, IndexedDB, or cookies) does not contain sensitive data, with the exc… | **Atende** | `localStorage` só guarda a dica de instalação do app (não sensível). |  |

## V15 Secure Coding and Architecture (13)

Resumo: Atende 8, Parcial 4, A verificar (24.4) 1

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V15.1.1 | 1 | Verify that application documentation defines risk based remediation time frames for 3rd party component versions with vulnerabilities and for updatin… | **Atende** | Prazos por severidade em `docs/DEVSECOPS.md` (27/11/2026). |  |
| V15.1.2 | 2 | Verify that an inventory catalog, such as software bill of materials (SBOM), is maintained of all third-party libraries in use, including verifying th… | **Parcial** | SBOM CycloneDX gerado nesta auditoria (79 componentes); manutenção automática no GitHub na 24.2. |  |
| V15.1.3 | 2 | Verify that the application documentation identifies functionality which is time-consuming or resource-demanding. This must include how to prevent a l… | **Parcial** | Funções pesadas (IA, Inteligência, limpeza) com limites, mas sem documento único. | A-22 |
| V15.2.1 | 1 | Verify that the application only contains components which have not breached the documented update and remediation time frames. | **Parcial** | Produção: 0 vulnerabilidades conhecidas (npm audit); desenvolvimento: 7 moderadas. | A-21 |
| V15.2.2 | 2 | Verify that the application has implemented defenses against loss of availability due to functionality which is time-consuming or resource-demanding, … | **Atende** | Limites por IP, tempo limite de 8 s da IA, paginação, tamanho de entrada. |  |
| V15.2.3 | 2 | Verify that the production environment only includes functionality that is required for the application to function, and does not expose extraneous fu… | **Parcial** | O modo demonstração não roda na Vercel; a simulação do CAR continua no ar (pendência da S21). |  |
| V15.3.1 | 1 | Verify that the application only returns the required subset of fields from a data object. For example, it should not return an entire data object, as… | **Atende** | Visão reduzida para quem não é STI (`visaoUsuario`); `/api/eu` mínimo. |  |
| V15.3.2 | 2 | Verify that where the application backend makes calls to external URLs, it is configured to not follow redirects unless it is intended functionality. | **Atende** | Sem chamadas a URLs vindas do usuário (destinos fixos). |  |
| V15.3.3 | 2 | Verify that the application has countermeasures to protect against mass assignment attacks by limiting allowed fields per controller and action, e.g.,… | **Atende** | zod descarta campos não previstos (teste manual de atribuição em massa). |  |
| V15.3.4 | 2 | Verify that all proxying and middleware components transfer the user's original IP address correctly using trusted data fields that cannot be manipula… | **A verificar (24.4)** | Ver V4.1.3. | A-20 |
| V15.3.5 | 2 | Verify that the application explicitly ensures that variables are of the correct type and performs strict equality and comparator operations. This is … | **Atende** | TypeScript estrito, zod e comparações estritas (lint). |  |
| V15.3.6 | 2 | Verify that JavaScript code is written in a way that prevents prototype pollution, for example, by using Set() or Map() instead of object literals. | **Atende** | Sem mescla profunda de objetos vindos do usuário; chaves de consulta validadas por enum. |  |
| V15.3.7 | 2 | Verify that the application has defenses against HTTP parameter pollution attacks, particularly if the application framework makes no distinction abou… | **Atende** | Cada campo vem de uma só fonte (JSON ou query) e é validado por zod. |  |

## V16 Security Logging and Error Handling (16)

Resumo: Atende 7, Parcial 5, Não atende 4

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V16.1.1 | 2 | Verify that an inventory exists documenting the logging performed at each layer of the application's technology stack, what events are being logged, l… | **Não atende** | Sem inventário dos registros. | A-10 |
| V16.2.1 | 2 | Verify that each log entry includes necessary metadata (such as when, where, who, what) that would allow for a detailed investigation of the timeline … | **Atende** | Auditoria e eventos com quando, quem e o quê. |  |
| V16.2.2 | 2 | Verify that time sources for all logging components are synchronized, and that timestamps in security event metadata use UTC or include an explicit ti… | **Atende** | Horários em UTC (`timestamptz`, `toISOString`). |  |
| V16.2.3 | 2 | Verify that the application only stores or broadcasts logs to the files and services that are documented in the log inventory. | **Parcial** | Tabelas do banco e logs da Vercel, sem inventário. | A-10 |
| V16.2.4 | 2 | Verify that logs can be read and correlated by the log processor that is in use, preferably by using a common logging format. | **Parcial** | Tabelas estruturadas; `console` em texto. | A-10 |
| V16.2.5 | 2 | Verify that when logging sensitive data, the application enforces logging based on the data's protection level. For example, it may not be allowed to … | **Atende** | Registros sem o texto da mensagem; mascaramento. |  |
| V16.3.1 | 2 | Verify that all authentication operations are logged, including successful and unsuccessful attempts. Additional metadata, such as the type of authent… | **Não atende** | Login (sucesso e falha) não registrado pelo app (só nos registros do Supabase). | A-10 |
| V16.3.2 | 2 | Verify that failed authorization attempts are logged. For L3, this must include logging all authorization decisions, including logging when sensitive … | **Não atende** | Acesso negado (403/404) não registrado. | A-10 |
| V16.3.3 | 2 | Verify that the application logs the security events that are defined in the documentation and also logs attempts to bypass the security controls, suc… | **Parcial** | Eventos de segurança da IA registrados; tentativas de burlar a validação das APIs, não. | A-10 |
| V16.3.4 | 2 | Verify that the application logs unexpected errors and security control failures such as backend TLS failures. | **Parcial** | Erros inesperados em `console.error` (logs da Vercel); falha de controle da IA registrada. |  |
| V16.4.1 | 2 | Verify that all logging components appropriately encode data to prevent log injection. | **Atende** | Registros em colunas estruturadas (sem injeção de log). |  |
| V16.4.2 | 2 | Verify that logs are protected from unauthorized access and cannot be modified. | **Parcial** | Auditoria administrativa imutável (gatilho); demais tabelas sem trava contra alteração pelo servidor. | A-10 |
| V16.4.3 | 2 | Verify that logs are securely transmitted to a logically separate system for analysis, detection, alerting, and escalation. The aim is to ensure that … | **Não atende** | Logs não vão para um sistema separado (Vercel gratuita guarda por pouco tempo). | A-10 |
| V16.5.1 | 2 | Verify that a generic message is returned to the consumer when an unexpected or security-sensitive error occurs, ensuring no exposure of sensitive int… | **Atende** | Mensagens genéricas (500 "Não foi possível...", TRACE genérico). |  |
| V16.5.2 | 2 | Verify that the application continues to operate securely when external resource access fails, for example, by using patterns such as circuit breakers… | **Atende** | Falha da IA ou do banco: regras locais e bloqueio fechado (testes de fluxo). |  |
| V16.5.3 | 2 | Verify that the application fails gracefully and securely, including when an exception occurs, preventing fail-open conditions such as processing a tr… | **Atende** | Falha fechada no Gateway, no bloqueio e no proxy (modo bloqueado). |  |

## V17 WebRTC (7)

Resumo: Não se aplica 7

| Requisito | Nível | Texto (abreviado) | Situação | Evidência | Achado |
|---|---|---|---|---|---|
| V17.1.1 | 2 | Verify that the Traversal Using Relays around NAT (TURN) service only allows access to IP addresses that are not reserved for special purposes (e.g., … | **Não se aplica** | Sem WebRTC. |  |
| V17.2.1 | 2 | Verify that the key for the Datagram Transport Layer Security (DTLS) certificate is managed and protected based on the documented policy for managemen… | **Não se aplica** | Sem WebRTC. |  |
| V17.2.2 | 2 | Verify that the media server is configured to use and support approved Datagram Transport Layer Security (DTLS) cipher suites and a secure protection … | **Não se aplica** | Sem WebRTC. |  |
| V17.2.3 | 2 | Verify that Secure Real-time Transport Protocol (SRTP) authentication is checked at the media server to prevent Real-time Transport Protocol (RTP) inj… | **Não se aplica** | Sem WebRTC. |  |
| V17.2.4 | 2 | Verify that the media server is able to continue processing incoming media traffic when encountering malformed Secure Real-time Transport Protocol (SR… | **Não se aplica** | Sem WebRTC. |  |
| V17.3.1 | 2 | Verify that the signaling server is able to continue processing legitimate incoming signaling messages during a flood attack. This should be achieved … | **Não se aplica** | Sem WebRTC. |  |
| V17.3.2 | 2 | Verify that the signaling server is able to continue processing legitimate signaling messages when encountering malformed signaling message that could… | **Não se aplica** | Sem WebRTC. |  |
