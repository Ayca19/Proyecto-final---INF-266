-- =====================================================================
-- ESQUEMA auth_service — soporte del Auth Service independiente (HU-07)
-- No contiene lógica de negocio de estudiantes/docentes/matrículas.
-- Solo guarda lo mínimo para poder invalidar/expirar tokens sin tocar
-- las BDs de perfil (global, sede_umsa, sede_ucb, ...).
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS auth_service;

CREATE TABLE IF NOT EXISTS auth_service.refresh_tokens (
    jti           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_usuario    INTEGER NOT NULL,
    sede          VARCHAR(50) NOT NULL,   -- 'global' | 'sede_umsa' | 'sede_ucb' | ...
    rol           VARCHAR(50) NOT NULL,
    email         VARCHAR(150) NOT NULL,
    expires_at    TIMESTAMPTZ NOT NULL,
    revoked       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_refresh_usuario
    ON auth_service.refresh_tokens (id_usuario, sede);

CREATE INDEX IF NOT EXISTS idx_auth_refresh_revoked
    ON auth_service.refresh_tokens (revoked, expires_at);

-- Nota: el ACCESS TOKEN (JWT de corta duración) nunca se guarda en BD.
-- Cada servicio de perfil lo valida localmente con la misma clave
-- secreta (JWT_ACCESS_SECRET), sin llamar al Auth Service en cada request.
-- Solo el REFRESH TOKEN se controla aquí, para poder revocarlo
-- (logout, cambio de contraseña, etc.) sin tocar las tablas de perfil.