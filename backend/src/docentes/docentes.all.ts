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
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import type { Response } from 'express';

// =====================================================================
// 0. CLIENTE SUPABASE (normalmente en su propio módulo, aquí todo junto)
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
// 1. DTOs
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

export class UpdateDocenteDto extends PartialType(CreateDocenteDto) {}

// Sedes administradas por este sistema (coincide con db_identificador
// en global.universidades: 'sede_umsa', 'sede_ucb')
const SEDES_VALIDAS = ['sede_umsa', 'sede_ucb'];

// =====================================================================
// 2. SERVICIO
// =====================================================================
@Injectable()
export class DocentesService {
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

  async create(sede: string, dto: CreateDocenteDto) {
    const { data, error } = await this.schema(sede)
      .from('docentes')
      .insert(dto)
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

  async findAll(sede: string, soloActivos = false) {
    let query = this.schema(sede).from('docentes').select('*');
    if (soloActivos) {
      query = query.eq('activo', true);
    }
    const { data, error } = await query.order('apellido', { ascending: true });

    if (error) throw new BadRequestException(error.message);
    return data;
  }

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

  async update(sede: string, id: number, dto: UpdateDocenteDto) {
    await this.findOne(sede, id);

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

  async remove(sede: string, id: number) {
    await this.findOne(sede, id);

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
// 3. CONTROLLER (incluye endpoints JSON + una vista HTML simple)
// =====================================================================
@Controller('docentes')
export class DocentesController {
  constructor(private readonly docentesService: DocentesService) {}

  // ---------- Endpoints JSON (API normal) ----------
  @Post(':sede')
  create(@Param('sede') sede: string, @Body() dto: CreateDocenteDto) {
    return this.docentesService.create(sede, dto);
  }

  @Get(':sede')
  findAll(@Param('sede') sede: string, @Query('activos') activos?: string) {
    return this.docentesService.findAll(sede, activos === 'true');
  }

  @Get(':sede/:id')
  findOne(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.docentesService.findOne(sede, id);
  }

  @Patch(':sede/:id')
  update(
    @Param('sede') sede: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDocenteDto,
  ) {
    return this.docentesService.update(sede, id, dto);
  }

  @Delete(':sede/:id')
  remove(@Param('sede') sede: string, @Param('id', ParseIntPipe) id: number) {
    return this.docentesService.remove(sede, id);
  }

  // ---------- Vista HTML (parte visual, sin frontend aparte) ----------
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
          <td>${d.activo ? '✅ Activo' : '❌ Dado de baja'}</td>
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
            body { font-family: Arial, sans-serif; margin: 2rem; background: #f5f5f5; }
            h1 { color: #2c3e50; }
            table { width: 100%; border-collapse: collapse; background: #fff; }
            th, td { padding: 10px 14px; border: 1px solid #ddd; text-align: left; }
            th { background: #2c3e50; color: #fff; }
            tr:nth-child(even) { background: #f9f9f9; }
          </style>
        </head>
        <body>
          <h1>Planta docente - ${sede}</h1>
          <table>
            <thead>
              <tr>
                <th>ID</th><th>Nombre</th><th>Apellido</th><th>CI</th>
                <th>Email</th><th>Especialidad</th><th>Estado</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>
        </body>
      </html>
    `;

    res.type('html').send(html);
  }
}

// =====================================================================
// 4. MÓDULO
// =====================================================================
@Module({
  imports: [ConfigModule],
  controllers: [DocentesController],
  providers: [SupabaseService, DocentesService],
  exports: [DocentesService],
})
export class DocentesModule {}
