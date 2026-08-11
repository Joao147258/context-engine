# Swagger / OpenAPI no Context Engine

Guia de uso do Swagger no projeto Context Engine — configuração, decorators, boas
práticas e fluxo de desenvolvimento.

> **Stack**: NestJS 11 + `@nestjs/swagger` (code-first approach)

---

## Índice

1. [O que é e por que usar](#o-que-é-e-por-que-usar)
2. [Instalação e configuração](#instalação-e-configuração)
3. [Decorators — referência completa](#decorators--referência-completa)
4. [Padrões por camada](#padrões-por-camada)
5. [Fluxo de desenvolvimento com Swagger](#fluxo-de-desenvolvimento-com-swagger)
6. [Boas práticas](#boas-práticas)
7. [Solução de problemas comuns](#solução-de-problemas-comuns)

---

## O que é e por que usar

### OpenAPI

**OpenAPI** é uma especificação (padrão da indústria) para descrever APIs REST em
um formato que tanto humanos quanto máquinas conseguem ler. O arquivo de spec
(JSON ou YAML) descreve: endpoints, parâmetros, schemas de request/response,
códigos de status, autenticação.

**Analogia**: se uma API REST é um cardápio de restaurante, a spec OpenAPI é o
**cardápio traduzido para todos os idiomas ao mesmo tempo** — qualquer cliente
(seja um desenvolvedor humano, seja uma ferramenta de geração de código)
consegue entender exatamente o que está disponível e como pedir.

### Swagger

**Swagger** é o ecossistema de ferramentas que implementa OpenAPI:

| Ferramenta | O que faz |
|-----------|-----------|
| **Swagger UI** | Interface web interativa que renderiza a spec → documentação viva + botão "Try it out" |
| **Swagger Editor** | Editor online de specs OpenAPI (design-first) |
| **Swagger Codegen** | Gera código cliente/servidor a partir da spec |

No NestJS, o pacote `@nestjs/swagger` integra o Swagger com o sistema de
decorators do framework. Você anota controllers e DTOs, e a spec é gerada
**automaticamente** a partir do código — abordagem **code-first**.

### Por que usar desde o início do projeto

1. **Documentação nunca desatualiza** — o código é a fonte da verdade.
   Diferente de um README ou collection do Postman que alguém esquece de
   atualizar, a spec é gerada em tempo real a partir dos decorators que estão
   colados no código.

2. **Playground integrado** — `localhost:3000/api` vira o ambiente de teste.
   Sem Postman, sem curl, sem montar JSON manualmente. Você preenche campos com
   autocomplete, clica "Execute", e vê a resposta formatada.

3. **Contrato visível para o time** — mesmo trabalhando sozinho, o "você de
   amanhã" vai agradecer por abrir o Swagger UI e ver exatamente quais endpoints
   existem, que parâmetros aceitam, e o que devolvem.

4. **Tipagem no cliente** — no futuro, você pode gerar um cliente TypeScript
   tipado a partir da spec para o frontend (Next.js, React) consumir a API sem
   adivinhar formatos.

---

## Instalação e configuração

### 1. Dependência

```bash
npm install @nestjs/swagger
```

### 2. Configuração no `main.ts`

```typescript
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { ValidationPipe } from "@nestjs/common";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // ValidationPipe global: ativa class-validator em todos os endpoints.
  // Sem isso, os @ApiProperty não validam — só documentam.
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,   // transforma string "123" em number 123 via tipagem do DTO
      whitelist: true,   // remove campos não declarados no DTO (segurança)
    }),
  );

  // ─── Configuração do Swagger ───
  const config = new DocumentBuilder()
    .setTitle("Context Engine API")
    .setDescription(
      "API de ingestão e contextualização de documentos para agentes de IA. " +
      "Quebra arquivos em chunks semânticos e expõe rotas de contexto navegáveis.",
    )
    .setVersion("0.1.0")
    .addTag("Arquivos", "Ingestão de documentos e geração de chunks")
    .addTag("Contexto", "Busca e navegação entre chunks")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api", app, document); // Swagger UI disponível em /api

  await app.listen(3000);
}
bootstrap();
```

**Por que cada linha**:

- `DocumentBuilder`: construtor fluente da spec OpenAPI. Define metadados do
  projeto (título, descrição, versão) que aparecem no topo da Swagger UI.
- `.addTag("Arquivos", "descrição")`: registra tags globais. Depois, cada
  controller usa `@ApiTags("Arquivos")` para agrupar endpoints sob essa tag na
  UI. As tags viram seções colapsáveis na página.
- `SwaggerModule.createDocument(app, config)`: varre todos os controllers e
  DTOs anotados e monta o documento OpenAPI (objeto JSON em memória).
- `SwaggerModule.setup("api", app, document)`: expõe a Swagger UI na rota
  `/api`. Você pode mudar o path (`"docs"`, `"swagger"`) sem afetar a spec.

### 3. Acesso

```
http://localhost:3000/api        → Swagger UI (interface interativa)
http://localhost:3000/api-json   → Spec OpenAPI em JSON (para ferramentas)
```

---

## Decorators — referência completa

### No Controller

```typescript
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from "@nestjs/swagger";

@ApiTags("Arquivos")  // Agrupa todos os endpoints deste controller na seção "Arquivos"
@Controller("arquivos")
export class ArquivosController {

  @Post("processar")
  @ApiOperation({
    summary: "Processa um arquivo e gera chunks",
    description: "Recebe o conteúdo bruto de um arquivo markdown/código, " +
      "quebra em chunks semânticos e persiste no banco. " +
      "Se o arquivo já foi processado (hash duplicado), retorna 409.",
  })
  @ApiResponse({
    status: 201,
    description: "Arquivo processado com sucesso. Retorna quantidade de chunks gerados.",
    // schema: apontar para um DTO de resposta (opcional mas recomendado)
  })
  @ApiResponse({ status: 400, description: "Dados inválidos — campos obrigatórios ausentes ou tipo incorreto" })
  @ApiResponse({ status: 409, description: "Arquivo já processado (hash SHA256 duplicado)" })
  async processar(@Body() dto: ProcessarArquivoDto) { ... }

  // ─── Exemplo com path parameter ───
  @Get(":id")
  @ApiOperation({ summary: "Retorna um arquivo pelo ID" })
  @ApiParam({ name: "id", description: "UUID do arquivo", example: "550e8400-e29b-41d4-a716-446655440000" })
  @ApiResponse({ status: 200, description: "Arquivo encontrado" })
  @ApiResponse({ status: 404, description: "Arquivo não encontrado" })
  async buscarPorId(@Param("id") id: string) { ... }

  // ─── Exemplo com query parameter ───
  @Get()
  @ApiOperation({ summary: "Lista arquivos processados" })
  @ApiQuery({ name: "tipo", required: false, description: "Filtrar por tipo", enum: ["markdown", "typescript", "java"] })
  @ApiQuery({ name: "pagina", required: false, description: "Número da página (1-based)", example: 1 })
  async listar(@Query("tipo") tipo?: string, @Query("pagina") pagina?: number) { ... }
}
```

### No DTO

O DTO é onde o Swagger brilha — os decorators `@ApiProperty` geram o schema que
aparece no Swagger UI com exemplos interativos.

```typescript
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsString, IsIn, IsNotEmpty, IsOptional } from "class-validator";

export class ProcessarArquivoDto {
  @ApiProperty({
    description: "Nome do arquivo com extensão. Usado como identificador amigável.",
    example: "nestjs-guards.md",
    minLength: 1,
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  nome: string;

  @ApiProperty({
    description: "Caminho virtual do arquivo. Não precisa ser um caminho real no disco — " +
      "é usado para organizar e agrupar documentos por origem.",
    example: "/docs/nestjs/guards.md",
  })
  @IsString()
  @IsNotEmpty()
  caminho: string;

  @ApiProperty({
    description: "Formato do conteúdo. Determina qual estratégia de chunking será aplicada. " +
      "markdown = quebra por headings e parágrafos. " +
      "typescript/java = quebra por funções/classes (futuro, via AST).",
    enum: ["markdown", "typescript", "java"],
    example: "markdown",
  })
  @IsString()
  @IsIn(["markdown", "typescript", "java"])
  tipo: string;

  @ApiProperty({
    description: "Conteúdo bruto do arquivo como string. Para markdown, inclui " +
      "headings (#, ##), blocos de código (```), listas e parágrafos.",
    example: "# Guards\n\nUm guard é uma classe anotada com @Injectable()...\n\n" +
      "```typescript\n@Injectable()\nexport class AuthGuard implements CanActivate {\n" +
      "  canActivate(context: ExecutionContext): boolean {\n    return true;\n  }\n}\n```",
  })
  @IsString()
  @IsNotEmpty()
  conteudo: string;
}

// ─── DTO com campos opcionais ───
export class BuscarContextoQueryDto {
  @ApiProperty({
    description: "Termo de busca — palavras-chave ou pergunta em linguagem natural",
    example: "como funciona Guard no NestJS",
  })
  @IsString()
  @IsNotEmpty()
  q: string;

  @ApiPropertyOptional({
    description: "Número máximo de chunks a retornar",
    default: 5,
    minimum: 1,
    maximum: 20,
    example: 5,
  })
  @IsOptional()
  limite?: number;

  @ApiPropertyOptional({
    description: "Incluir chunks vizinhos (anterior e próximo) para cada resultado",
    default: true,
  })
  @IsOptional()
  incluirVizinhos?: boolean;
}
```

### No DTO de resposta

Criar DTOs específicos para resposta melhora a documentação e permite gerar
clientes tipados:

```typescript
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ProcessarArquivoResponseDto {
  @ApiProperty({ description: "UUID do arquivo criado/encontrado", example: "550e8400-e29b-41d4-a716-446655440000" })
  arquivoId: string;

  @ApiProperty({ description: "Hash SHA256 do conteúdo (hex)", example: "a1b2c3d4e5f6..." })
  hash: string;

  @ApiProperty({ description: "Quantidade de chunks gerados (0 se arquivo já existia)" })
  chunksGerados: number;

  @ApiProperty({ description: "Ação tomada", enum: ["processado", "pulado"] })
  acao: "processado" | "pulado";
}
```

E no controller:

```typescript
@ApiResponse({
  status: 201,
  description: "Arquivo processado",
  type: ProcessarArquivoResponseDto,  // ← gera o schema de resposta na spec
})
```

---

## Padrões por camada

### Regra geral: o que anotar e onde

| Camada | Decorator | Responsabilidade |
|--------|-----------|-----------------|
| **Controller** | `@ApiTags`, `@ApiOperation`, `@ApiResponse`, `@ApiParam`, `@ApiQuery` | Descrever o contrato HTTP: qual rota, o que recebe, o que devolve, que erros podem ocorrer |
| **DTO (entrada)** | `@ApiProperty` em cada campo | Descrever o schema do body/query: tipo, obrigatoriedade, exemplo, validações |
| **DTO (resposta)** | `@ApiProperty` em cada campo | Descrever o schema do response body — igual ao DTO de entrada, mas sem validação (class-validator) |
| **Entidade (opcional)** | `@ApiProperty` | Se o controller expõe entidades do banco diretamente (não recomendado — prefira DTOs de resposta) |

### O que NÃO anotar

- **Services**: Swagger é sobre contrato HTTP, não sobre lógica interna.
  Services não levam decorators Swagger.
- **Modules**: `@Module()` já faz seu trabalho. Swagger não se aplica.
- **PrismaService / Providers de infra**: não fazem parte do contrato da API.

### Checklist por endpoint novo

```
□ @ApiTags no controller (herdado do controller, não repete por método)
□ @ApiOperation({ summary }) em cada método
□ @ApiResponse({ status: 200, description }) para cada código de resposta possível
□ @ApiParam se tem path parameter (:id)
□ @ApiQuery se tem query parameters
□ @ApiProperty em cada campo do DTO de entrada (description + example)
□ @ApiProperty em cada campo do DTO de resposta (se existir)
□ @ApiPropertyOptional para campos não obrigatórios
```

---

## Fluxo de desenvolvimento com Swagger

### Dia a dia: o ciclo que o Swagger habilita

```
1. Você escreve um DTO com @ApiProperty e validações
2. Você escreve o controller com @ApiOperation e @ApiResponse
3. npm run start:dev
4. Abre http://localhost:3000/api
5. Encontra o endpoint na UI (organizado por tags)
6. Clica em "Try it out"
7. Preenche os campos (o Swagger UI mostra exemplos do @ApiProperty.example)
8. Clica "Execute"
9. Vê a resposta formatada (JSON com syntax highlight)
10. Se erro: o Swagger UI mostra o status code e o corpo do erro
11. Ajusta o código → hot reload → refresh no Swagger UI → testa de novo
```

**O que você NÃO precisa fazer**:
- Abrir Postman/Insomnia
- Montar JSON manualmente (arriscando erro de digitação)
- Lembrar qual era o formato do body daquele endpoint de 3 dias atrás
- Manter uma collection separada sincronizada com o código

### Testando edge cases

O Swagger UI não substitui testes automatizados, mas ajuda a testar casos
manualmente durante o desenvolvimento:

- Enviar body vazio → deve retornar 400 (validação)
- Enviar campo `tipo` inválido → deve retornar 400 (enum)
- Enviar hash duplicado → deve retornar 409 (idempotência)
- Enviar conteúdo gigante → deve retornar 201 (teste de performance)

---

## Boas práticas

### 1. `example` sempre

Todo `@ApiProperty` deve ter `example`. É o que aparece preenchido no Swagger
UI quando o usuário clica "Try it out". Um exemplo realista reduz o atrito de
quem está testando (inclusive você mesmo).

```typescript
// Ruim — o Swagger UI mostra campo vazio, usuário precisa adivinhar o formato
@ApiProperty({ description: "Conteúdo do arquivo" })

// Bom — o exemplo aparece preenchido, usuário clica Execute direto
@ApiProperty({
  description: "Conteúdo do arquivo",
  example: "# Guards\n\nUm guard é...",
})
```

### 2. `description` explica o "por que", não o "o que"

```typescript
// Ruim — repete o nome do campo
@ApiProperty({ description: "Nome do arquivo" })

// Bom — explica a função do campo e como ele é usado
@ApiProperty({
  description: "Identificador amigável do arquivo. Usado em logs e mensagens " +
    "de erro. Não precisa ser único — o hash SHA256 garante a unicidade real.",
})
```

### 3. Documente todos os códigos de resposta

Cada endpoint pode retornar múltiplos status codes. Documente **todos** que
fazem parte do contrato:

```typescript
@ApiResponse({ status: 201, description: "Criado com sucesso" })
@ApiResponse({ status: 400, description: "Dados inválidos" })
@ApiResponse({ status: 409, description: "Conflito — arquivo já existe" })
@ApiResponse({ status: 500, description: "Erro interno do servidor" })
```

### 4. Use `enum` em vez de string quando o campo tem valores fixos

```typescript
// No DTO
@ApiProperty({ enum: ["markdown", "typescript", "java"] })
tipo: string;

// No Swagger UI, isso vira um dropdown — usuário não digita, seleciona.
```

### 5. DTOs de resposta separados dos DTOs de entrada

Entrada e saída têm preocupações diferentes:
- Entrada: validação (`class-validator`), sanitização
- Saída: formatação, campos calculados, omissão de dados internos

Use DTOs separados. A tipagem extra é investimento, não custo.

### 6. `@ApiTags` um por domínio

Agrupe endpoints por domínio de negócio, não por tipo HTTP:

```typescript
// Bom — domínio claro
@ApiTags("Arquivos")    // tudo sobre ingestão de arquivos
@ApiTags("Contexto")    // tudo sobre busca e navegação

// Ruim — agrupamento técnico, não semântico
@ApiTags("POST")        // não faz sentido
@ApiTags("CRUD")        // genérico demais
```

### 7. Versão no `DocumentBuilder`

```typescript
.setVersion("0.1.0")  // semver: MAJOR.MINOR.PATCH
```

Quando a API quebrar compatibilidade (`1.0.0` → `2.0.0`), o número da versão
no Swagger UI é o primeiro alerta para quem consome.

---

## Solução de problemas comuns

### "O Swagger UI está em branco / não carrega"

**Causa mais comum**: esqueceu de chamar `SwaggerModule.setup()` no `main.ts`
ou o path está errado.

**Verifique**: `SwaggerModule.setup("api", app, document)` → acessar
`localhost:3000/api`.

### "O body da requisição não aparece no Swagger UI"

**Causa**: o DTO não está sendo usado como tipo do `@Body()`.

```typescript
// Errado — o NestJS não consegue inferir o tipo em runtime
async processar(@Body() dto: any) { ... }

// Certo — o tipo é uma classe decorada com @ApiProperty
async processar(@Body() dto: ProcessarArquivoDto) { ... }
```

### "O campo aparece como obrigatório mas eu quero opcional"

**Causa**: usou `@ApiProperty` em vez de `@ApiPropertyOptional`.

```typescript
@ApiPropertyOptional({ description: "..." })  // aparece como opcional no Swagger
@IsOptional()                                  // validação: permite undefined
campo?: string;
```

### "O enum não aparece como dropdown no Swagger UI"

**Causa**: usou `enum` como TypeScript enum em vez de array de strings, ou
esqueceu de definir o `enum` no `@ApiProperty`.

```typescript
// Errado — Swagger não entende TypeScript enums nativamente
enum TipoArquivo { MARKDOWN, TYPESCRIPT }
@ApiProperty({ enum: TipoArquivo })  // gera 0, 1, 2 em vez de "markdown", "typescript"

// Certo — use array de strings
@ApiProperty({ enum: ["markdown", "typescript", "java"] })
```

### "A resposta não mostra o schema no Swagger UI"

**Causa**: não definiu `type` no `@ApiResponse`.

```typescript
// Sem type — Swagger UI mostra "no schema"
@ApiResponse({ status: 201, description: "Criado" })

// Com type — Swagger UI mostra o schema completo
@ApiResponse({ status: 201, description: "Criado", type: ProcessarArquivoResponseDto })
```

### "Validação não funciona mesmo com @ApiProperty"

**Causa**: `@ApiProperty` **não valida** — ele só documenta. A validação vem do
`class-validator` (`@IsString`, `@IsNotEmpty`, etc.) + `ValidationPipe` global.

```typescript
// Documenta E valida
@ApiProperty({ description: "..." })
@IsString()
@IsNotEmpty()
nome: string;

// Só documenta (não valida — vai aceitar qualquer coisa)
@ApiProperty({ description: "..." })
nome: string;
```

---

## Referências

- [NestJS Swagger docs](https://docs.nestjs.com/openapi/introduction)
- [OpenAPI Specification 3.1](https://spec.openapis.org/oas/latest.html)
- [Swagger UI](https://swagger.io/tools/swagger-ui/)
