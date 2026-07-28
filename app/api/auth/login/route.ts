import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword } from '@/lib/auth/password';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt';
import { registerRefreshToken } from '@/lib/auth/refresh-store';
import { findUserByEmail } from '@/lib/auth/user-lookup';
import type { LoginInput } from '@/lib/auth/types';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: LoginInput;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body inválido, se espera JSON' }, { status: 400 });
  }

  const { email, password, sede } = body ?? {};
  if (!email || !password || !sede) {
    return NextResponse.json({ error: 'email, password y sede son obligatorios' }, { status: 400 });
  }

  try {
    const user = await findUserByEmail(sede, email);
    if (!user) {
      return NextResponse.json({ error: 'Credenciales inválidas' }, { status: 401 });
    }

    const passwordOk = await verifyPassword(password, user.password_hash);
    if (!passwordOk) {
      return NextResponse.json({ error: 'Credenciales inválidas' }, { status: 401 });
    }

    const basePayload = { sub: user.id_usuario, email: user.email, rol: user.rol, sede: user.sede };

    const { token: accessToken, expiresIn } = await signAccessToken(basePayload);
    const jti = await registerRefreshToken(basePayload, 7 * 24 * 3600);
    const { token: refreshToken } = await signRefreshToken(basePayload, jti);

    return NextResponse.json({
      accessToken,
      refreshToken,
      expiresIn,
      usuario: { id: user.id_usuario, email: user.email, rol: user.rol, sede: user.sede },
    });
  } catch (err) {
    console.error('[auth/login]', err);
    return NextResponse.json({ error: 'Error interno de autenticación' }, { status: 500 });
  }
}