import { NextRequest } from 'next/server';
import { verifyAccessToken } from './jwt';
import type { JwtPayload } from './types';

export class UnauthorizedError extends Error {}

export function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

export async function requireAuth(req: NextRequest): Promise<JwtPayload> {
  const token = getBearerToken(req);
  if (!token) throw new UnauthorizedError('Falta el header Authorization: Bearer <token>');

  try {
    return await verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError('Token inválido o expirado');
  }
}

export async function requireRole(req: NextRequest, rolesPermitidos: string[]): Promise<JwtPayload> {
  const payload = await requireAuth(req);
  if (!rolesPermitidos.includes(payload.rol)) {
    throw new UnauthorizedError(`Rol '${payload.rol}' no autorizado para este recurso`);
  }
  return payload;
}