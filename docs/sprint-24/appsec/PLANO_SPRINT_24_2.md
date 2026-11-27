# Sprint 24.2: tratamento das vulnerabilidades (plano curto)

**Autorização:** "Pode iniciar a Sprint 24.2 com as recomendações" (27/11/2026). Branch `sprint-24`.

**Situação:** concluída em 27/11/2026 no branch. Resultado e critérios de aceite:
[`RELATORIO_SPRINT_24_2.md`](RELATORIO_SPRINT_24_2.md). Diferença em relação a este plano: o máximo da senha ficou em 64
caracteres, e não 128 (limite de 72 bytes do Supabase).

**O que esta autorização não cobre:** mudanças na produção. Ficam para autorização expressa, depois do Demoday:
- contas de demonstração na produção (parte de A-01);
- chave do Gemini na produção (A-23);
- configurações do Supabase e da Vercel de produção.

## 1. Decisões (vindas das recomendações do relatório da 24.1)

| Achado | Decisão |
|---|---|
| A-01 | Tirar o acesso rápido e a senha das contas de demonstração do código do navegador. O script das contas passa a exigir uma senha informada na hora (`SENHA_DEMO`), sem senha fixa no repositório |
| A-02 | Retorno depois do login só para a mesma origem |
| A-03 | **MFA (aplicativo autenticador, TOTP) obrigatório para o perfil STI.** Para externo e servidor fica para decisão futura |
| A-04 | **Sessão: duração máxima de 8 horas desde o login e saída depois de 1 hora sem uso** (configuráveis no servidor) e opção "Sair de todos os aparelhos" |
| A-05 | **Troca de senha para todos os perfis**, pedindo a senha atual. A recuperação de senha esquecida é feita pela STI, por um processo documentado; a recuperação automática por e-mail fica para depois |
| A-06 | Nova senha: mínimo de 8 caracteres (recomendado 15), máximo de 128, fora da lista das senhas mais comuns e sem palavras do contexto. A checagem de senhas vazadas do Supabase é de plano pago e fica como exceção |
| A-07 | Política de scripts global e completa (sem nonce, porque o nonce é incompatível com o pré-carregamento parcial do app, segundo o guia do Next.js) |
| A-10 | Registro de login (sucesso e falha), MFA, troca de senha e acesso negado numa tabela nova, sem dado pessoal, mais o inventário dos registros. Envio a sistema separado fica para a S25 |
| A-08, A-09, A-11, A-12, A-13 (onde couber), A-14, A-19, A-21, A-22, A-25 | Corrigir |
| A-17, A-24 | Exceção formal na 24.5 |
| A-18 | S25 |
| A-20 | Teste no HML (24.4) |

## 2. Análise de ameaças desta sprint (DevSecOps)

As mudanças tocam a autenticação, a sessão e os cabeçalhos: a parte mais sensível do sistema. Riscos novos e como
são tratados:
- **Ninguém da STI conseguir entrar** (MFA ou sessão errados):
  - testes de fluxo e teste com o login real num Supabase local;
  - o bloqueio só vale para a STI;
  - o modo de demonstração continua sem login.
- **Política de scripts quebrar telas:** conferência de todas as telas no navegador, sem erro de política no console.
- **A troca de senha virar porta de ataque:**
  - exige a senha atual;
  - tem limite por IP;
  - encerra as outras sessões;
  - fica registrada sem a senha.
- **Registro com dado pessoal:**
  - só o id da conta e o perfil;
  - o IP vai cifrado de forma irreversível (HMAC);
  - nunca o e-mail, a senha ou o texto.

**Capítulos do ASVS tocados:**
- V3 (cabeçalhos, cookies, redirecionamento);
- V6 (autenticação);
- V7 (sessão);
- V13 (configuração);
- V14 (dados no cliente e na URL);
- V16 (registros).

## 3. Critérios de aceite

1. A-01 e todas as médias decididas acima corrigidas, cada uma com teste automatizado que prova a correção.
2. Testes de unidade, fluxo, red teaming, banco, tipos, lint e build verdes, no ambiente de trabalho e no GitHub.
3. Reteste com as mesmas ferramentas da 24.1 (ZAP, Wapiti, testes manuais), sem novo achado alto ou crítico.
4. Verificações de segurança no GitHub: segredos (Gitleaks), bibliotecas de produção (npm audit), código (Semgrep) e
   SBOM.
5. Migração nova apresentada, testada no banco local e **não aplicada** em HML nem em produção sem o seu ok.
6. Registro de achados e checklist do ASVS atualizados, sem apagar nada.
