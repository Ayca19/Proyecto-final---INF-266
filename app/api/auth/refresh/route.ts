import { NextRequest, NextResponse } from 'next/server';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '@/lib/auth/jwt';
import { isRefreshTokenActive, registerRefreshToken, revokeRefreshToken } from '@/lib/auth/refresh-store';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: { refreshToken?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body inválido, se espera JSON' }, { status: 400 });
  }

  const { refreshToken } = body ?? {};
  if (!refreshToken) {
    return NextResponse.json({ error: 'refreshToken es obligatorio' }, { status: 400 });
  }

  try {
    const payload = await verifyRefreshToken(refreshToken);
    if (!payload.jti || !(await isRefreshTokenActive(payload.jti))) {
      return NextResponse.json({ error: 'Refresh token inválido, expirado o revocado' }, { status: 401 });
    }

    const basePayload = { sub: payload.sub, email: payload.email, rol: payload.rol, sede: payload.sede };

    await revokeRefreshToken(payload.jti);
    const newJti = await registerRefreshToken(basePayload, 7 * 24 * 3600);
    const { token: newRefreshToken } = await signRefreshToken(basePayload, newJti);
    const { token: accessToken, expiresIn } = await signAccessToken(basePayload);

    return NextResponse.json({ accessToken, refreshToken: newRefreshToken, expiresIn });
  } catch (err) {
    console.error('[auth/refresh]', err);
    return NextResponse.json({ error: 'Refresh token inválido o expirado' }, { status: 401 });
  }
}