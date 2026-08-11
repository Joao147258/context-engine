# Context Engine

Sistema de ingestão e contextualização de documentos para agentes de IA. Quebra
arquivos em **chunks com significado** (unidades com autonomia semântica),
persiste em banco, e expõe via API rotas de contexto navegáveis — permitindo que
um agente de IA consulte apenas os pedaços relevantes de um documento, em vez de
precisar processar o arquivo inteiro.

> **Escopo do Milestone 1**: documentação do NestJS cruzada com Design Patterns
> (GoF) e princípios de Clean Code (Robert C. Martin). O objetivo é indexar
> esses documentos, quebrá-los em seções navegáveis, e permitir consultas como
> "como funciona Guard no NestJS?" que retornam o chunk relevante da doc +
> chunks vizinhos + chunk explicando o pattern correspondente (Chain of
> Responsibility).

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| **Backend** | NestJS 11 |
| **ORM** | Prisma v7 |
| **Banco (dev)** | SQLite via `@prisma/adapter-better-sqlite3` |
| **Banco (futuro)** | MySQL / PostgreSQL |
| **Worker pesado (futuro)** | Java + Tree-sitter (chunking inteligente via AST) |
| **Linguagem** | TypeScript |

> O Java só entra no Milestone 5, quando o chunker manual for substituído por
> um chunker inteligente baseado em AST (Abstract Syntax Tree — análise
> estrutural do código). Até lá, tudo é TypeScript puro.

---

## Por que este projeto existe

LLMs têm três limitações que este sistema resolve:

1. **Janela de contexto finita**: modelos têm limite de tokens (~150 páginas).
   Enviar um documento de 50 páginas quando o agente só precisa de 3 parágrafos
   é desperdício.

2. **Custo proporcional ao contexto**: cada token enviado ao modelo custa
   dinheiro. Contextos enxutos = menor custo.

3. **Falta de estrutura**: um arquivo não é só texto — tem headings, blocos de
   código, relações de dependência. Quebrar por tamanho fixo (500 caracteres)
   destrói o significado. A quebra precisa respeitar a **estrutura semântica**
   do documento.

**Analogia**: uma biblioteca jurídica com 10 mil páginas. Um advogado (o agente)
não consegue ler tudo. O Context Engine é o **bibliotecário** — recebe a
pergunta, vai até as estantes, puxa exatamente os volumes relevantes, e entrega
na mesa.

---

## Arquitetura

```
┌─────────────────────────────────────────────────────────┐
│                   PIPELINE DE INGESTÃO                    │
│                                                          │
│  [Arquivo .md]  →  [Chunker Manual]  →  [Banco SQLite]  │
│                      (função pura)      Arquivo + Chunks │
└──────────────────────┬──────────────────────────────────┘
                       │
┌──────────────────────┴──────────────────────────────────┐
│                    API DE CONSULTA                        │
│                                                          │
│  [Cliente]  →  NestJS  →  [Busca lexical/semântica]     │
│                            →  [Montagem de contexto]     │
│                            →  [Resposta com chunks]      │
└──────────────────────────────────────────────────────────┘
```

O chunker é uma **função pura** (TypeScript, sem dependências de NestJS, Prisma
ou banco). Isso permite:
- Testar isoladamente com fixtures de markdown
- Trocar a estratégia de chunking sem mexer no resto do sistema
- Usar o mesmo contrato depois com o worker Java

---

## Modelos de dados

### Arquivo

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | UUID | Identificador único |
| `nome` | String | Nome original (ex: `nestjs-guards.md`) |
| `caminho` | String | Caminho virtual (ex: `/docs/nestjs/guards.md`) |
| `hash` | String (SHA256, unique) | Hash do conteúdo → idempotência na reingestão |
| `tipo` | String | `"markdown"`, `"typescript"`, `"java"` |
| `criadoEm` | DateTime | Data de ingestão |

### Chunk

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | UUID | Identificador único |
| `arquivoId` | FK → Arquivo | Arquivo de origem |
| `indice` | Int | Posição sequencial (0, 1, 2...) |
| `conteudo` | String | Texto do pedaço |
| `hashConteudo` | String (SHA256, unique) | Hash → idempotência do chunk |
| `linhaInicio` | Int | Linha onde começa no original |
| `linhaFim` | Int | Linha onde termina |
| `tipo` | String | `"texto"`, `"codigo"`, `"tabela"`, `"cabecalho"` |
| `linguagem` | String? | Se tipo=codigo: `"typescript"`, `"java"` |
| `secaoPai` | String? | Heading markdown: `"## Guards"` |
| `tags` | String? | Padrões detectados: `"Guard,Chain of Responsibility"` |
| `chunkAnteriorId` | FK auto-ref? | Chunk anterior (navegação) |
| `chunkProximoId` | FK auto-ref? | Próximo chunk (navegação) |

**Relação de vizinhança**: `chunkAnteriorId` e `chunkProximoId` são a base do
**context routing**. Quando o agente encontra um chunk relevante, ele pode
"andar" para os vizinhos sem fazer nova busca — como as setas "próximo capítulo"
e "capítulo anterior" em cada página.

**Hash como idempotência**: reprocessar o mesmo arquivo gera o mesmo hash → o
sistema detecta e pula, evitando duplicação. Cada chunk também tem seu próprio
hash — se o chunker for ajustado e um chunk específico não mudar, ele não é
recriado.

---

## Módulos (planejados)

### 1. Chunker Manual (`src/chunker/chunker-manual.ts`)

**Tipo**: Função pura TypeScript — não é um módulo NestJS, não depende de nada.

**Responsabilidade**: receber o conteúdo bruto de um arquivo e devolver um array
de chunks estruturados.

```
entrada: (linhas: string[], metadados: DadosArquivo) → ChunkInput[]
```

**Estratégia de chunking para markdown**:

1. **Divisão por headings** (`##`, `###`, `####`) — cada heading é uma
   fronteira natural de seção. O texto entre dois headings forma uma seção.

2. **Blocos de código** (`` ``` ````) — detectados por regex, tratados como
   chunks do tipo `"codigo"`, com `linguagem` extraída da fence
   (`` ```typescript `` → `"typescript"`).

3. **Texto corrido** — dividido em parágrafos (quebra dupla de linha). Cada
   parágrafo vira um chunk do tipo `"texto"`.

4. **Hierarquia preservada**: cada chunk carrega o `secaoPai` (heading mais
   próximo acima). Ex: um chunk de código dentro de `## Guards` terá
   `secaoPai: "## Guards"`.

5. **Overlap semântico**: cada chunk inclui o heading pai como prefixo no
   conteúdo, para que o embedding ou a busca lexical não percam o contexto.
   Ex: `"## Guards > O que são Guards?\n\nUm guard é uma classe..."`.

6. **Detecção de tags**: varredura por termos conhecidos do ecossistema
   NestJS/GoF. Se o texto contém "Guard", "Chain of Responsibility",
   "Interceptor", etc., adiciona como `tags` para facilitar busca futura.

### 2. ArquivosModule (`src/modules/arquivos/`)

**Tipo**: Módulo NestJS com controller + service + DTO.

**Responsabilidade**: orquestrar o pipeline de ingestão — receber o arquivo,
chamar o chunker, persistir no banco.

**Controller**:
| Endpoint | Método | Descrição |
|----------|--------|-----------|
| `/arquivos/processar` | POST | Recebe JSON com nome, caminho, tipo, conteúdo. Chama chunker, salva no banco. |

**Service**:
- `processar(dto)`: valida hash (idempotência), chama `criarChunks()`, salva em
  transação atômica (arquivo + chunks).
- Se o hash já existe → retorna `{ acao: "pulado" }` sem reprocessar.

**DTO**: `ProcessarArquivoDto`
- `nome: string` — nome do arquivo
- `caminho: string` — caminho virtual
- `tipo: string` — `"markdown" | "typescript" | "java"`
- `conteudo: string` — conteúdo bruto

### 3. ContextoModule (`src/modules/contexto/`)

**Tipo**: Módulo NestJS (futuro — Milestone 4).

**Responsabilidade**: buscar chunks relevantes e montar rotas de contexto.

**Fluxo**:
1. Recebe uma pergunta do agente (ex: "como funciona Guard no NestJS?")
2. **Busca lexical** (v1): quebra a pergunta em palavras-chave e busca chunks
   com `WHERE conteudo LIKE '%guard%'`
3. **Busca semântica** (v2): transforma a pergunta em embedding e compara com
   embeddings dos chunks (similaridade de cosseno)
4. Para cada chunk encontrado, puxa vizinhos (anterior + próximo = contexto)
5. Monta uma **rota linear**: sequência ordenada de chunks que o agente pode ler
   como se lesse um texto contínuo

**Endpoints planejados**:
| Endpoint | Descrição |
|----------|-----------|
| `GET /contexto/buscar?q=...` | Busca chunks por palavra-chave |
| `GET /contexto/chunks/:id` | Retorna chunk específico |
| `GET /contexto/chunks/:id/vizinhos` | Chunk + anterior + próximo |
| `GET /contexto/arquivos/:id/chunks` | Todos os chunks de um arquivo |

---

## Fluxo de dados completo (Milestone 1)

```
1. CLIENTE envia POST /arquivos/processar
   Body: { nome: "nestjs-guards.md", caminho: "/docs/guards.md",
           tipo: "markdown", conteudo: "# Guards\n\nUm guard é..." }

2. CONTROLLER valida o body contra ProcessarArquivoDto (ValidationPipe)
   → Se inválido, retorna 400

3. SERVICE calcula SHA256 do conteúdo
   → Se hash já existe no banco, retorna { acao: "pulado" }
   → Se não, continua

4. SERVICE chama criarChunks(linhas, metadados)
   → Chunker manual quebra o markdown em chunks estruturados

5. SERVICE salva em transação atômica:
   → INSERT INTO Arquivo (nome, caminho, hash, tipo)
   → INSERT INTO Chunk (N registros, cada um com indice, conteudo,
     hashConteudo, linhaInicio, linhaFim, tipo, secaoPai, tags)

6. SERVICE retorna { arquivoId, hash, chunksGerados, acao: "processado" }

7. CLIENTE recebe a confirmação
```

---

## Milestones

| # | Nome | O que entrega | Stack |
|---|------|--------------|-------|
| 1 | **Chunker manual** | Função pura que quebra markdown em chunks. Sem NestJS, sem banco. | TypeScript |
| 2 | **Banco + API** | Persistência dos chunks + endpoint de ingestão. | NestJS + Prisma + SQLite |
| 3 | **Busca lexical** | Busca por palavra-chave com vizinhança de contexto. | NestJS + Prisma |
| 4 | **Context Routing** | Busca semântica (embeddings) + montagem de rotas lineares. | NestJS + Ollama/OpenAI |
| 5 | **Chunker inteligente** | Worker Java com Tree-sitter para chunking por AST. | Java + fila Redis/RabbitMQ |
| 6 | **Interface MCP** | Expor o sistema como ferramentas MCP para IDEs. | MCP SDK + NestJS |

---

## Ambiente de desenvolvimento

```bash
# Subir a API
cd api
npm run start:dev        # NestJS com hot reload

# Banco de dados
npx prisma studio        # Painel visual (localhost:5555)
npx prisma db push       # Sincronizar schema → SQLite

# Testes
npm test                 # Unitários (chunker, services)
```

---

## Convenções

- **Commits**: conventional commits em português (`feat:`, `fix:`, `docs:`)
- **Código**: comentários explicando o que faz (runtime), por que está ali
  (design), como se conecta (arquitetura)
- **Chunker**: função pura, zero dependências externas, testável com Jest
- **Serviços**: injeção de dependência via constructor (DIP), uma
  responsabilidade por classe (SRP)
