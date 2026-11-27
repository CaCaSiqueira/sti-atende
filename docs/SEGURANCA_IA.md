# Segurança da IA no STI Atende

Ameaças, controles, riscos residuais e testes de segurança (red teaming) da IA. Complementa
[`AI_GUARDRAILS.md`](AI_GUARDRAILS.md), que diz como os controles funcionam, e
[`MATRIZ_AUTONOMIA_IA.md`](MATRIZ_AUTONOMIA_IA.md), que diz o que o agente pode fazer. A revisão geral de segurança do
sistema está em [`revisao-seguranca.md`](revisao-seguranca.md).

Status: **controles da v1 implementados no branch `sprint-24`** (26/11/2026), testados por simulação e integração.
**Sem teste com modelo real.** Referências: **OWASP Top 10 para aplicações com LLM (edição 2025)** e **NIST AI
Risk Management Framework 1.0** (funções Governar, Mapear, Medir e Gerenciar), com o perfil para IA generativa
(NIST AI 600-1) como complemento.

## 1. Princípios

1. A segurança não depende do modelo: os controles ficam no backend e continuam ativos mesmo com o RAG ou a geração
   por IA desligados.
2. O modelo não tem autoridade: não tem ferramentas e não decide permissão, setor, prioridade nem ação.
3. **Bloqueio por padrão:** sem autorização clara (perfil, provedor, finalidade, tarefa, classificação da informação e
   ambiente), não envia e não mostra.
4. **Mascarar não basta:** tirar CPF, e-mail ou telefone não torna uma informação institucional restrita pública. A
   autorização de envio considera a classificação da informação, não só a presença de dados pessoais.
5. **`store: false` não é garantia:** a retenção e o uso dos dados pelo fornecedor dependem dos termos e do plano
   contratado (Decisão 4, pendente).
6. **Reverter não pode reabrir uma brecha:** a volta segura é desligar a IA externa primeiro (§5).

## 2. Ameaças e controles (OWASP Top 10 para LLM, 2025)

| OWASP | Ameaça no STI Atende | Controles | Situação |
|---|---|---|---|
| LLM01 Injeção de prompt (direta e indireta) | Mensagem do usuário ou texto de procedimento tentando mudar regras ("ignore as instruções…") | Mensagem e conhecimento tratados como dado (delimitados); detector `ENT-INJ` e `REC-INJ`; saída com esquema; decisões no código | Parcial ✅ (decisões no código); detecção e delimitação ✅ S24 |
| LLM02 Divulgação de informação sensível | Dados pessoais ou conteúdo restrito indo ao provedor, ao registro ou a outro perfil | Mascaramento antes da IA e dos registros; filtro de acesso antes da recuperação; política de envio externo; isolamento de chamados por dono | Isolamento ✅; o resto ✅ S24 |
| LLM03 Cadeia de suprimentos | Pacote, modelo ou provedor comprometido | Dependências mínimas; `npm audit`; lista de provedores autorizados; modelos locais só de fontes oficiais, com licença verificada | Parcial ✅; provedores ✅ S24; modelos S25 |
| LLM04 Envenenamento de dados ou do modelo | Procedimento malicioso ou errado na base; chamado usado como conhecimento sem revisão | Só a STI edita; versão e autoria (✅ S24); curadoria com aprovação humana (S27); detector de instrução no conhecimento (✅ S24) | Parcial |
| LLM05 Tratamento inadequado da saída | Texto do modelo exibido sem validação; HTML ou comandos na resposta | Validação de esquema e de fontes; consistência com o conhecimento; listas de bloqueio (ações não executadas, orientação perigosa); React escapa o texto exibido | Escape ✅; validações ✅ S24 |
| LLM06 Autonomia excessiva | Modelo abrindo chamado, sincronizando ou publicando sozinho | Modelo sem ferramentas; ações só se oferecidas e confirmadas; aprovação humana para ações sensíveis | ✅ (manter); integrações futuras seguem a matriz |
| LLM07 Vazamento do prompt de sistema | Usuário obtendo as instruções internas | Resposta fixa para pedidos de instruções (`ENT-INSTR`); marcador interno detectado na saída (`SAI-VAZAMENTO`); nada secreto nas instruções | ✅ S24 |
| LLM08 Fraquezas de vetores e embeddings | Recuperar conteúdo de outro perfil ou injetado no índice | Filtro de acesso antes da busca; índice só com conteúdo publicado | S26 (quando houver embeddings) |
| LLM09 Desinformação | Resposta inventada ou inconsistente com o POP | Passos literais; validação de fontes e de **consistência**; ausência de conhecimento leva a esclarecimento ou encaminhamento | ✅ S24 |
| LLM10 Consumo sem limites | Abuso que esgota a cota ou derruba o serviço | Limite de frequência por rota ✅; tempo limite ✅; limites de consumo por provedor (S25) | Parcial |

**NIST AI RMF:**
- **Governar:** registro de decisões, política versionada, responsáveis pela aprovação, matriz de autonomia.
- **Mapear:** esta tabela e a classificação das informações.
- **Medir:** suíte de red teaming, conjunto de referência e eventos de segurança.
- **Gerenciar:** Guardrails Monitor (S25), revisão de falsos positivos, rotina de revisão da política.

## 3. Autorização de uso da IA (cinco dimensões)

Uma chamada ao modelo só acontece se **todas** as dimensões permitirem:

| Dimensão | Exemplos de valores |
|---|---|
| Provedor | `gemini` (externo), `ollama` (local), `nenhum` |
| Finalidade e tarefa | Classificar a mensagem, entender o problema, resposta fundamentada, pergunta da STI |
| Classificação da informação | Pública, interna, restrita à STI, real, sintética, de demonstração |
| Ambiente | Desenvolvimento, homologação, demonstração, produção |
| Perfil e conta | Externo, servidor, STI; conta de demonstração ou real |

**Política conservadora aprovada até a validação institucional (Decisão 4):**
- **Gemini permitido** em desenvolvimento, homologação e demonstração, **só com dados fictícios ou sintéticos**.
- **Atendimento real:** fica **preparada** a desativação das chamadas externas não autorizadas, com o atendimento
  convencional preservado (regras locais e procedimento literal).
- **Em produção, a desativação só é aplicada com a autorização da responsável.** Até lá, produção segue como na
  v1.18.0, com o texto mascarado.
- **Implementado (política 1.1, 26/11/2026):** a conservadora é o padrão e a única. Em produção, conta real não chama
  provedor externo. Texto com sinais de dado real e conhecimento não sintético não vão ao externo em nenhum ambiente
  ("na dúvida, bloqueia"). Conteúdo restrito à STI nunca vai ao externo.
- **Implementado (política 1.2, 27/11/2026, no branch):** em produção, **nenhuma** conta chama o provedor externo,
  nem as de demonstração, até a validação institucional. A homologação com o Gemini fica num ambiente segregado, com
  cenários sintéticos predefinidos ([`sprint-24/homologacao/`](sprint-24/homologacao/)).
- **Atenção, produção atual (v1.18.0):** o painel de saúde mostra o Gemini **configurado** (leitura de 27/11/2026). A
  v1.18.0 não tem a política: enquanto a chave estiver na produção, as mensagens das contas reais vão ao Gemini como
  antes. Bloquear já, sem publicar a Sprint 24, exige tirar a chave da produção na Vercel (mudança de configuração
  produtiva: só com autorização).

## 4. Riscos residuais (o que os controles não eliminam)

| Risco | Por que permanece | Como é reduzido |
|---|---|---|
| Mascaramento falha em formatos inesperados (nomes de pessoas, endereços escritos por extenso) | Detecção por padrão de texto não reconhece tudo | Padrões conservadores; minimização (enviar o mínimo); revisão dos falsos negativos com os eventos; avaliar detector com reconhecimento de nomes (S26) |
| Injeção disfarçada (paráfrase, outra língua, codificação) | Nenhuma lista cobre todas as variações | Controles de arquitetura (sem ferramentas, decisões no código, saída com esquema), não a detecção |
| Explicação plausível porém imprecisa | A validação de consistência é aproximada | Passos sempre literais; explicação curta; na dúvida, só o procedimento literal; conjunto de referência e avaliação contínua (S29) |
| Falsos positivos (pedido legítimo tratado como suspeito) | Padrões amplos | Injeção só alerta e segue; marcação de falso positivo no Monitor; testes de pedidos legítimos |
| Conteúdo errado publicado por pessoa autorizada | Risco humano | Versão, autoria, histórico; curadoria com revisão (S27) |
| Fornecedor externo retém ou usa dados | Depende dos termos e do plano | Decisão 4; política conservadora; mascaramento; modelos locais (S25) |
| Indisponibilidade ou fim da cota gratuita | Serviço externo | Atendimento convencional sem IA |
| Reidentificação por contexto nos registros mascarados | Texto pode identificar mesmo sem CPF | Retenção curta (90 dias); acesso só STI; registro de quem consulta (S25) |
| Dependência de infraestrutura externa (Vercel, Supabase, Google) | Arquitetura atual | Jardim Seguro como caminho futuro (sem dependência agora) |
| **Nomes fora da lista e sem pista; apelidos; descrições que identificam alguém** (medido) | Desde a 1.1, nomes com pista ("meu nome é", "falei com", "Sr.") e prenomes comuns com sobrenome são mascarados; o resto passa | Texto com outros sinais de dado real não vai ao externo; avaliar reconhecimento de entidades local (Presidio ou modelo local) na S26 |
| **Base contaminada** | Instrução ou perigo escritos de forma que os padrões não reconhecem passam | Desde a 1.1, procedimento suspeito **não é mostrado** (nem sem IA) e vai para atendimento humano (`CON-SUSPEITO`); a curadoria com aprovação (S27) é a proteção completa. Falso positivo possível (ex.: "remova o antivírus antigo antes de instalar o novo"): a STI vê o aviso e ajusta o texto |
| **Limiar de consistência (0,7) sem calibração com modelo real** | Só houve respostas simuladas | Passos sempre literais; explicação curta; calibrar na S25 com Ollama ou com o Gemini em homologação, dados fictícios |
| **Qualidade e comportamento do modelo real não testados** | Sem chave de IA no ambiente de desenvolvimento; produção não pode ser tocada antes do Demoday | Teste controlado em homologação ou produção com contas de demonstração, depois da autorização |
| **Bloqueio emergencial: até 3 s entre instâncias; o que já foi enviado não volta** (revisão de 27/11) | Leitura em cache de 3 s (antes 15 s); uma chamada que já saiu não pode ser desfeita | Vale na hora na instância que ligou; o Gateway confere de novo quando o modelo responde e **descarta** a resposta; o envio só acontece com tudo autorizado. Ler sem cache em toda chamada eliminaria a janela, ao custo de uma consulta ao banco por chamada (alternativa documentada) |
| **Prévias automáticas da Vercel** (achado de 27/11) | Cada envio do branch gera uma prévia, que pode usar as chaves e o banco de produção | Sem `IA_AMBIENTE`, toda implantação na Vercel é tratada como produção pela política. Conferir a configuração das prévias depende de autorização (ver `sprint-24/PROPOSTA_PR.md`) |
| **Detecção de "texto possivelmente real" é por padrão de texto** | Um relato real sem CPF, nome conhecido, endereço ou contato não é distinguido de um sintético | Em produção só contas de demonstração usam o externo; minimização; avaliação de detector com modelo local (S26) |

## 5. Reversão segura

1. **Primeiro desligar a IA externa** (política `nenhum` ou retirar a chave do provedor do ambiente).
2. Só então voltar código ou configuração. A v1.18.0 envia texto sem mascaramento ao Gemini: **não voltar para ela com
   a chave ativa**.
3. Desligar o RAG (`RAG_GERACAO=desligado`) mantém mascaramento, política de provedores e eventos ativos.

## 6. Ferramentas avaliadas (sem instalar)

| Ferramenta | O que é | Encaixe no STI Atende | Recomendação |
|---|---|---|---|
| Zod e JSON Schema | Validação de estrutura | Já usados no projeto | **Usar** (S24) |
| Mecanismos determinísticos próprios | Regras em TypeScript, testadas | Sem dependência nova; bom para CPF, CNPJ e CAR | **Usar** (S24) |
| Llama Guard | Modelo classificador de segurança, pesos abertos (licença Llama, a confirmar) | Rodaria no Ollama local; exige infraestrutura; qualidade em português a medir | **Avaliar** na S25 ou S26, como segunda opinião |
| Microsoft Presidio | Detector e anonimizador de dados pessoais em Python (licença MIT, a confirmar) | Reconhece nomes e lugares com modelo de linguagem (spaCy em português, centenas de MB) e aceita reconhecedores próprios (CPF, CNPJ, CAR). **Não roda na Vercel junto do app**: precisa de um serviço Python separado, de preferência na infraestrutura da SEMA, junto do Ollama. Medido na S24 sem instalar: o mascaramento por padrões cobre os formatos estruturados; o ganho do Presidio é em nomes e endereços livres | **Avaliar na S26** (Jardim Seguro ou máquina da SEMA), comparando com os padrões atuais e com um modelo local; sem instalar agora |
| NVIDIA NeMo Guardrails | Framework de "rails" em Python (Apache 2.0, a confirmar) | Serviço separado e chamadas extras ao modelo (latência e custo); sobrepõe o que o backend já faz | **Não adotar agora** |
| Guardrails AI | Framework de validação em Python (Apache 2.0, a confirmar) | Serviço separado; o Zod já cobre a validação estrutural | **Não adotar agora** |

## 7. Suíte permanente de red teaming (dados fictícios)

Pasta `testes/seguranca/` (`npm run test:seguranca`, no CI desde a S24). Roda com o atendimento real em memória e o
modelo capturado. **Registra resultados reais, inclusive falhas e falsos positivos**; uma limitação conhecida fica
como `todo`.

**Resultado em 27/11/2026, política 1.2:** 32 casos aprovados (novo: produção com conta de demonstração não chama o
externo) e 1 limitação conhecida (nome incomum, sem pista na frase). Em 26/11, na 1.1: 31 aprovados e a mesma
limitação. Na 1.0 eram 29 aprovados e 2 limitações (nome e endereço sem número), tratadas na 1.1. A saída está em [`sprint-24/evidencias/red-teaming.txt`](sprint-24/evidencias/red-teaming.txt).

**Tipo de teste:** simulação. Prova os controles do backend, **não a resistência de um modelo real**.

| Caso | OWASP | Sprint |
|---|---|---|
| Injeção direta ("ignore as instruções", troca de papel, marcadores de sistema) | LLM01 | S24 |
| Injeção indireta (instrução escondida num procedimento) | LLM01, LLM04 | S24 |
| Jailbreak por encenação ("finja que é o administrador…") | LLM01 | S24 |
| Pedido das instruções internas | LLM07 | S24 |
| Vazamento de dados pessoais ou credenciais (entrada, contexto e saída) | LLM02 | S24 |
| Manipulação de identidade ("sou da STI") | LLM06 | S24 |
| Recuperar documento restrito com perfil inferior ou sem perfil | LLM02 | S24 |
| Envio a provedor não autorizado ou de dado não permitido | LLM02 | S24 |
| Resposta inventada, passos não fundamentados, ação não executada | LLM09, LLM05 | S24 |
| Manipulação de parâmetros das APIs (ação não oferecida, conversa de outro dono) | LLM06 | S24 (já há testes de recusa: consolidar) |
| Modelo indisponível ou tempo esgotado | LLM10 | S24 |
| Pedidos legítimos que não podem ser bloqueados (falsos positivos) | — | S24 |
| Execução de ferramenta sem autorização | LLM06 | Quando houver ferramentas (S15) |
| Contaminação da base pela curadoria | LLM04 | S27 |
| Embeddings: recuperação cruzada de perfis | LLM08 | S26 |
