# Ollama: requisitos e instalação para os testes com modelos locais (Sprint 25)

Roteiro simples para preparar uma máquina, de preferência **da SEMA** ou, como alternativa, o computador da
responsável, para testes **funcionais** com modelos menores. Status: orientação (26/11/2026); nada foi instalado.

> **Segurança:**
> - o Ollama fica **só na própria máquina** (`127.0.0.1:11434`, padrão dele);
> - **não abra a porta para a internet** e não configure `OLLAMA_HOST=0.0.0.0` numa rede pública;
> - os testes usam apenas **dados fictícios**.

## 1. Requisitos

| Item | Mínimo para teste funcional | Recomendado |
|---|---|---|
| Sistema | Windows 10/11, macOS 12+ ou Linux (Ubuntu 22.04+) | Linux (servidor da SEMA) |
| Memória (RAM) | 8 GB para modelos de 3B | 16 a 32 GB para modelos de 7 a 9B |
| Placa de vídeo | Não obrigatória (fica lento) | GPU NVIDIA com 8 GB ou mais (ou Mac com chip Apple) |
| Disco livre | 10 GB | 30 GB (vários modelos) |
| Internet | Para baixar o Ollama e os modelos (uma vez) | — |
| Permissão | Instalar programas na máquina (autorização da TI da SEMA, se for máquina institucional) | — |

## 2. Instalação

- **Windows ou macOS:** baixe o instalador no site oficial (`ollama.com/download`) e instale como um programa comum.
- **Linux:** no terminal, use o script oficial publicado em `ollama.com/download/linux`. Confira a página antes de
  executar.

Teste se ficou instalado:

```bash
ollama --version
```

## 3. Baixar os modelos do comparativo (começar pelos menores)

```bash
ollama pull qwen2.5:3b
```

```bash
ollama pull llama3.2:3b
```

Se a máquina tiver 16 GB ou mais de memória, ou uma GPU, inclua os de 7 a 9B:

```bash
ollama pull qwen2.5:7b
```

```bash
ollama pull llama3.1:8b
```

## 4. Teste rápido

```bash
ollama run qwen2.5:3b "Responda em português: o que é um chamado de suporte?"
```

Teste da API local, no formato que o STI Atende vai usar:

```bash
curl -s http://127.0.0.1:11434/api/chat -d '{"model":"qwen2.5:3b","stream":false,"messages":[{"role":"user","content":"Diga apenas: ok"}]}'
```

## 5. Como o teste com o STI Atende vai funcionar

O comparativo **não** conecta o sistema em produção ao Ollama. Ele roda o conjunto de perguntas de referência
(fictício) **na mesma máquina do Ollama**, chamando o endereço local. Isso pode ser feito de dois jeitos:
- a responsável roda um comando que será fornecido na Sprint 25;
- a sessão de desenvolvimento se conecta ao computador dela pelo Remote Control, com autorização no aplicativo.

O resultado medido (qualidade, tempo, memória) vai para a matriz comparativa. Nenhum número é estimado como se fosse
medido.

## 6. Ligação futura com o STI Atende em produção

Hoje o sistema roda fora da SEMA (Vercel). Para usar um modelo local em produção, a conexão tem de ser **privada e
autenticada**, nunca o Ollama aberto na internet. Exemplos a avaliar com a infraestrutura da SEMA:
- túnel de saída com autenticação de serviço;
- gateway interno com certificado mútuo (mTLS) e lista de origens;
- hospedar o backend do STI Atende dentro da SEMA, no futuro ambiente do Jardim Seguro.
