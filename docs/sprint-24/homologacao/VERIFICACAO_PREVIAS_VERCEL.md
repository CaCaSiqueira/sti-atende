# Conferência das prévias da Vercel (só leitura)

**Data:** 27/11/2026 · **Autorização:** "conferência somente de leitura das configurações das prévias da Vercel" (item 2
da homologação final). **Nada foi alterado** na Vercel, no Supabase nem na produção.

## 1. O que foi feito e como

| Verificação | Como | Resultado |
|---|---|---|
| Existem prévias do branch `sprint-24`? | Status dos commits no GitHub (`gh api`, só leitura) | Sim: a Vercel publica uma prévia a cada envio (status "Vercel: success" nos commits `2a0e8b1` e `54d6d48`) |
| A prévia é pública? | Pedidos GET, sem login, ao endereço do branch (`/`, `/login`, `/api/health`, `/api/ia/seguranca`) | **Não.** Todos responderam `302` para `vercel.com/sso-api`, o login da Vercel (**Vercel Authentication**). Sem login na Vercel, nada do app é servido, nem a página de saúde |
| A prévia usa o banco ou as chaves de produção? | Não dá para saber de fora: a prévia está protegida e as variáveis só aparecem no painel da Vercel | **Não verificado** (depende do painel; ver §3) |
| Tarefas agendadas (cron) | `vercel.json` do repositório: um cron diário em `/api/health` | Pela documentação da Vercel, o cron só roda na implantação de **produção**, não nas prévias. **A conferir no painel** (aba Cron Jobs): não consegui ler a documentação daqui, porque o site da Vercel fica fora da rede liberada deste ambiente |
| A prévia escreve em algum banco? | Leitura do código do branch | Só se alguém **entrar** (login da Vercel e depois login do app) e usar. Ver os riscos no §2 |
| A prévia segue a política conservadora? | Código (`ambienteIa`) e testes | **Sim.** Na Vercel, sem `IA_AMBIENTE`, toda implantação conta como produção. Na política 1.2, produção não chama o Gemini para nenhuma conta |
| Produção atual | `GET https://sti-atende.vercel.app/api/health` (público, só leitura) | v1.18.0 no ar; "Assistente IA (Gemini) **Configurado**". Ver o §4 |

Endereço da prévia do branch: `sti-atende-git-sprint-24-<conta>.vercel.app`. O nome completo fica fora deste
documento porque leva o identificador da conta.

## 2. Riscos encontrados

| # | Risco | Probabilidade | Impacto | Situação |
|---|---|---|---|---|
| P1 | As variáveis do ambiente "Preview" serem as **mesmas da produção** (chave secreta do Supabase e chave do Gemini) | Média: por padrão, a Vercel aplica a variável aos três ambientes quando a pessoa marca todos | Alto: alguém com acesso à Vercel que entrar na prévia lê e grava no **banco de produção** com o código da Sprint 24, que espera a migração ainda não aplicada | **A conferir no painel** |
| P2 | Código novo contra banco antigo (se P1 ocorrer) | Depende de P1 | Médio: telas da STI podem falhar (colunas novas como `contexto_dados`), e a auditoria `chamada_ia` é recusada pelo banco. **O bloqueio emergencial falha fechado**: sem o parâmetro novo no banco, a IA fica desligada | Mitigado em parte |
| P3 | Acesso à prévia por quem não deveria | Baixa: exige login na Vercel, como membro da conta ou equipe | Médio | **Controlado** (Vercel Authentication ativo, conferido) |
| P4 | Link de compartilhamento ou chave de "Protection Bypass" criados no painel | Baixa | Médio: quem tiver o link entra sem login da Vercel | **A conferir no painel** |
| P5 | Contas de demonstração com senha pública (está no repositório) | Alta, se a prévia usar o banco de produção | Médio: em produção, a conta "sti@example.com" vê os chamados (hoje fictícios e de teste) | Pré-existente; no HML, usar senha própria (`SENHA_DEMO`) |
| P6 | Cron rodando também na prévia (limpeza da IA e consulta ao banco) | Baixa (pela documentação, não roda) | Baixo | **A conferir no painel** |

## 3. Checklist para você conferir no painel da Vercel (só olhar, nada a mudar agora)

Projeto `sti-atende` → **Settings**:

1. **Environment Variables:** para cada variável (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
   `GEMINI_API_KEY`, `IA_*`), veja em quais ambientes ela vale (Production, Preview, Development).
   - **Esperado (seguro):** as chaves da produção marcadas **só** em Production.
   - **Se estiverem também em Preview:** é o risco P1. Proposta no §4.
2. **Deployment Protection:** confirme "Vercel Authentication" **ligado** (Standard Protection). Veja se há
   **Shareable Links** ou **Protection Bypass for Automation** ativos (P4).
3. **Cron Jobs:** confirme que o cron `/api/health` aparece só para Production (P6).
4. **Members:** confira quem tem acesso à conta ou à equipe na Vercel (essas pessoas conseguem abrir as prévias).

Me diga o que encontrou: ajusto a proposta e registro no relatório.

## 4. Propostas de correção (cada uma depende da sua autorização)

| Proposta | O que muda | Custo | Recomendação |
|---|---|---|---|
| C1. Chaves de produção só em "Production" | Tirar `SUPABASE_*` e `GEMINI_API_KEY` de produção do escopo "Preview". As prévias ficam sem banco: aparecem como "bloqueado", o comportamento seguro que já existe | Zero | **Sim**, se P1 se confirmar |
| C2. Ambiente HML na prévia do branch | Variáveis de "Preview" **restritas ao branch `sprint-24`**, com o banco e a chave **de homologação** e `IA_AMBIENTE=homologacao`. Detalhes em [`AMBIENTE_HML.md`](AMBIENTE_HML.md) | Zero (camadas gratuitas) | **Sim**, para a homologação |
| C3. Manter Vercel Authentication e não criar links de acesso sem login | Nada (já está assim) | Zero | Manter |
| C4. Tirar a chave do Gemini da **produção atual** (v1.18.0) | Hoje a produção está com o Gemini configurado, e a v1.18.0 não tem a política nova: as mensagens das contas reais vão ao Gemini como antes. Sem a chave, o chat segue pelas regras locais | Zero | **Recomendado** para cumprir "manter o Gemini bloqueado em produção". Fazer **depois do Demoday**, se você autorizar. É mudança de configuração produtiva |

## 5. O que não foi possível conferir daqui

- As variáveis, os links de compartilhamento, o cron e os membros (exigem o painel da Vercel).
- A documentação da Vercel (o site está fora da rede liberada; não ampliei a rede para isso).
- O conteúdo da prévia: está protegida, e eu não tenho login na Vercel nem devo tentar contornar.
