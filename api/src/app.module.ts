import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "./prisma/prisma.module";

// Módulo raiz: configuração global + módulos de feature.
// ConfigModule.forRoot({ isGlobal: true }): carrega .env e disponibiliza ConfigService
// para toda a aplicação. isGlobal = não precisa importar em cada módulo filho.
// PrismaModule: @Global, então também disponível sem imports repetidos.
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
