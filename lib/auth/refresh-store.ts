import { randomUUID } from 'crypto';
import { schemaClient } from './supabase-admin';
import type { JwtPayload } from './types';

const TABLE = 'refresh_tokens';

export async function registerRefreshToken(payload: Omit<JwtPayload, 'jti'>, expiresInSeconds: number) {
  const jti = randomUUID();
  const expires_at = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

  const { error } = await schemaClient('auth_service').from(TABLE).insert({
    jti,
    id_usuario: payload.sub,
    sede: payload.sede,
    rol: payload.rol,
    email: payload.email,
    expires_at,
  });
  if (error) throw error;

  return jti;
}

export async function isRefreshTokenActive(jti: string): Promise<boolean> {
  const { data, error } = await schemaClient('auth_service')
    .from(TABLE)
    .select('revoked, expires_at')
    .eq('jti', jti)
    .maybeSingle();

  if (error) throw error;
  if (!data) return false;
  if (data.revoked) return false;
  if (new Date(data.expires_at).getTime() < Date.now()) return false;

  return true;
}

export async function revokeRefreshToken(jti: string) {
  const { error } = await schemaClient('auth_service')
    .from(TABLE)
    .update({ revoked: true })
    .eq('jti', jti);
  if (error) throw error;
}

export async function revokeAllForUser(id_usuario: number, sede: string) {
  const { error } = await schemaClient('auth_service')
    .from(TABLE)
    .update({ revoked: true })
    .eq('id_usuario', id_usuario)
    .eq('sede', sede)
    .eq('revoked', false);
  if (error) throw error;
}