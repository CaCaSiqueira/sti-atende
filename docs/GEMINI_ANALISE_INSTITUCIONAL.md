# Gemini: informações para a análise institucional (Decisão 4)

Lista do que a instituição precisa confirmar antes de autorizar o uso do Gemini com dados reais. Status: **validação
pendente**. Meta mantida: **R$ 0** em APIs externas; nenhum faturamento será habilitado sem autorização.

Legenda: **Conhecido** (verificado no código ou em produção) · **A confirmar** (depende da conta Google da
instituição ou dos termos vigentes).

| Item | Situação | O que se sabe / onde confirmar |
|---|---|---|
| Modelo | Conhecido | `gemini-3.5-flash-lite` (Saúde do Sistema em produção; variável `GEMINI_MODEL`) |
| Modalidade da API | Conhecido | API Gemini para desenvolvedores (`generativelanguage.googleapis.com`, Interactions API), autenticada por **chave de API** (não é Vertex AI) |
| Onde a chave fica | Conhecido | Só no servidor (variável `GEMINI_API_KEY` na Vercel); nunca no navegador |
| Projeto Google Cloud vinculado | A confirmar | No Google AI Studio, na chave usada: o projeto a que ela pertence |
| Faturamento ativo ou plano gratuito | A confirmar | No Google AI Studio ou no Google Cloud Console (faturamento do projeto) |
| Termos de tratamento de dados | A confirmar | Termos adicionais da API Gemini e termos do Google Cloud (versão vigente na data da análise) |
| Política de retenção | A confirmar | Nos termos e na documentação de privacidade da API, para o plano em uso. O parâmetro `store: false` que o sistema envia **não é garantia suficiente** |
| Uso para treinamento ou melhoria de produtos | A confirmar | Nos termos: costuma ser diferente entre o uso gratuito e o pago; confirmar para o plano em uso |
| Revisão humana do conteúdo pelo fornecedor | A confirmar | Nos termos do plano em uso |
| Limites de consumo | A confirmar | Painel de limites do AI Studio para o projeto (chamadas por minuto e por dia) |
| Custos | A confirmar | Tabela de preços vigente do modelo; hoje a meta é R$ 0 |
| Responsabilidades contratuais | A confirmar | Quem é o controlador e quem é o operador (LGPD); existência de termo de tratamento de dados |
| Local de processamento e transferência internacional | A confirmar | Termos e documentação (LGPD, transferência internacional) |
| Classificações de dados permitidas | A definir pela instituição | Proposta: só públicas, sintéticas e de demonstração até a validação (ver `SEGURANCA_IA.md` §3) |

## O que o sistema envia hoje (v1.18.0)

- **Classificação da mensagem:** texto do usuário + catálogo de serviços (sem nomes nem identificadores da conta).
- **"Entendi assim":** sistema, relato, complementos e mensagem de erro.
- **Perguntas da STI:** texto da pergunta e as listas permitidas (sistemas, categorias, analistas).
- **Problema:** nenhum dos três é mascarado hoje. A Sprint 24 passa todos pelo AI Gateway, com mascaramento antes do
  envio, e prepara a desativação para atendimentos reais (aplicada em produção só com autorização).
