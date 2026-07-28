import { schemaClient } from './supabase-admin';
import { esRolGlobal } from './roles';
import type { Sede } from './types';

export interface RegistroInput {
  email: string;
  passwordHash: string;
  rolNombre: string;
  sede?: Sede;
  nombre?: string;
  apellido?: string;
  ci?: string;
  fechaNacimiento?: string; // 'YYYY-MM-DD'
  especialidad?: string;
}

export interface RegistroResultado {
  id_usuario: number;
  rol: string;
  sede: Sede;
}

export class EmailDuplicadoError extends Error {}
export class RolInvalidoError extends Error {}
export class SedeRequeridaError extends Error {}

export async function registrarUsuarioTransaccional(input: RegistroInput): Promise<RegistroResultado> {
  const { email, passwordHash, rolNombre, sede, nombre, apellido, ci, fechaNacimiento, especialidad } = input;

  const global = esRolGlobal(rolNombre);
  if (!global && !sede) {
    throw new SedeRequeridaError(`El rol '${rolNombre}' requiere indicar la sede`);
  }

  if (global) {
    const { data, error } = await schemaClient('global').rpc('registrar_usuario_global', {
      p_email: email,
      p_password_hash: passwordHash,
      p_rol_nombre: rolNombre,
      p_nombre: nombre ?? null,
      p_apellido: apellido ?? null,
    });
    manejarErrorRpc(error);
    const row = data?.[0];
    return { id_usuario: row.id_usuario, rol: row.rol, sede: 'global' };
  }

  const { data, error } = await schemaClient(sede as string).rpc('registrar_usuario', {
    p_email: email,
    p_password_hash: passwordHash,
    p_rol_nombre: rolNombre,
    p_nombre: nombre ?? null,
    p_apellido: apellido ?? null,
    p_ci: ci ?? null,
    p_fecha_nacimiento: fechaNacimiento ?? null,
    p_especialidad: especialidad ?? null,
  });
  manejarErrorRpc(error);
  const row = data?.[0];
  return { id_usuario: row.id_usuario, rol: row.rol, sede: sede as string };
}

function manejarErrorRpc(error: { message: string } | null) {
  if (!error) return;
  if (error.message.includes('EMAIL_DUPLICADO')) {
    throw new EmailDuplicadoError('Ya existe un usuario registrado con ese email en esa sede');
  }
  if (error.message.includes('ROL_INVALIDO')) {
    throw new RolInvalidoError('El rol indicado no existe para esa sede');
  }
  throw error;
}