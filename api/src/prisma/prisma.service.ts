import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

// Wrapper do PrismaClient para injeção de dependência no NestJS.
// Via @Injectable, o NestJS gerencia a instância (singleton).
// OnModuleInit/OnModuleDestroy: hooks de ciclo de vida — conecta/desconecta
// automaticamente quando a aplicação inicia e para.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    const databaseUrl = config.getOrThrow<string>("DATABASE_URL");

    // Adapter SQLite: better-sqlite3 é síncrono (mais rápido que async no SQLite).
    // Para trocar de banco, basta trocar o adapter aqui — o resto do código não muda.
    // Isso é DIP (Inversão de Dependência): serviços dependem de PrismaClient, não do driver.
    const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
