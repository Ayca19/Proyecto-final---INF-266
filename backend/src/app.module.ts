import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DocentesModule } from './docentes/docentes-listado';
import { MateriasOfertadasModule } from './materias-ofertadas/materias-ofertadas';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DocentesModule,
    MateriasOfertadasModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}