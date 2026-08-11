# Kanban — Context Engine

Quadro de desenvolvimento. As issues estão no GitHub:
https://github.com/Joao147258/context-engine/issues

> Para ativar o GitHub Projects (kanban interativo): o token precisa do escopo
> `project`. Execute `gh auth refresh -h github.com -s project,read:project` em
> um terminal interativo.

---

## Status: ✅ Concluído

| # | Issue | Milestone |
|---|-------|-----------|
| — | Scaffold NestJS 11 + Prisma v7 + SQLite | Fundação |
| — | PrismaModule @Global + PrismaService | Fundação |
| — | Schema Arquivo + Chunk | Fundação |
| — | Documentação: visão geral, Swagger, Domínio | Fundação |
| — | .gitignore, README.md | Fundação |

---

## Status: 🔜 Pronto pra iniciar (Domínio)

### Tipos e contratos

| # | Issue |
|---|-------|
| [#24](https://github.com/Joao147258/context-engine/issues/24) | Criar interface `DadosArquivo` |
| [#25](https://github.com/Joao147258/context-engine/issues/25) | Criar interface `ChunkInput` |
| [#26](https://github.com/Joao147258/context-engine/issues/26) | Criar type `TipoChunk` |
| [#27](https://github.com/Joao147258/context-engine/issues/27) | Criar barrel export `index.ts` |

### Chunker manual

| # | Issue |
|---|-------|
| [#28](https://github.com/Joao147258/context-engine/issues/28) | Implementar divisão por headings |
| [#29](https://github.com/Joao147258/context-engine/issues/29) | Implementar detecção de blocos de código |
| [#30](https://github.com/Joao147258/context-engine/issues/30) | Implementar detecção de tags em texto |

### Testes

| # | Issue |
|---|-------|
| [#31](https://github.com/Joao147258/context-engine/issues/31) | Criar fixtures de teste |
| [#32](https://github.com/Joao147258/context-engine/issues/32) | Criar testes unitários do chunker |

---

## Status: 📋 Backlog — Milestone 2 (API de ingestão)

| # | Issue | Arquivo |
|---|-------|---------|
| [#4](https://github.com/Joao147258/context-engine/issues/4) | Instalar e configurar Swagger/OpenAPI | `src/main.ts` |
| [#5](https://github.com/Joao147258/context-engine/issues/5) | Criar DTOs de entrada e resposta | `src/modules/arquivos/dto/` |
| [#6](https://github.com/Joao147258/context-engine/issues/6) | Criar ArquivosService | `src/modules/arquivos/` |
| [#7](https://github.com/Joao147258/context-engine/issues/7) | Criar ArquivosController — POST /arquivos/processar | `src/modules/arquivos/` |
| [#8](https://github.com/Joao147258/context-engine/issues/8) | Criar ArquivosModule e registrar | `src/modules/arquivos/` |

---

## Status: 📋 Backlog — Milestone 3 (Busca lexical)

| # | Issue | Arquivo |
|---|-------|---------|
| [#12](https://github.com/Joao147258/context-engine/issues/12) | Criar DTOs de consulta | `src/modules/contexto/dto/` |
| [#9](https://github.com/Joao147258/context-engine/issues/9) | Criar ContextoService — busca lexical | `src/modules/contexto/` |
| [#10](https://github.com/Joao147258/context-engine/issues/10) | Criar endpoints GET /contexto/* | `src/modules/contexto/` |
| [#11](https://github.com/Joao147258/context-engine/issues/11) | Criar ContextoModule | `src/modules/contexto/` |

---

## Status: 📋 Backlog — Milestone 4 (Context Routing semântico)

| # | Issue |
|---|-------|
| [#13](https://github.com/Joao147258/context-engine/issues/13) | Integrar Ollama para embeddings |
| [#14](https://github.com/Joao147258/context-engine/issues/14) | Busca por similaridade de cosseno |
| [#15](https://github.com/Joao147258/context-engine/issues/15) | Montagem de rota de contexto linear |

---

## Status: 📋 Backlog — Milestone 5 (Chunker inteligente Java)

| # | Issue |
|---|-------|
| [#16](https://github.com/Joao147258/context-engine/issues/16) | Setup Java + Tree-sitter |
| [#17](https://github.com/Joao147258/context-engine/issues/17) | Worker de chunking por AST |
| [#18](https://github.com/Joao147258/context-engine/issues/18) | Comunicação NestJS ↔ Java via fila |

---

## Status: 📋 Backlog — Milestone 6 (Interface MCP)

| # | Issue |
|---|-------|
| [#19](https://github.com/Joao147258/context-engine/issues/19) | Expor ferramentas MCP |
| [#20](https://github.com/Joao147258/context-engine/issues/20) | Testar integração com Cursor/Claude |

---

## Status: 📋 Backlog — Outros

| # | Issue |
|---|-------|
| [#21](https://github.com/Joao147258/context-engine/issues/21) | Criar .env.example |
| [#23](https://github.com/Joao147258/context-engine/issues/23) | Migrar banco para MySQL/PostgreSQL |

---

## Fluxo de trabalho

1. Mover card para **Em andamento** ao iniciar
2. Criar branch no padrão `feat/m1-nome-da-issue` ou `fix/descricao`
3. Ao concluir: PR → merge → fechar issue → mover para **Concluído**

## Dependências entre milestones

```
M1 (chunker) ──→ M2 (API) ──→ M3 (busca) ──→ M4 (semântico) ──→ M6 (MCP)
                                                    │
                                                    └──→ M5 (Java)
```

M1 é pré-requisito de M2 (a API chama o chunker).
M3 depende de M2 (precisa dos chunks no banco).
M4 e M5 são independentes entre si.
M6 depende de M4 (ferramentas MCP usam busca semântica).
