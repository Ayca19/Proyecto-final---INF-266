import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import type { JwtPayload } from './types';

const ACCESS_SECRET = new TextEncoder().encode(
  process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-cambiar-en-produccion'
);
const REFRESH_SECRET = new TextEncoder().encode(
  process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-cambiar-en-produccion'
);

const ACCESS_TTL_SECONDS = 15 * 60;        // 15 minutos
const REFRESH_TTL_SECONDS = 7 * 24 * 3600; // 7 días

export async function signAccessToken(payload: Omit<JwtPayload, 'jti'>) {
  const token = await new SignJWT({ email: payload.email, rol: payload.rol, sede: payload.sede })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(payload.sub))
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(ACCESS_SECRET);

  return { token, expiresIn: ACCESS_TTL_SECONDS };
}

export async function signRefreshToken(payload: Omit<JwtPayload, 'jti'>, jti: string) {
  const token = await new SignJWT({ email: payload.email, rol: payload.rol, sede: payload.sede })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(payload.sub))
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TTL_SECONDS}s`)
    .sign(REFRESH_SECRET);

  return { token, expiresIn: REFRESH_TTL_SECONDS };
}

function toJwtPayload(raw: JWTPayload): JwtPayload {
  return {
    sub: Number(raw.sub),
    email: raw.email as string,
    rol: raw.rol as string,
    sede: raw.sede as string,
    jti: raw.jti as string | undefined,
  };
}

export async function verifyAccessToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, ACCESS_SECRET);
  return toJwtPayload(payload);
}

export async function verifyRefreshToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, REFRESH_SECRET);
  return toJwtPayload(payload);
}

export { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS };