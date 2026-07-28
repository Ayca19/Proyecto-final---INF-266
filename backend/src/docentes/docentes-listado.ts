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
import { PartialType } from '@nestjs/mapped-types';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';

// Sedes administradas por este sistema (coincide con db_identificador
// en global.universidades: 'sede_umsa', 'sede_ucb')
const SEDES_VALIDAS = ['sede_umsa', 'sede_ucb'];

// =====================================================================
// DTOs (definen qué datos se aceptan al crear/editar un docente)
// =====================================================================
export class CreateDocenteDto {
  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  apellido!: string;

  @IsString()
  @IsNotEmpty()
  ci!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  especialidad?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

// UpdateDocenteDto = igual que CreateDocenteDto pero con todos los
// campos opcionales (para poder editar solo el campo que se necesite)
export class UpdateDocenteDto extends PartialType(CreateDocenteDto) {}

// =====================================================================
// SERVICIO SUPABASE (maneja la conexión al cliente)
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
// SERVICIO DOCENTES (toda la lógica de negocio del CRUD)
// =====================================================================
@Injectable()
export class DocentesService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private validarSede(sede: string) {
    if (!SEDES_VALIDAS.includes(sede)) {
      throw new BadRequestException(`Sede inválida: ${sede}`);
    }
  }

  // Devuelve el query builder de Supabase ya apuntando al esquema
  // correcto de la sede (sede_umsa, sede_ucb, etc.)
  private schema(sede: string) {
    this.validarSede(sede);
    return this.supabaseService.getClient().schema(sede);
  }

  // --------- Registrar docente (POST) ---------
  async create(sede: string, dto: CreateDocenteDto) {
    const { data, error } = await this.schema(sede)
      .from('docentes')
      .insert(dto)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        // Código de Postgres para violación de UNIQUE (ci o email repetido)
        throw new ConflictException('CI o email ya registrado en esta sede');
      }
      throw new BadRequestException(error.message);
    }
    return data;
  }

  // --------- Listar docentes (GET) ---------
  async findAll(sede: string, soloActivos = false) {
    let query = this.schema(sede).from('docentes').select('*');
    if (soloActivos) {
      query = query.eq('activo', true);
    }
    const { data, error } = await query.order('apellido', { ascending: true });

    if (error) throw new BadRequestException(error.message);
    return data;
  }

  // --------- Consultar un docente por ID (GET) ---------
  async findOne(sede: string, id: number) {
    const { data, error } = await this.schema(sede)
      .from('docentes')
      .select('*')
      .eq('id_docente', id)
      .single();

    if (error || !data) {
      throw new NotFoundException(`Docente ${id} no encontrado en ${sede}`);
    }
    return data;
  }

  // --------- Editar docente (PATCH) ---------
  async update(sede: string, id: number, dto: UpdateDocenteDto) {
    await this.findOne(sede, id); // lanza 404 si no existe

    const { data, error } = await this.schema(sede)
      .from('docentes')
      .update(dto)
      .eq('id_docente', id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new ConflictException('CI o email ya registrado en esta sede');
      }
      throw new BadRequestException(error.message);
    }
    return data;
  }

  // --------- Dar de baja (DELETE = soft delete, activo=false) ---------
  // No se borra físicamente porque el docente puede estar referenciado
  // en la tabla "grupos" (materias que dictó); se conserva el histórico.
  async remove(sede: string, id: number) {
    await this.findOne(sede, id); // lanza 404 si no existe

    const { data, error } = await this.schema(sede)
      .from('docentes')
      .update({ activo: false })
      .eq('id_docente', id)
      .select()
      .single();

    if (error) throw new BadRequestException(error.message);
    return data;
  }
}

// =====================================================================
// CONTROLLER (define las rutas HTTP)
// =====================================================================
@Controller('docentes')
export class DocentesController {
  constructor(private readonly docentesService: DocentesService) {}

  // POST /docentes/sede_umsa
  @Post(':sede')
  create(@Param('sede') sede: string, @Body() dto: CreateDocenteDto) {
    return this.docentesService.create(sede, dto);
  }

  // GET /docentes/sede_umsa?activos=true
  @Get(':sede')
  findAll(@Param('sede') sede: string, @Query('activos') activos?: string) {
    return this.docentesService.findAll(sede, activos === 'true');
  }

  // GET /docentes/sede_umsa/5
  @Get(':sede/:id')
  findOne(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.docentesService.findOne(sede, id);
  }

  // PATCH /docentes/sede_umsa/5
  @Patch(':sede/:id')
  update(
    @Param('sede') sede: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDocenteDto,
  ) {
    return this.docentesService.update(sede, id, dto);
  }

  // DELETE /docentes/sede_umsa/5  (baja lógica, activo=false)
  @Delete(':sede/:id')
  remove(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.docentesService.remove(sede, id);
  }

  // ---------- Vista HTML (tabla visual en el navegador) ----------
  // GET /docentes/sede_umsa/vista/html
  @Get(':sede/vista/html')
  async vistaHtml(@Param('sede') sede: string, @Res() res: Response) {
    const docentes = await this.docentesService.findAll(sede);

    const filas = docentes
      .map(
        (d: any) => `
        <tr>
          <td>${d.id_docente}</td>
          <td>${d.nombre}</td>
          <td>${d.apellido}</td>
          <td>${d.ci}</td>
          <td>${d.email}</td>
          <td>${d.especialidad ?? '-'}</td>
          <td>${
            d.activo
              ? '<span class="badge badge-activo">Activo</span>'
              : '<span class="badge badge-baja">Dado de baja</span>'
          }</td>
        </tr>`,
      )
      .join('');

    const html = `
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Docentes - ${sede}</title>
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
              max-width: 1100px;
              margin: 0 auto;
              background: #fff;
              border-radius: 16px;
              box-shadow: 0 10px 30px rgba(0,0,0,0.08);
              overflow: hidden;
            }
            .encabezado {
              background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%);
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
            .badge {
              display: inline-block;
              padding: 4px 12px;
              border-radius: 999px;
              font-size: 0.78rem;
              font-weight: 600;
            }
            .badge-activo { background: #dcfce7; color: #15803d; }
            .badge-baja { background: #fee2e2; color: #b91c1c; }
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
              <h1>👨‍🏫 Planta docente</h1>
              <p>${sede}</p>
            </div>
            <div class="cuerpo">
              ${
                docentes.length === 0
                  ? '<div class="vacio">No hay docentes registrados en esta sede todavía.</div>'
                  : `<table>
                      <thead>
                        <tr>
                          <th>ID</th><th>Nombre</th><th>Apellido</th><th>CI</th>
                          <th>Email</th><th>Especialidad</th><th>Estado</th>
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
  controllers: [DocentesController],
  providers: [SupabaseService, DocentesService],
  exports: [DocentesService],
})
export class DocentesModule {}