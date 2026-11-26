# Infraestrutura para modelos de IA locais na SEMA-MT: avaliação preliminar

Status: **estimativas técnicas para orientar cotação e planejamento** (26/11/2026). Nada aqui foi medido em hardware da
SEMA. Nenhuma GPU ou servidor existente foi assumido. O comparativo prático entre modelos está **pendente** até haver
máquina e rede (ver §4).

## 1. Premissas

- Execução com **Ollama** (servidor HTTP local), modelos de pesos abertos **quantizados** (4 bits), uma requisição
  típica do STI Atende:
  - até ~2.000 tokens de entrada (instruções + conhecimento + relato);
  - até ~300 tokens de saída.
- **Ordem de grandeza da memória para o modelo** (estimativa, 4 bits): 3B ≈ 2–3 GB; 7–9B ≈ 5–7 GB; 14B ≈ 9–11 GB;
  32B ≈ 20–22 GB; 70B ≈ 40–45 GB. Some 1–3 GB para o contexto e para atendimentos simultâneos.
- **Velocidade.** Em CPU, a geração é de poucos tokens por segundo: serve para teste funcional, não para atendimento.
  Com GPU, a velocidade fica adequada ao atendimento. Os valores reais dependem do modelo, da GPU e da carga, e serão
  medidos.

## 2. Cenários

| Item | A: Desenvolvimento e homologação | B: Produção inicial (STI Atende) | C: Institucional compartilhada |
|---|---|---|---|
| Objetivo | Testes funcionais e comparativo inicial | Atender o STI Atende com modelo 7–14B | Servir vários sistemas da SEMA, modelos maiores |
| Sistema operacional | Ubuntu Server LTS | Ubuntu Server LTS | Ubuntu Server LTS (cluster: VMs ou Kubernetes) |
| CPU | 8 vCPU | 16 vCPU | 32+ vCPU por nó |
| RAM | 32 GB | 64 GB | 128–256 GB por nó |
| GPU / VRAM | Opcional; sem GPU só modelos 3–8B, lentos | 1 GPU com **24 GB** (classe L4, A10 ou equivalente) | 2+ GPUs com **48–80 GB** (classe L40S, A100, H100 ou equivalente) |
| Armazenamento | 200 GB SSD | 500 GB NVMe | 2 TB NVMe por nó + cópia de segurança |
| Rede | Rede interna | HTTPS interno com proxy reverso; se a Vercel chamar, endereço publicado com TLS, token e lista de IPs | Rede dedicada, balanceador, gateway de IA central |
| Segurança | Acesso restrito à equipe | Token por sistema, sem acesso à internet de saída, registros, atualizações | Autenticação central, cota por sistema, segregação de dados, auditoria |
| Disponibilidade | Sem garantia | 1 nó (+ reserva: atendimento continua sem IA) | 2+ nós, redundância |
| Monitoramento | Registros do Ollama | Métricas de GPU, memória e tempo (ex.: Prometheus/Grafana) | Monitoramento central, alertas, painel de uso por sistema |
| Software de servir | Ollama | Ollama (simples) | vLLM ou similar (mais vazão) + gateway |
| Capacidade estimada | 1 atendimento por vez, respostas em dezenas de segundos (CPU) | Alguns atendimentos simultâneos, respostas em poucos segundos (a medir) | Dezenas de atendimentos simultâneos (a medir) |
| Custo de implantação | Baixo: reaproveitar máquina existente | Dezenas de milhares de reais (servidor ou estação com GPU de 24 GB). **Cotar** | Centenas de milhares de reais. **Cotar** |
| Custo de manutenção | Energia, horas da equipe | Energia (GPU sob carga: centenas de watts), refrigeração, atualização de modelos e drivers, horas da equipe | Equipe dedicada, contratos de suporte, energia e refrigeração do datacenter |

Valores de custo são ordem de grandeza para planejamento, não orçamento. A escolha deve considerar o **custo total de
operação** e a qualidade medida, não apenas o fato de o modelo ser gratuito.

## 3. Modelos a avaliar e licenciamento (a confirmar)

| Modelo | Tamanhos sugeridos | Licença (verificar na avaliação) |
|---|---|---|
| Qwen 2.5 Instruct | 3B (CPU), 7B, 14B | Varia por tamanho: parte Apache 2.0, parte licença própria da Qwen |
| Llama 3.1 / 3.2 Instruct | 3B (CPU), 8B | Llama Community License (condições de uso e de atribuição) |
| Gemma 2 | 9B | Termos de uso da Gemma |
| DeepSeek (versões destiladas) | 7–14B | Verificar licença da versão escolhida |
| Gemini (atual, externo) | `gemini-3.5-flash-lite` | Termos da API do Google (Decisão 4) |

**Embeddings locais** (Sprint 26): modelos multilíngues pequenos servidos pelo próprio Ollama, a avaliar com o
conjunto de referência.

## 4. Comparativo entre modelos: o que já foi medido e o que está pendente

| Critério | Gemini (atual) | Llama | Qwen |
|---|---|---|---|
| Qualidade em português, intenção, informalidade, fundamentação, ausência de conhecimento, alucinação, injeção, permissões | **Pendente**: será medido com o conjunto de referência (Sprint 24) | **Pendente** (precisa de máquina, Sprint 25) | **Pendente** (precisa de máquina, Sprint 25) |
| Tempo de resposta | Medido em produção na Sprint 21: pergunta em linguagem natural ≈ 2,5 s de ponta a ponta | Pendente | Pendente |
| Memória e processamento | Não se aplica (externo) | Estimativa no §1 | Estimativa no §1 |
| Atendimentos simultâneos | Limite do plano (a confirmar, Decisão 4) | Pendente | Pendente |
| Licenciamento | Termos Google (a confirmar) | §3 | §3 |
| Custo | R$ 0 no plano gratuito (a confirmar); limite de uso | Infraestrutura (§2) | Infraestrutura (§2) |

**Ambiente desta sessão de desenvolvimento** (medido em 26/11): 4 vCPU, 15 GB de RAM, sem GPU. Os endereços do
Ollama, do registro de modelos e do Hugging Face não são alcançáveis (rede restrita). O teste prático depende de liberar
a rede ou de usar outra máquina (decisão da responsável).

## 5. Integração com o projeto Jardim Seguro

Sem documentação desse projeto no repositório, a viabilidade não pôde ser avaliada. O AI Gateway proposto expõe uma
interface única (tarefa, instruções, entrada, esquema), o que permite atender outros sistemas no Cenário C. Para avaliar,
é preciso a descrição do Jardim Seguro (finalidade, dados tratados, volume e onde roda).
