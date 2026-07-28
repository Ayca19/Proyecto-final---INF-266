import { NextRequest, NextResponse } from 'next/server';
import { verifyRefreshToken } from '@/lib/auth/jwt';
import { revokeRefreshToken } from '@/lib/auth/refresh-store';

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
    if (payload.jti) {
      await revokeRefreshToken(payload.jti);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}