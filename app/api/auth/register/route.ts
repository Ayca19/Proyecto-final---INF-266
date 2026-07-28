import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import {
  registrarUsuarioTransaccional,
  EmailDuplicadoError,
  RolInvalidoError,
  SedeRequeridaError,
} from '@/lib/auth/register-transactional';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt';
import { registerRefreshToken } from '@/lib/auth/refresh-store';

export const runtime = 'nodejs';

interface RegisterBody {
  email: string;
  password: string;
  rolNombre: string;
  sede?: string;
  nombre?: string;
  apellido?: string;
  ci?: string;
  fechaNacimiento?: string;
  especialidad?: string;
}

export async function POST(req: NextRequest) {
  let body: RegisterBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body inválido, se espera JSON' }, { status: 400 });
  }

  const { email, password, rolNombre, sede, nombre, apellido, ci, fechaNacimiento, especialidad } = body ?? {};
  if (!email || !password || !rolNombre) {
    return NextResponse.json({ error: 'email, password y rolNombre son obligatorios' }, { status: 400 });
  }
  if (rolNombre === 'Estudiante' && !fechaNacimiento) {
    return NextResponse.json({ error: 'fechaNacimiento es obligatoria para el rol Estudiante' }, { status: 400 });
  }

  try {
    const passwordHash = await hashPassword(password);
    const resultado = await registrarUsuarioTransaccional({
      email, passwordHash, rolNombre, sede, nombre, apellido, ci, fechaNacimiento, especialidad,
    });

    // Criterio: token válido inmediato, sin login adicional.
    const basePayload = { sub: resultado.id_usuario, email, rol: resultado.rol, sede: resultado.sede };
    const { token: accessToken, expiresIn } = await signAccessToken(basePayload);
    const jti = await registerRefreshToken(basePayload, 7 * 24 * 3600);
    const { token: refreshToken } = await signRefreshToken(basePayload, jti);

    return NextResponse.json(
      {
        usuario: { id: resultado.id_usuario, email, rol: resultado.rol, sede: resultado.sede },
        accessToken,
        refreshToken,
        expiresIn,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof EmailDuplicadoError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof RolInvalidoError || err instanceof SedeRequeridaError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error('[auth/register]', err);
    return NextResponse.json({ error: 'Error interno al registrar usuario' }, { status: 500 });
  }
}