export type Sede = 'global' | string;

export interface JwtPayload {
  sub: number;
  email: string;
  rol: string;
  sede: Sede;
  jti?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  sede: Sede;
}

export interface RegisterInput {
  email: string;
  password: string;
  sede: Sede;
  rolNombre: string;
  id_estudiante?: number;
  id_docente?: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}