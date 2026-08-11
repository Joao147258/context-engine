import { Module, Global } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

// @Global: disponibiliza PrismaService para TODOS os módulos automaticamente.
// Sem isso, cada módulo que usar banco precisaria importar PrismaModule manualmente.
// O decorator resolve o acoplamento de imports — padrão do NestJS para serviços globais
// (equivalente ao Singleton pattern do GoF, mas gerenciado pelo container de DI).
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
