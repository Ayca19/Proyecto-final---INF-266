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
// HELPERS DE VISTA (HTML compartido: layout, estilos, escape)
// =====================================================================

// Evita inyección de HTML al imprimir valores del docente en la página
function escapeHtml(valor: unknown): string {
  const str = valor === null || valor === undefined ? '' : String(valor);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ESTILOS = `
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
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .encabezado h1 { margin: 0; font-size: 1.6rem; font-weight: 600; }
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
  tbody td { padding: 14px 16px; border-bottom: 1px solid #eef1f5; }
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
  .vacio { padding: 3rem; text-align: center; color: #94a3b8; font-style: italic; }
  .btn {
    display: inline-block;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 0.85rem;
    font-weight: 600;
    text-decoration: none;
    border: none;
    cursor: pointer;
  }
  .btn-primario { background: #2563eb; color: #fff; }
  .btn-primario:hover { background: #1d4ed8; }
  .btn-editar { background: #fef3c7; color: #92400e; }
  .btn-editar:hover { background: #fde68a; }
  .btn-eliminar { background: #fee2e2; color: #b91c1c; }
  .btn-eliminar:hover { background: #fecaca; }
  .btn-cancelar { background: #e2e8f0; color: #334155; }
  .btn-cancelar:hover { background: #cbd5e1; }
  .acciones { display: flex; gap: 8px; }
  form.formulario {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: 480px;
  }
  .campo { display: flex; flex-direction: column; gap: 6px; }
  .campo label { font-size: 0.8rem; font-weight: 600; color: #475569; }
  .campo input[type="text"],
  .campo input[type="email"] {
    padding: 10px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 0.95rem;
  }
  .campo-check { flex-direction: row; align-items: center; gap: 8px; }
  .form-acciones { display: flex; gap: 10px; margin-top: 0.5rem; }
  .error-msg {
    background: #fee2e2;
    color: #b91c1c;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.85rem;
    display: none;
  }
`;

function layout(
  titulo: string,
  sede: string,
  contenidoBody: string,
  scriptExtra = '',
): string {
  return `
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHtml(titulo)} - ${escapeHtml(sede)}</title>
        <style>${ESTILOS}</style>
      </head>
      <body>
        <div class="contenedor">
          ${contenidoBody}
        </div>
        <script>${scriptExtra}</script>
      </body>
    </html>
  `;
}

// =====================================================================
// CONTROLLER (define las rutas HTTP)
// =====================================================================
@Controller('docentes')
export class DocentesController {
  constructor(private readonly docentesService: DocentesService) {}

  // ---------------- API REST (JSON) ----------------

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

  // ---------------- VISTAS HTML (CRUD visual con botones) ----------------

  // GET /docentes/sede_umsa/vista/html  -> listado con botones Agregar/Editar/Eliminar
  @Get(':sede/vista/html')
  async vistaHtml(@Param('sede') sede: string, @Res() res: Response) {
    const docentes = await this.docentesService.findAll(sede);

    const filas = docentes
      .map(
        (d: any) => `
        <tr>
          <td>${d.id_docente}</td>
          <td>${escapeHtml(d.nombre)}</td>
          <td>${escapeHtml(d.apellido)}</td>
          <td>${escapeHtml(d.ci)}</td>
          <td>${escapeHtml(d.email)}</td>
          <td>${escapeHtml(d.especialidad ?? '-')}</td>
          <td>${
            d.activo
              ? '<span class="badge badge-activo">Activo</span>'
              : '<span class="badge badge-baja">Dado de baja</span>'
          }</td>
          <td class="acciones">
            <a class="btn btn-editar" href="/docentes/${sede}/vista/editar/${d.id_docente}">Editar</a>
            <button class="btn btn-eliminar" onclick="eliminarDocente(${d.id_docente})">Eliminar</button>
          </td>
        </tr>`,
      )
      .join('');

    const body = `
      <div class="encabezado">
        <div>
          <h1>👨‍🏫 Planta docente</h1>
          <p>${escapeHtml(sede)}</p>
        </div>
        <a class="btn btn-primario" href="/docentes/${sede}/vista/nuevo">+ Agregar docente</a>
      </div>
      <div class="cuerpo">
        ${
          docentes.length === 0
            ? '<div class="vacio">No hay docentes registrados en esta sede todavía.</div>'
            : `<table>
                <thead>
                  <tr>
                    <th>ID</th><th>Nombre</th><th>Apellido</th><th>CI</th>
                    <th>Email</th><th>Especialidad</th><th>Estado</th><th>Acciones</th>
                  </tr>
                </thead>
                <tbody>${filas}</tbody>
              </table>`
        }
      </div>
    `;

    const script = `
      async function eliminarDocente(id) {
        if (!confirm('¿Dar de baja a este docente? (baja lógica, no se borra el histórico)')) return;
        const resp = await fetch('/docentes/${sede}/' + id, { method: 'DELETE' });
        if (resp.ok) {
          location.reload();
        } else {
          const data = await resp.json().catch(() => ({}));
          alert('Error al eliminar: ' + (data.message || resp.statusText));
        }
      }
    `;

    res.type('html').send(layout('Docentes', sede, body, script));
  }

  // GET /docentes/sede_umsa/vista/nuevo  -> formulario para agregar
  @Get(':sede/vista/nuevo')
  async vistaNuevo(@Param('sede') sede: string, @Res() res: Response) {
    const body = `
      <div class="encabezado">
        <div>
          <h1>➕ Agregar docente</h1>
          <p>${escapeHtml(sede)}</p>
        </div>
      </div>
      <div class="cuerpo">
        <div id="error" class="error-msg"></div>
        <form class="formulario" id="formNuevo">
          <div class="campo">
            <label for="nombre">Nombre</label>
            <input type="text" id="nombre" name="nombre" required />
          </div>
          <div class="campo">
            <label for="apellido">Apellido</label>
            <input type="text" id="apellido" name="apellido" required />
          </div>
          <div class="campo">
            <label for="ci">CI</label>
            <input type="text" id="ci" name="ci" required />
          </div>
          <div class="campo">
            <label for="email">Email</label>
            <input type="email" id="email" name="email" required />
          </div>
          <div class="campo">
            <label for="especialidad">Especialidad</label>
            <input type="text" id="especialidad" name="especialidad" />
          </div>
          <div class="campo campo-check">
            <input type="checkbox" id="activo" name="activo" checked />
            <label for="activo">Activo</label>
          </div>
          <div class="form-acciones">
            <button type="submit" class="btn btn-primario">Guardar</button>
            <a class="btn btn-cancelar" href="/docentes/${sede}/vista/html">Cancelar</a>
          </div>
        </form>
      </div>
    `;

    const script = `
      document.getElementById('formNuevo').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorDiv = document.getElementById('error');
        errorDiv.style.display = 'none';
        const dto = {
          nombre: document.getElementById('nombre').value,
          apellido: document.getElementById('apellido').value,
          ci: document.getElementById('ci').value,
          email: document.getElementById('email').value,
          especialidad: document.getElementById('especialidad').value || undefined,
          activo: document.getElementById('activo').checked,
        };
        const resp = await fetch('/docentes/${sede}', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dto),
        });
        if (resp.ok) {
          window.location.href = '/docentes/${sede}/vista/html';
        } else {
          const data = await resp.json().catch(() => ({}));
          errorDiv.textContent = data.message || 'Error al guardar el docente';
          errorDiv.style.display = 'block';
        }
      });
    `;

    res.type('html').send(layout('Agregar docente', sede, body, script));
  }

  // GET /docentes/sede_umsa/vista/editar/5  -> formulario para editar (precargado)
  @Get(':sede/vista/editar/:id')
  async vistaEditar(
    @Param('sede') sede: string,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const docente: any = await this.docentesService.findOne(sede, id);

    const body = `
      <div class="encabezado">
        <div>
          <h1>✏️ Editar docente</h1>
          <p>${escapeHtml(sede)} · ID ${docente.id_docente}</p>
        </div>
      </div>
      <div class="cuerpo">
        <div id="error" class="error-msg"></div>
        <form class="formulario" id="formEditar">
          <div class="campo">
            <label for="nombre">Nombre</label>
            <input type="text" id="nombre" name="nombre" value="${escapeHtml(docente.nombre)}" required />
          </div>
          <div class="campo">
            <label for="apellido">Apellido</label>
            <input type="text" id="apellido" name="apellido" value="${escapeHtml(docente.apellido)}" required />
          </div>
          <div class="campo">
            <label for="ci">CI</label>
            <input type="text" id="ci" name="ci" value="${escapeHtml(docente.ci)}" required />
          </div>
          <div class="campo">
            <label for="email">Email</label>
            <input type="email" id="email" name="email" value="${escapeHtml(docente.email)}" required />
          </div>
          <div class="campo">
            <label for="especialidad">Especialidad</label>
            <input type="text" id="especialidad" name="especialidad" value="${escapeHtml(docente.especialidad ?? '')}" />
          </div>
          <div class="campo campo-check">
            <input type="checkbox" id="activo" name="activo" ${docente.activo ? 'checked' : ''} />
            <label for="activo">Activo</label>
          </div>
          <div class="form-acciones">
            <button type="submit" class="btn btn-primario">Guardar cambios</button>
            <a class="btn btn-cancelar" href="/docentes/${sede}/vista/html">Cancelar</a>
          </div>
        </form>
      </div>
    `;

    const script = `
      document.getElementById('formEditar').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorDiv = document.getElementById('error');
        errorDiv.style.display = 'none';
        const dto = {
          nombre: document.getElementById('nombre').value,
          apellido: document.getElementById('apellido').value,
          ci: document.getElementById('ci').value,
          email: document.getElementById('email').value,
          especialidad: document.getElementById('especialidad').value || undefined,
          activo: document.getElementById('activo').checked,
        };
        const resp = await fetch('/docentes/${sede}/${id}', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dto),
        });
        if (resp.ok) {
          window.location.href = '/docentes/${sede}/vista/html';
        } else {
          const data = await resp.json().catch(() => ({}));
          errorDiv.textContent = data.message || 'Error al actualizar el docente';
          errorDiv.style.display = 'block';
        }
      });
    `;

    res.type('html').send(layout('Editar docente', sede, body, script));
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
