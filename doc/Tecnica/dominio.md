# Camada de Domínio — Context Engine

Guia da camada `src/Dominio/`: o que é, por que existe, como estruturar, o que
colocar e o que **nunca** colocar.

> **Princípio**: domínio é TypeScript puro. Zero dependências de NestJS, Prisma,
> Express, ou qualquer framework. É o coração do sistema — tudo que é lógica de
> negócio e transformação de dados vive aqui. O resto do projeto (controllers,
> services NestJS, banco) é "casca" que serve e protege esse coração.

---

## Índice

1. [O que é a camada de domínio](#o-que-é-a-camada-de-domínio)
2. [Por que separar](#por-que-separar)
3. [Estrutura de pastas](#estrutura-de-pastas)
4. [Regras — o que entra e o que NÃO entra](#regras--o-que-entra-e-o-que-não-entra)
5. [Tipos e contratos](#tipos-e-contratos)
6. [Funções puras e lógica de transformação](#funções-puras-e-lógica-de-transformação)
7. [Testes](#testes)
8. [Como os módulos NestJS consomem o domínio](#como-os-módulos-nestjs-consomem-o-domínio)
9. [Exemplo prático: o chunker no domínio](#exemplo-prático-o-chunker-no-domínio)
10. [Princípios de design em ação](#princípios-de-design-em-ação)

---

## O que é a camada de domínio

**Definição**: É o conjunto de arquivos TypeScript que definem **o que o sistema
faz** (regras de negócio, transformações, contratos), sem se preocupar com
**como** o mundo externo interage com ele (HTTP, banco de dados, filas).

**Analogia**: Pense em uma receita de bolo. A camada de domínio é a **receita**
— os ingredientes (tipos), o modo de preparo (funções de transformação), e as
regras (validações). A cozinha (NestJS, Prisma, Express) é a infraestrutura que
executa a receita, mas não altera seu conteúdo. Você pode trocar de cozinha
(mudar de NestJS para Fastify, de SQLite para PostgreSQL) e a receita continua
a mesma.

### O que esta camada contém no Context Engine

| Arquivo | Responsabilidade |
|---------|-----------------|
| `tipos.ts` | Interfaces e tipos que definem o "formato" dos dados: `ChunkInput`, `DadosArquivo`, etc. |
| `chunker-manual.ts` | Função pura que recebe texto bruto e devolve chunks estruturados |
| `hash.ts` (se necessário) | Função utilitária de hash SHA256 (pode ficar no chunker se for simples) |
| `__tests__/` | Testes unitários de toda a lógica do domínio |

---

## Por que separar

### 1. Testabilidade

Testar uma função pura é trivial:

```typescript
// Teste do chunker — não precisa de NestJS, banco, nem HTTP
it("quebra markdown em chunks por heading", () => {
  const linhas = ["## Introdução", "", "Texto aqui.", "", "## Conclusão", "", "Fim."];
  const resultado = criarChunks(linhas, { nomeArquivo: "teste.md", tipoArquivo: "markdown" });
  expect(resultado).toHaveLength(2);
  expect(resultado[0].secaoPai).toBe("## Introdução");
});
```

Se o chunker estivesse misturado com `@Injectable()` e `PrismaService`, cada
teste precisaria de um módulo NestJS completo. Separado, é `jest` puro — roda em
milissegundos.

### 2. Substituibilidade

Se amanhã você trocar o NestJS pelo Fastify, ou o Prisma pelo TypeORM, **o
domínio não muda**. As funções puras e os tipos continuam idênticos. Só a casca
(controllers, services NestJS) é reescrita.

### 3. Clareza arquitetural

Quando você abre `src/Dominio/` e vê apenas TypeScript puro, sabe que ali está
**o que o sistema faz**. Quando abre `src/modules/`, sabe que ali está **como o
sistema entrega isso via HTTP**. Essa separação reduz a carga cognitiva — você
não precisa entender NestJS para entender a lógica de chunking, e vice-versa.

### 4. Independência de ordem de construção

Você pode escrever, testar e validar o chunker inteiro antes mesmo de criar o
primeiro controller NestJS. O domínio não depende de nada — é o primeiro código
que compila e o último que quebra.

---

## Estrutura de pastas

```
src/Dominio/
├── index.ts                 # barrel export — reexporta tudo que o domínio expõe
├── tipos.ts                 # interfaces, tipos, contratos
├── chunker-manual.ts        # lógica pura: transformar texto → chunks
└── __tests__/
    ├── chunker-manual.spec.ts   # testes do chunker
    └── fixtures/                # arquivos de exemplo para testes
        ├── markdown-simples.md
        ├── markdown-com-codigo.md
        └── markdown-sem-headings.md
```

### Cada arquivo explicado

#### `index.ts` — barrel export

```typescript
// Reexporta tudo que o domínio expõe para o resto do sistema.
// Quem importa de "src/Dominio" recebe tudo de uma vez.
export { criarChunks } from "./chunker-manual";
export type { ChunkInput, DadosArquivo } from "./tipos";
```

**Por que**: Módulos NestJS importam de `../../Dominio` com um caminho só, sem
precisar saber quantos arquivos existem lá dentro. Se você adicionar
`validador.ts` amanhã, adiciona a export no `index.ts` e pronto — o resto do
sistema continua importando do mesmo lugar.

#### `tipos.ts` — contratos

Define as **interfaces** que são o "contrato" entre o domínio e o resto do
sistema. São a fronteira: o domínio diz "eu recebo isso e devolvo aquilo", e
os módulos NestJS implementam o resto.

```typescript
// Contrato de entrada: o que o chamador precisa passar para o chunker
export interface DadosArquivo {
  nomeArquivo: string;
  tipoArquivo: "markdown" | "typescript" | "java";
}

// Contrato de saída: o que o chunker devolve (cada pedaço)
// Esta interface é o que o PrismaService vai persistir no banco
export interface ChunkInput {
  indice: number;
  conteudo: string;
  linhaInicio: number;
  linhaFim: number;
  tipo: "texto" | "codigo" | "tabela" | "cabecalho";
  linguagem?: string;
  secaoPai?: string;
  tags?: string;
}
```

**Regra de ouro**: toda interface no domínio define **o formato dos dados**, não
**como os dados são armazenados ou transportados**. O `ChunkInput` não sabe se
vai para um banco SQLite ou para um arquivo JSON. Ele só diz: "um chunk tem
estes campos com estes tipos".

#### `chunker-manual.ts` — lógica pura

A função principal do domínio do Context Engine. Recebe texto bruto + metadados,
devolve chunks. Explicada em detalhes na seção
[exemplo prático](#exemplo-prático-o-chunker-no-domínio).

#### `__tests__/` — testes unitários

Testes que validam a lógica do domínio **sem nenhuma dependência externa**. Sem
NestJS, sem banco, sem HTTP. Só Jest + TypeScript.

**Convenção**: cada arquivo em `src/Dominio/` tem um correspondente em
`__tests__/` com sufixo `.spec.ts`. Se o domínio crescer, a pasta de testes
cresce junto:

```
__tests__/
├── chunker-manual.spec.ts
├── hash.spec.ts           (se hash virar arquivo separado)
└── fixtures/              (dados de exemplo para testes)
    ├── markdown-simples.md
    ├── markdown-com-codigo.md
    └── markdown-vazio.md
```

**Fixtures**: arquivos de exemplo usados nos testes. Em vez de escrever strings
enormes no código do teste, você lê um arquivo `.md` real. Isso torna os testes
mais legíveis e mais próximos do uso real.

---

## Regras — o que entra e o que NÃO entra

### ✅ Entra no domínio

| Categoria | Exemplos | Por que |
|-----------|---------|---------|
| **Interfaces e tipos** | `ChunkInput`, `DadosArquivo` | Definem o contrato de dados — o "formato" universal |
| **Enums e constantes** | `TiposDeChunk`, `PALAVRAS_CHAVE_NESTJS` | Valores imutáveis que representam conceitos do domínio |
| **Funções puras** | `criarChunks()`, `calcularHash()` | Lógica de negócio sem efeitos colaterais |
| **Validações de domínio** | `chunkValido()`, `tipoArquivoSuportado()` | Regras que pertencem ao domínio, não à camada HTTP |
| **Utilitários de domínio** | `detectarLinguagem()`, `extrairHeadings()` | Funções auxiliares específicas do domínio |

### ❌ NÃO entra no domínio

| Categoria | Exemplo proibido | Por que não | Onde colocar |
|-----------|-----------------|-------------|--------------|
| **Decorators NestJS** | `@Injectable()`, `@Controller()` | Acopla o domínio ao framework | `src/modules/` |
| **Prisma** | `PrismaClient`, `@relation` | Acopla o domínio ao ORM | `src/prisma/` |
| **HTTP** | `Request`, `Response`, `@Body()` | Acopla o domínio ao transporte | `src/modules/*/` |
| **Banco de dados** | queries SQL, transações | Acopla o domínio à infra | `src/modules/*/` |
| **Config** | `ConfigService`, `process.env` | Acopla o domínio ao ambiente | `src/modules/*/` |
| **Logging** | `Logger`, `console.log` | Efeito colateral — quebra pureza | `src/modules/*/` |

### Teste rápido: "esse arquivo está no lugar certo?"

Pergunte: **se eu trocar o NestJS pelo Fastify, esse arquivo precisa mudar?**

- Se **não precisa mudar** → está no domínio ✅
- Se **precisa mudar** (ex: `@Controller` → `@fastify/Controller`) → está no
  lugar errado ❌ → mover para `src/modules/`

---

## Tipos e contratos

### A anatomia de um tipo de domínio

Um bom tipo de domínio tem três características:

```typescript
export interface ChunkInput {
  // 1. NOME REVELA SIGNIFICADO — "indice", não "i"
  indice: number;

  // 2. TIPO É PRECISO — "texto" | "codigo", não string genérica
  tipo: "texto" | "codigo" | "tabela" | "cabecalho";

  // 3. OPCIONAL É EXPLÍCITO — "?" deixa claro que pode não existir
  linguagem?: string;

  // COMENTÁRIO EXPLICA O PORQUÊ, NÃO O QUÊ
  // "Identifica de onde veio este chunk" (por que) é melhor que
  // "Nome do arquivo de origem" (o quê)
  secaoPai?: string;
}
```

### Tipos de entrada vs saída

O domínio define dois tipos de contrato:

```
Mundo externo → [DadosArquivo] → Domínio → [ChunkInput[]] → Mundo externo
      (entrada)                  (transformação)               (saída)
```

- **`DadosArquivo`**: o que o NestJS precisa passar para o domínio.
  Responsabilidade de quem chama: fornecer os metadados corretos.

- **`ChunkInput[]`**: o que o domínio devolve. Responsabilidade do domínio:
  garantir que cada chunk é semanticamente coerente e contém todos os metadados
  necessários.

- **O que NÃO está nos tipos**: IDs de banco (`arquivoId`, `chunkAnteriorId`),
  timestamps (`criadoEm`), hashes (`hashConteudo`). Esses são detalhes de
  persistência — responsabilidade da camada NestJS/Prisma, não do domínio.

### Evolução de tipos

Quando um tipo cresce demais, é sinal de que ele está com mais de uma
responsabilidade (SRP — Single Responsibility Principle):

```typescript
// Antes: ChunkInput com 12 campos — está fazendo coisa demais
interface ChunkInput {
  indice: number; conteudo: string; linhaInicio: number; linhaFim: number;
  tipo: string; linguagem?: string; secaoPai?: string; tags?: string;
  hash: string; criadoEm: Date; // ← detalhes de persistência!
  arquivoId: string;            // ← detalhes de infra!
  chunkAnteriorId?: string;     // ← detalhes de banco!
}

// Depois: separado em contrato de domínio vs contrato de persistência
interface ChunkInput {          // Domínio — o que o chunker produz
  indice: number; conteudo: string; linhaInicio: number; linhaFim: number;
  tipo: string; linguagem?: string; secaoPai?: string; tags?: string;
}
// Detalhes de persistência (hash, IDs, timestamps) → ArquivosService que decide
```

---

## Funções puras e lógica de transformação

### O que é uma função pura

Uma função é **pura** quando:
1. Para a **mesma entrada**, sempre produz a **mesma saída** (determinística)
2. **Não causa efeitos colaterais** (não modifica variáveis externas, não grava
   em banco, não escreve em arquivo, não faz console.log)

```typescript
// ✅ FUNÇÃO PURA: mesma entrada = mesma saída, sem efeitos colaterais
function criarChunks(linhas: string[], dados: DadosArquivo): ChunkInput[] {
  const chunks: ChunkInput[] = [];
  // ... lógica de chunking ...
  return chunks; // só retorna, não modifica nada externo
}

// ❌ NÃO É PURA: tem efeito colateral (grava no banco)
function criarChunksESalvar(linhas: string[], dados: DadosArquivo, prisma: PrismaService): void {
  const chunks = criarChunks(linhas, dados); // ok
  await prisma.chunk.createMany({ data: chunks }); // efeito colateral!
}
```

### Por que funções puras no domínio

| Propriedade | Benefício |
|-------------|-----------|
| **Determinística** | Teste previsível — sem "funciona na minha máquina" |
| **Sem efeitos colaterais** | Teste não precisa de setup/teardown de banco |
| **Isolada** | Pode rodar em paralelo com outros testes |
| **Previsível** | Debug é trivial — entra X, sai Y, sem surpresas |

### A função principal do Context Engine

```typescript
/**
 * Quebra um arquivo markdown em chunks com autonomia semântica.
 *
 * @param linhas - Array de strings, cada elemento é uma linha do arquivo.
 *                 Ex: ["## Introdução", "", "Texto aqui."]
 * @param dados - Metadados do arquivo (nome, tipo).
 * @returns Array de ChunkInput, ordenados por posição no documento original.
 *          Array vazio se o arquivo não tiver conteúdo chunkável.
 *
 * Estratégia:
 * 1. Divisão por headings (##, ###) → fronteiras de seção
 * 2. Blocos de código (```) → chunks do tipo "codigo"
 * 3. Parágrafos (quebra dupla) → chunks do tipo "texto"
 * 4. secaoPai preserva hierarquia (heading acima)
 * 5. Overlap: conteúdo inclui o heading pai como prefixo
 *
 * Esta função é PURA — não acessa banco, arquivo, rede, ou estado global.
 * Testável com Jest sem nenhuma dependência externa.
 */
export function criarChunks(linhas: string[], dados: DadosArquivo): ChunkInput[] {
  // ... implementação ...
}
```

---

## Testes

### Filosofia de teste no domínio

O domínio é a camada mais testada do sistema, porque é a mais barata de testar.
Cada função pura merece testes para:

1. **Caso feliz**: entrada típica → saída esperada
2. **Edge cases**: entrada vazia, entrada gigante, entrada malformada
3. **Regressão**: bugs que já aconteceram — o teste prova que não voltam

### Estrutura de um teste de domínio

```typescript
// __tests__/chunker-manual.spec.ts
import { criarChunks } from "../chunker-manual";
import { DadosArquivo } from "../tipos";
import * as fs from "fs";
import * as path from "path";

describe("criarChunks (domínio puro)", () => {
  const dadosPadrao: DadosArquivo = {
    nomeArquivo: "teste.md",
    tipoArquivo: "markdown",
  };

  // ─── Casos felizes ───

  it("quebra markdown em um chunk por heading de nível 2", () => {
    const linhas = [
      "## Introdução",
      "",
      "Este é um parágrafo introdutório.",
      "",
      "## Conclusão",
      "",
      "Este é o parágrafo final.",
    ];

    const resultado = criarChunks(linhas, dadosPadrao);

    expect(resultado).toHaveLength(2);
    expect(resultado[0].secaoPai).toBe("## Introdução");
    expect(resultado[0].conteudo).toContain("parágrafo introdutório");
    expect(resultado[1].secaoPai).toBe("## Conclusão");
  });

  // ─── Edge cases ───

  it("retorna array vazio para arquivo sem conteúdo chunkável", () => {
    const resultado = criarChunks([], dadosPadrao);
    expect(resultado).toHaveLength(0);
  });

  it("trata arquivo sem headings como uma única seção", () => {
    const linhas = ["Parágrafo 1.", "", "Parágrafo 2."];
    const resultado = criarChunks(linhas, dadosPadrao);
    expect(resultado.length).toBeGreaterThan(0);
    // secaoPai deve ser undefined (não há heading)
    expect(resultado[0].secaoPai).toBeUndefined();
  });

  // ─── Testes com fixtures ───

  it("processa arquivo markdown real com código", () => {
    // Fixture: arquivo de exemplo em __tests__/fixtures/
    const conteudo = fs.readFileSync(
      path.join(__dirname, "fixtures", "markdown-com-codigo.md"),
      "utf-8",
    );
    const linhas = conteudo.split("\n");

    const resultado = criarChunks(linhas, dadosPadrao);

    // Deve ter pelo menos um chunk do tipo "codigo"
    const chunksCodigo = resultado.filter((c) => c.tipo === "codigo");
    expect(chunksCodigo.length).toBeGreaterThan(0);
    // Chunk de código deve ter linguagem definida
    expect(chunksCodigo[0].linguagem).toBeDefined();
  });
});
```

### Fixtures — dados de teste realistas

```
__tests__/fixtures/
├── markdown-simples.md        ← headings + parágrafos, sem código
├── markdown-com-codigo.md     ← headings + blocos de código ts
├── markdown-sem-headings.md   ← só parágrafos, sem estrutura
├── markdown-vazio.md          ← arquivo vazio (edge case)
└── markdown-tabela.md         ← headings + tabelas markdown
```

**Por que fixtures em vez de strings inline**: um teste com `it("processa
arquivo", () => { const linhas = ["## Título", ... 50 linhas ...] })` é
ilegível. Um teste que lê `fixtures/markdown-com-codigo.md` mostra o nome do
arquivo e você pode abrir o `.md` para ver o conteúdo real. Separa **o que** está
sendo testado (o fixture) de **como** está sendo testado (o código do teste).

---

## Como os módulos NestJS consomem o domínio

O domínio é importado pelos serviços NestJS. A direção da dependência é:

```
src/modules/ ⬅ importa ⬅ src/Dominio/
    (NestJS)              (TypeScript puro)
```

O domínio **nunca** importa nada dos módulos. A seta vai sempre para dentro.

### Exemplo: ArquivosService consumindo o domínio

```typescript
// src/modules/arquivos/arquivos.service.ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
// ↓ import do domínio — única dependência externa permitida
import { criarChunks, DadosArquivo } from "../../Dominio";

@Injectable()
export class ArquivosService {
  constructor(private readonly prisma: PrismaService) {}

  async processar(conteudo: string, metadados: DadosArquivo) {
    // 1. Prepara entrada para o domínio
    const linhas = conteudo.split("\n");

    // 2. Chama função pura do domínio — sem efeitos colaterais
    const chunks = criarChunks(linhas, metadados);

    // 3. Persiste resultado (efeito colateral — fora do domínio)
    await this.prisma.chunk.createMany({ data: chunks });

    return { total: chunks.length };
  }
}
```

**Por que esta separação importa**: `criarChunks()` pode ser chamada de
qualquer lugar — um controller HTTP, um script CLI, um worker Java. O
`ArquivosService` é só uma das possíveis "cascas" que envolvem o domínio.

### O que o NestJS adiciona ao ChunkInput

O domínio devolve `ChunkInput` — campos puramente semânticos. O
ArquivosService **enriquece** esses campos antes de persistir:

```typescript
// Domínio produz:
{ indice: 0, conteudo: "...", tipo: "texto", secaoPai: "## Guards" }

// ArquivosService adiciona detalhes de persistência:
await this.prisma.chunk.create({
  data: {
    ...chunk,
    id: crypto.randomUUID(),           // ← detalhe de infra
    arquivoId: arquivo.id,             // ← relacionamento FK
    hashConteudo: sha256(chunk.conteudo), // ← idempotência
    criadoEm: new Date(),              // ← timestamp
  }
});
```

O domínio não sabe (e não deve saber) que existe um banco de dados.

---

## Exemplo prático: o chunker no domínio

### Fluxo completo de uma chamada

```
1. HTTP POST /arquivos/processar
   Body: { nome: "guards.md", conteudo: "## Guards\n\nUm guard é...", tipo: "markdown" }

2. ArquivosController recebe e valida (@Body + DTO + ValidationPipe)

3. ArquivosService.processar():
   a. Divide conteúdo em linhas
   b. Chama criarChunks(linhas, { nomeArquivo: "guards.md", tipoArquivo: "markdown" })
      → Esta chamada é o ponto de entrada no DOMÍNIO
   c. Recebe ChunkInput[] do domínio
   d. Enriquece com IDs, hashes, timestamps
   e. Salva no banco via Prisma

4. Resposta HTTP: { arquivoId: "...", chunksGerados: 5 }
```

### Rastreando um chunk pelo sistema

```
ARQUIVO ORIGINAL:
| ## Guards                                ← linha 1
|                                          ← linha 2
| Um guard é uma classe anotada com        ← linha 3
| @Injectable() que implementa a           ← linha 4
| interface CanActivate.                   ← linha 5
|                                          ← linha 6
| ```typescript                            ← linha 7
| @Injectable()                            ← linha 8
| export class AuthGuard                   ← linha 9
|   implements CanActivate {               ← linha 10
|   canActivate() { return true; }         ← linha 11
| }                                        ← linha 12
| ```                                      ← linha 13

DOMÍNIO (criarChunks) produz:
{
  indice: 0,
  conteudo: "## Guards\n\nUm guard é uma classe anotada com @Injectable()...",
  linhaInicio: 1,
  linhaFim: 5,
  tipo: "texto",
  secaoPai: "## Guards",
  tags: "Guard,Chain of Responsibility,CanActivate"
},
{
  indice: 1,
  conteudo: "@Injectable()\nexport class AuthGuard implements CanActivate {\n  canActivate() { return true; }\n}",
  linhaInicio: 7,
  linhaFim: 13,
  tipo: "codigo",
  linguagem: "typescript",
  secaoPai: "## Guards",
  tags: "Guard,Decorator,CanActivate"
}

ARQUIVOSERVICE enriquece:
→ Adiciona id (UUID), arquivoId (FK), hashConteudo (SHA256), criadoEm (Date)

BANCO (tabela Chunk):
| id | arquivoId | indice | conteudo | tipo | secaoPai | tags |
|----|-----------|--------|----------|------|----------|------|
| abc | def       | 0      | ## Guards\n\nUm guard... | texto | ## Guards | Guard,Chain of... |
| xyz | def       | 1      | @Injectable()\nexport... | codigo | ## Guards | Guard,Decorator... |
```

### O que o chunker NÃO faz

- ❌ Não lê arquivos do disco (recebe string já lida)
- ❌ Não acessa banco de dados
- ❌ Não chama APIs externas
- ❌ Não gera IDs (UUID, hash) — isso é responsabilidade do service
- ❌ Não valida se o conteúdo é realmente markdown (confia no metadado)

**O chunker faz uma coisa**: transforma uma lista de linhas em uma lista de
chunks estruturados. Ponto. Essa é a Responsabilidade Única (SRP).

---

## Princípios de design em ação

### SRP — Single Responsibility Principle

Cada arquivo no domínio tem **um motivo para mudar**:

| Arquivo | Único motivo para mudar |
|---------|------------------------|
| `tipos.ts` | O formato dos dados mudou (ex: novo campo no ChunkInput) |
| `chunker-manual.ts` | A estratégia de chunking mudou (ex: suporte a tabelas) |
| `hash.ts` | O algoritmo de hash mudou (ex: SHA256 → BLAKE3) |

Se `chunker-manual.ts` mudasse porque o banco de dados mudou, isso seria
violação de SRP — o chunker não deveria saber que banco existe.

### OCP — Open/Closed Principle

O domínio é **aberto para extensão, fechado para modificação**. Se amanhã você
quiser um chunker para TypeScript (usando AST), você **adiciona**
`chunker-typescript.ts`, não modifica `chunker-manual.ts`.

```typescript
// Novo arquivo — extensão, não modificação
// src/Dominio/chunker-typescript.ts
export function criarChunksTypeScript(linhas: string[], dados: DadosArquivo): ChunkInput[] {
  // chunking baseado em AST (futuro, com Tree-sitter)
}

// index.ts — adiciona a export, sem mexer no existente
export { criarChunks } from "./chunker-manual";
export { criarChunksTypeScript } from "./chunker-typescript";
```

### DIP — Dependency Inversion Principle

O domínio **não depende de nada concreto**. As interfaces em `tipos.ts` são
abstrações puras. O NestJS e o Prisma dependem dessas abstrações, não o
contrário:

```
NestJS → depende de → DadosArquivo, ChunkInput (interfaces no domínio)
Prisma → depende de → ChunkInput (para criar registros)
Domínio → NÃO depende de → nada externo
```

A seta de dependência sempre aponta **para dentro** — do framework para o
domínio, nunca do domínio para o framework.

### Analogia arquitetural

| Camada | Analogia | Exemplo no Context Engine |
|--------|---------|--------------------------|
| **Domínio** | Cérebro | `criarChunks()` — sabe COMO chunkear |
| **Application (services)** | Sistema nervoso | `ArquivosService` — sabe QUANDO chunkear e ONDE salvar |
| **Infra (Prisma, Express)** | Músculos e ossos | `PrismaService`, controllers HTTP — executam e sustentam |
| **Interface (Swagger, DTOs)** | Pele e sentidos | `ProcessarArquivoDto`, Swagger UI — fronteira com o mundo externo |
