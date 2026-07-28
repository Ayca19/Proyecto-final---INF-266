import { schemaClient } from './supabase-admin';
import type { RegisterInput, Sede } from './types';

export interface StoredUser {
  id_usuario: number;
  email: string;
  password_hash: string;
  rol: string;
  sede: Sede;
}

export async function findUserByEmail(sede: Sede, email: string): Promise<StoredUser | null> {
  if (sede === 'global') {
    const { data, error } = await schemaClient('global')
      .from('usuarios_globales')
      .select('id_usuario, email, password_hash, activo, roles_globales(nombre)')
      .eq('email', email)
      .eq('activo', true)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return {
      id_usuario: data.id_usuario,
      email: data.email,
      password_hash: data.password_hash,
      // @ts-expect-error -- relación embebida, forma de retorno de supabase-js
      rol: data.roles_globales?.nombre ?? 'Desconocido',
      sede: 'global',
    };
  }

  const { data, error } = await schemaClient(sede)
    .from('usuarios')
    .select('id_usuario, email, password_hash, activo, roles(nombre)')
    .eq('email', email)
    .eq('activo', true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id_usuario: data.id_usuario,
    email: data.email,
    password_hash: data.password_hash,
    // @ts-expect-error -- relación embebida, forma de retorno de supabase-js
    rol: data.roles?.nombre ?? 'Desconocido',
    sede,
  };
}
