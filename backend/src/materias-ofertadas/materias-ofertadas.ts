import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';
import type { Response } from 'express';

// Sedes administradas por este sistema
const SEDES_VALIDAS = ['sede_umsa', 'sede_ucb'];

// Estados de matrícula que cuentan como "confirmadas" para calcular cupos
const ESTADOS_MATRICULA_CONFIRMADA = ['activa', 'completada'];

// =====================================================================
// DTOs
// =====================================================================
export class CreateOfertaDto {
  @IsString()
  @IsNotEmpty()
  codigo_materia!: string; // código ya existente en la tabla "materias" (ej. 'INF-266')

  @IsInt()
  @IsPositive()
  id_docente!: number;

  @IsInt()
  @IsPositive()
  id_periodo!: number;

  @IsInt()
  @IsPositive()
  cupo_maximo!: number;

  @IsOptional()
  @IsString()
  aula?: string;
}

// Solo se permite editar cupos y docente (según el criterio de aceptación)
export class UpdateOfertaDto {
  @IsOptional()
  @IsInt()
  @IsPositive()
  cupo_maximo?: number;

  @IsOptional()
  @IsInt()
  @IsPositive()
  id_docente?: number;
}

// =====================================================================
// SERVICIO SUPABASE
// =====================================================================
@Injectable()
class SupabaseService {
  private readonly client: SupabaseClient;

  constructor(private readonly configService: ConfigService) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL', '');
    const supabaseKey = this.configService.get<string>('SUPABASE_KEY', '');

    if (!supabaseUrl || !supabaseKey) {
      throw new Error(
        'Faltan las variables de entorno SUPABASE_URL o SUPABASE_KEY (revisa tu archivo .env)',
      );
    }

    this.client = createClient(supabaseUrl, supabaseKey);
  }

  getClient(): SupabaseClient {
    return this.client;
  }
}

// =====================================================================
// SERVICIO MATERIAS OFERTADAS (grupos)
// =====================================================================
@Injectable()
export class MateriasOfertadasService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private validarSede(sede: string) {
    if (!SEDES_VALIDAS.includes(sede)) {
      throw new BadRequestException(`Sede inválida: ${sede}`);
    }
  }

  private schema(sede: string) {
    this.validarSede(sede);
    return this.supabaseService.getClient().schema(sede);
  }

  // Resuelve el código de materia (ej. 'INF-266') al id_materia interno
  private async resolverIdMateria(
    sede: string,
    codigo_materia: string,
  ): Promise<number> {
    const { data, error } = await this.schema(sede)
      .from('materias')
      .select('id_materia')
      .eq('codigo', codigo_materia)
      .single();

    if (error || !data) {
      throw new NotFoundException(
        `No existe la materia con código '${codigo_materia}' en ${sede}`,
      );
    }
    return data.id_materia;
  }

  // Verifica que el periodo académico esté vigente (fecha actual dentro del rango)
  private async verificarPeriodoActivo(sede: string, id_periodo: number) {
    const { data, error } = await this.schema(sede)
      .from('periodos_academicos')
      .select('fecha_inicio, fecha_fin')
      .eq('id_periodo', id_periodo)
      .single();

    if (error || !data) {
      throw new NotFoundException(
        `Periodo académico ${id_periodo} no encontrado en ${sede}`,
      );
    }

    const hoy = new Date().toISOString().slice(0, 10);
    if (hoy < data.fecha_inicio || hoy > data.fecha_fin) {
      throw new BadRequestException(
        'No se puede editar: el periodo académico ya no está activo',
      );
    }
  }

  // Cuenta cuántas matrículas confirmadas (activa/completada) tiene un grupo
  private async contarMatriculasConfirmadas(
    sede: string,
    id_grupo: number,
  ): Promise<number> {
    const { count, error } = await this.schema(sede)
      .from('matriculas')
      .select('id_matricula', { count: 'exact', head: true })
      .eq('id_grupo', id_grupo)
      .in('estado', ESTADOS_MATRICULA_CONFIRMADA);

    if (error) throw new BadRequestException(error.message);
    return count ?? 0;
  }

  // --------- Registrar materia ofertada (POST) ---------
  async create(sede: string, dto: CreateOfertaDto) {
    const id_materia = await this.resolverIdMateria(sede, dto.codigo_materia);

    // Validar que no exista ya esa materia ofertada en ese mismo periodo
    // (código + sede + periodo duplicado), sin importar el docente.
    const { data: existente, error: errorBusqueda } = await this.schema(sede)
      .from('grupos')
      .select('id_grupo')
      .eq('id_materia', id_materia)
      .eq('id_periodo', dto.id_periodo)
      .maybeSingle();

    if (errorBusqueda) throw new BadRequestException(errorBusqueda.message);
    if (existente) {
      throw new ConflictException(
        'Esta materia ya está ofertada en ese periodo para esta sede',
      );
    }

    const { data, error } = await this.schema(sede)
      .from('grupos')
      .insert({
        id_materia,
        id_docente: dto.id_docente,
        id_periodo: dto.id_periodo,
        cupo_maximo: dto.cupo_maximo,
        aula: dto.aula,
      })
      .select('*, materias(codigo, nombre), docentes(nombre, apellido)')
      .single();

    if (error) throw new BadRequestException(error.message);
    return { ...data, cupos_disponibles: dto.cupo_maximo };
  }

  // --------- Listar materias ofertadas, filtrando por periodo (GET) ---------
  async findAll(sede: string, id_periodo?: number) {
    let query = this.schema(sede)
      .from('grupos')
      .select('*, materias(codigo, nombre), docentes(nombre, apellido)');

    if (id_periodo) {
      query = query.eq('id_periodo', id_periodo);
    }

    const { data, error } = await query.order('id_grupo', { ascending: true });
    if (error) throw new BadRequestException(error.message);

    // Se calculan los cupos disponibles de cada grupo
    const conCupos = await Promise.all(
      (data ?? []).map(async (grupo: any) => {
        const confirmadas = await this.contarMatriculasConfirmadas(
          sede,
          grupo.id_grupo,
        );
        return { ...grupo, cupos_disponibles: grupo.cupo_maximo - confirmadas };
      }),
    );

    return conCupos;
  }

  // --------- Consultar una materia ofertada por ID (GET) ---------
  async findOne(sede: string, id_grupo: number) {
    const { data, error } = await this.schema(sede)
      .from('grupos')
      .select('*, materias(codigo, nombre), docentes(nombre, apellido)')
      .eq('id_grupo', id_grupo)
      .single();

    if (error || !data) {
      throw new NotFoundException(
        `Materia ofertada ${id_grupo} no encontrada en ${sede}`,
      );
    }

    const confirmadas = await this.contarMatriculasConfirmadas(sede, id_grupo);
    return { ...data, cupos_disponibles: data.cupo_maximo - confirmadas };
  }

  // --------- Editar cupos y/o docente (PATCH), solo si el periodo sigue activo ---------
  async update(sede: string, id_grupo: number, dto: UpdateOfertaDto) {
    const grupoActual = await this.findOne(sede, id_grupo);
    await this.verificarPeriodoActivo(sede, grupoActual.id_periodo);

    const cambios: Record<string, number> = {};
    if (dto.cupo_maximo !== undefined) cambios.cupo_maximo = dto.cupo_maximo;
    if (dto.id_docente !== undefined) cambios.id_docente = dto.id_docente;

    const { data, error } = await this.schema(sede)
      .from('grupos')
      .update(cambios)
      .eq('id_grupo', id_grupo)
      .select('*, materias(codigo, nombre), docentes(nombre, apellido)')
      .single();

    if (error) throw new BadRequestException(error.message);

    const confirmadas = await this.contarMatriculasConfirmadas(sede, id_grupo);
    return { ...data, cupos_disponibles: data.cupo_maximo - confirmadas };
  }

  // --------- Dar de baja (DELETE), solo si NO tiene matrículas confirmadas ---------
  async remove(sede: string, id_grupo: number) {
    await this.findOne(sede, id_grupo); // valida que exista

    const confirmadas = await this.contarMatriculasConfirmadas(sede, id_grupo);
    if (confirmadas > 0) {
      throw new ConflictException(
        'No se puede dar de baja: la materia ofertada tiene matrículas confirmadas',
      );
    }

    const { error } = await this.schema(sede)
      .from('grupos')
      .delete()
      .eq('id_grupo', id_grupo);
    if (error) throw new BadRequestException(error.message);

    return { mensaje: 'Materia ofertada dada de baja correctamente' };
  }
}

// =====================================================================
// CONTROLLER
// =====================================================================
@Controller('materias-ofertadas')
export class MateriasOfertadasController {
  constructor(private readonly service: MateriasOfertadasService) {}

  // POST /materias-ofertadas/sede_umsa
  @Post(':sede')
  create(@Param('sede') sede: string, @Body() dto: CreateOfertaDto) {
    return this.service.create(sede, dto);
  }

  // GET /materias-ofertadas/sede_umsa?periodo=1
  @Get(':sede')
  findAll(@Param('sede') sede: string, @Query('periodo') periodo?: string) {
    const idPeriodo = periodo ? parseInt(periodo, 10) : undefined;
    return this.service.findAll(sede, idPeriodo);
  }

  // GET /materias-ofertadas/sede_umsa/3
  @Get(':sede/:id')
  findOne(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(sede, id);
  }

  // PATCH /materias-ofertadas/sede_umsa/3
  @Patch(':sede/:id')
  update(
    @Param('sede') sede: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOfertaDto,
  ) {
    return this.service.update(sede, id, dto);
  }

  // DELETE /materias-ofertadas/sede_umsa/3
  @Delete(':sede/:id')
  remove(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(sede, id);
  }

  // ---------- Vista HTML (tabla visual en el navegador) ----------
  // GET /materias-ofertadas/sede_umsa/vista/html?periodo=1
  @Get(':sede/vista/html')
  async vistaHtml(
    @Param('sede') sede: string,
    @Query('periodo') periodo: string | undefined,
    @Res() res: Response,
  ) {
    const idPeriodo = periodo ? parseInt(periodo, 10) : undefined;
    const ofertas = await this.service.findAll(sede, idPeriodo);

    const filas = ofertas
      .map((g: any) => {
        const porcentaje = g.cupos_disponibles / g.cupo_maximo;
        const claseCupo =
          g.cupos_disponibles <= 0
            ? 'badge-lleno'
            : porcentaje <= 0.2
              ? 'badge-pocos'
              : 'badge-disponible';
        const etiquetaCupo =
          g.cupos_disponibles <= 0
            ? 'Sin cupos'
            : `${g.cupos_disponibles} libres`;

        return `
        <tr>
          <td>${g.id_grupo}</td>
          <td><span class="codigo">${g.materias?.codigo ?? '-'}</span></td>
          <td>${g.materias?.nombre ?? '-'}</td>
          <td>${g.docentes?.nombre ?? ''} ${g.docentes?.apellido ?? ''}</td>
          <td>${g.aula ?? '-'}</td>
          <td>${g.cupo_maximo}</td>
          <td><span class="badge ${claseCupo}">${etiquetaCupo}</span></td>
        </tr>`;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Materias ofertadas - ${sede}</title>
          <style>
            * { box-sizing: border-box; }
            body {
              font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
              margin: 0;
              padding: 2.5rem;
              background: linear-gradient(135deg, #eef2f7 0%, #e2e8f0 100%);
              min-height: 100vh;
              color: #1e293b;
            }
            .contenedor {
              max-width: 1200px;
              margin: 0 auto;
              background: #fff;
              border-radius: 16px;
              box-shadow: 0 10px 30px rgba(0,0,0,0.08);
              overflow: hidden;
            }
            .encabezado {
              background: linear-gradient(135deg, #4c1d95 0%, #6d28d9 100%);
              color: #fff;
              padding: 2rem 2.5rem;
            }
            .encabezado h1 {
              margin: 0;
              font-size: 1.6rem;
              font-weight: 600;
            }
            .encabezado p {
              margin: 0.4rem 0 0;
              opacity: 0.85;
              font-size: 0.9rem;
              letter-spacing: 0.02em;
              text-transform: uppercase;
            }
            .cuerpo { padding: 1.5rem 2.5rem 2.5rem; }
            table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
            thead th {
              text-align: left;
              padding: 12px 16px;
              color: #64748b;
              font-weight: 600;
              font-size: 0.75rem;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              border-bottom: 2px solid #e2e8f0;
            }
            tbody td {
              padding: 14px 16px;
              border-bottom: 1px solid #eef1f5;
            }
            tbody tr:hover { background: #f8fafc; }
            .codigo {
              font-family: 'Courier New', monospace;
              background: #f1f5f9;
              padding: 3px 8px;
              border-radius: 6px;
              font-size: 0.85rem;
              color: #475569;
            }
            .badge {
              display: inline-block;
              padding: 4px 12px;
              border-radius: 999px;
              font-size: 0.78rem;
              font-weight: 600;
              white-space: nowrap;
            }
            .badge-disponible { background: #dcfce7; color: #15803d; }
            .badge-pocos { background: #fef3c7; color: #b45309; }
            .badge-lleno { background: #fee2e2; color: #b91c1c; }
            .vacio {
              padding: 3rem;
              text-align: center;
              color: #94a3b8;
              font-style: italic;
            }
          </style>
        </head>
        <body>
          <div class="contenedor">
            <div class="encabezado">
              <h1>📚 Materias ofertadas</h1>
              <p>${sede}${idPeriodo ? ` · periodo #${idPeriodo}` : ''}</p>
            </div>
            <div class="cuerpo">
              ${
                ofertas.length === 0
                  ? '<div class="vacio">No hay materias ofertadas para este filtro todavía.</div>'
                  : `<table>
                      <thead>
                        <tr>
                          <th>ID</th><th>Código</th><th>Materia</th><th>Docente</th>
                          <th>Aula</th><th>Cupos totales</th><th>Disponibilidad</th>
                        </tr>
                      </thead>
                      <tbody>${filas}</tbody>
                    </table>`
              }
            </div>
          </div>
        </body>
      </html>
    `;

    res.type('html').send(html);
  }
}

// =====================================================================
// MÓDULO
// =====================================================================
@Module({
  imports: [ConfigModule],
  controllers: [MateriasOfertadasController],
  providers: [SupabaseService, MateriasOfertadasService],
  exports: [MateriasOfertadasService],
})
export class MateriasOfertadasModule {}
