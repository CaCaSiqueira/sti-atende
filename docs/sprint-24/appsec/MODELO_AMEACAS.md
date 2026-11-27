# Modelo de ameaças (STRIDE, versão enxuta)

**Sprint 24.1, 27/11/2026.** Base para a auditoria e para as próximas sprints (análise curta por sprint, conforme
[`../../DEVSECOPS.md`](../../DEVSECOPS.md)).

## Fluxo de dados

```
 Navegador (externo, servidor, STI)
     │  HTTPS, cookie de sessão httpOnly + SameSite=Lax
     ▼
 Vercel ── proxy.ts (login, rotas da STI, modo bloqueado)
     │
     ├── Rotas de API (zod, perfil/dono, limite por IP) ─────────────┐
     │        │                                                     │
     │        ├── AI Gateway (política 1.2, bloqueio, mascaramento,  │
     │        │      validação da saída) ──► Gemini (externo)        │
     │        │                              [produção: bloqueado]   │
     │        │                          └─► Ollama (S25, rede SEMA) │
     │        ▼                                                     │
     │   Supabase Auth (getUser a cada requisição)                  │
     ▼                                                              ▼
 Supabase Postgres (RLS sem políticas; só a chave secreta) + Storage (bucket privado "prints")
```

**Fronteiras de confiança:**
1. navegador → Vercel;
2. Vercel → Supabase;
3. Vercel → provedor de IA externo;
4. painéis da Vercel e do Supabase (quem tem conta lá).

## Ameaças, controles e achados

| STRIDE | Ameaça | Onde | Controles existentes | Achado / lacuna |
|---|---|---|---|---|
| **S**: falsificação | Entrar com conta de outra pessoa | Login | Supabase Auth, limite 10/min por IP, mensagem genérica | **A-01** (contas de demonstração públicas), **A-03** (sem MFA), A-06, A-20 |
| S | Alegar outro perfil no texto do chat | Chat | Perfil só do `app_metadata`; `ENT-IDENT`/`ENT-PRIV` registrados | — |
| S | Phishing pelo retorno depois do login | `/login?voltar=` | Filtro de `//` | **A-02** |
| **T**: adulteração | Mudar chamado alheio, campos não permitidos | APIs de chamados | Dono/STI, zod descarta extras (testes) | — |
| T | Enviar arquivo malicioso | Prints | Bytes, tamanho, bucket privado, `nosniff` | A-08, A-17 |
| T | Envenenar a base de conhecimento | Base (STI) | Só STI; `CON-SUSPEITO`; versões; nada se exclui | Ligado a A-01 (qualquer um como STI hoje) |
| T | Requisição forjada (CSRF) | Rotas que alteram dados | `SameSite=Lax`, JSON | A-19 |
| **R**: repúdio | Negar uma ação feita | Chat, chamados, administração da IA | Auditoria sem o texto; histórico do chamado; auditoria imutável dos parâmetros da IA | **A-10** (login e acesso negado não registrados) |
| **I**: vazamento de informação | Ver chamados de outro usuário | Lista, chamado, prints | `podeVer`, 404 (testes) | — |
| I | Dado pessoal ao provedor externo | AI Gateway | Política 1.2 (produção bloqueada), mascaramento, falha fechada | **A-23** (produção atual v1.18.0) |
| I | Detalhes técnicos em público | `/api/health`, erros | Erros genéricos | A-11 |
| I | Dados na URL e nos logs | Busca | — | A-25 |
| I | Sessão roubada que dura muito | Cookie | `httpOnly`, `Secure`, `SameSite` | **A-04**, A-09, A-12 |
| I | XSS rouba dados da tela | Telas | React escapa; sem `innerHTML` | **A-07** (CSP incompleta) |
| **D**: negação de serviço | Excesso de pedidos, custo de IA | APIs, Gemini | Limites por IP no banco, tempo limite de 8 s, tamanho de entrada | A-20 (IP forjado?) |
| D | Regex lenta (ReDoS) | Regras com texto | Escape da entrada; regex com constantes | — |
| **E**: elevação de privilégio | Usar função da STI sem ser STI | APIs da STI | Proxy + rota (testes 403) | **A-01** (a conta STI de demonstração é pública), A-13 |
| E | IA executar ação | Chat | O modelo não tem ferramentas; o código decide; ações só se oferecidas | — |
| E | Mudar a política da IA | Configurações | Só STI, com motivo e auditoria | Ligado a A-01 |

**Ameaças fora do código** (gestão):
- contas com acesso aos painéis da Vercel, do Supabase e do GitHub (MFA nessas contas é recomendado);
- chaves nas variáveis da Vercel;
- termos do Gemini (R17).
