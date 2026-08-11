# Context Engine

Sistema de ingestão e contextualização de documentos para agentes de IA.

Quebra arquivos (markdown, código, PDFs) em **chunks semânticos**, persiste em
banco, e expõe via API **rotas de contexto navegáveis** — permitindo que um
agente de IA consulte apenas os pedaços relevantes de um documento, em vez de
processar o arquivo inteiro.

> **Foco do MVP**: documentação do NestJS + Design Patterns (GoF) + Clean Code.

## Stack

- **Backend**: NestJS 11 + TypeScript
- **ORM**: Prisma v7
- **Banco (dev)**: SQLite
- **Worker (futuro)**: Java + Tree-sitter para chunking inteligente via AST

## Estrutura

```
context-engine/
├── api/                    ← NestJS
│   ├── src/
│   │   ├── Dominio/        ← TypeScript puro (funções, tipos, contratos)
│   │   ├── prisma/         ← PrismaService + PrismaModule (@Global)
│   │   ├── modules/        ← feature modules (Arquivos, Contexto)
│   │   └── generated/      ← Prisma client (gitignored)
│   └── prisma/
│       └── schema.prisma   ← modelos Arquivo + Chunk
├── doc/                    ← documentação do projeto
│   ├── README.md           ← visão geral
│   └── Tecnica/            ← guias técnicos (Swagger, Domínio)
└── README.md               ← este arquivo
```

## Quick Start

```bash
cd api
npm install
npx prisma db push
npm run start:dev
```

Swagger UI em `http://localhost:3000/api`.

## Conceitos

### Chunk

Unidade mínima de contexto. Um arquivo é quebrado em chunks que preservam
autonomia semântica — cada chunk contém uma ideia completa (um parágrafo, um
bloco de código, uma seção).

### Context Routing

O sistema não apenas busca chunks relevantes, mas monta uma **rota linear**: o
chunk mais relevante + seus vizinhos (anterior e próximo). O agente recebe uma
sequência coerente, não pedaços soltos.

### Domínio puro

A lógica de chunking (`src/Dominio/`) é TypeScript puro — zero dependências de
NestJS, Prisma ou banco. Funções puras, testáveis isoladamente, substituíveis
sem afetar o resto do sistema.

## Milestones

| # | Nome | Stack |
|---|------|-------|
| 1 | Chunker manual | TypeScript |
| 2 | Banco + API | NestJS + Prisma + SQLite |
| 3 | Busca lexical | NestJS + Prisma |
| 4 | Context Routing (semântico) | NestJS + Ollama/OpenAI |
| 5 | Chunker inteligente (AST) | Java + Tree-sitter |
| 6 | Interface MCP | MCP SDK + NestJS |

## Documentação

- [Visão geral do projeto](doc/README.md)
- [Guia de Swagger/OpenAPI](doc/Tecnica/swagger.md)
- [Guia da camada de Domínio](doc/Tecnica/dominio.md)
