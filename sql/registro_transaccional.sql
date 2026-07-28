-- =====================================================================
-- HU-08 — Registro transaccional (perfil + usuario en una sola llamada)
-- =====================================================================

CREATE OR REPLACE FUNCTION crear_funcion_registro_sede(nombre_esquema TEXT)
RETURNS VOID AS $wrapper$
BEGIN
  EXECUTE format($fmt$
    CREATE OR REPLACE FUNCTION %1$I.registrar_usuario(
        p_email             VARCHAR,
        p_password_hash     VARCHAR,
        p_rol_nombre        VARCHAR,
        p_nombre            VARCHAR DEFAULT NULL,
        p_apellido          VARCHAR DEFAULT NULL,
        p_ci                VARCHAR DEFAULT NULL,
        p_fecha_nacimiento  DATE    DEFAULT NULL,
        p_especialidad      VARCHAR DEFAULT NULL
    ) RETURNS TABLE(id_usuario INTEGER, rol VARCHAR) AS $genfunc$
    DECLARE
        v_id_rol         INTEGER;
        v_id_estudiante  INTEGER;
        v_id_docente     INTEGER;
        v_id_usuario     INTEGER;
    BEGIN
        IF EXISTS (SELECT 1 FROM %1$I.usuarios WHERE email = p_email) THEN
            RAISE EXCEPTION 'EMAIL_DUPLICADO';
        END IF;

        SELECT id_rol INTO v_id_rol FROM %1$I.roles WHERE nombre = p_rol_nombre;
        IF v_id_rol IS NULL THEN
            RAISE EXCEPTION 'ROL_INVALIDO';
        END IF;

        IF p_rol_nombre = 'Estudiante' THEN
            INSERT INTO %1$I.estudiantes (nombre, apellido, ci, email, fecha_nacimiento)
            VALUES (p_nombre, p_apellido, p_ci, p_email, p_fecha_nacimiento)
            RETURNING id_estudiante INTO v_id_estudiante;
        ELSIF p_rol_nombre = 'Docente' THEN
            INSERT INTO %1$I.docentes (nombre, apellido, ci, email, especialidad)
            VALUES (p_nombre, p_apellido, p_ci, p_email, p_especialidad)
            RETURNING id_docente INTO v_id_docente;
        END IF;
        -- Administrador/Coordinador de sede: sin tabla de perfil propia,
        -- solo queda el registro en usuarios.

        INSERT INTO %1$I.usuarios (id_estudiante, id_docente, email, password_hash, id_rol)
        VALUES (v_id_estudiante, v_id_docente, p_email, p_password_hash, v_id_rol)
        RETURNING id_usuario INTO v_id_usuario;

        RETURN QUERY SELECT v_id_usuario, p_rol_nombre;
    END;
    $genfunc$ LANGUAGE plpgsql;
  $fmt$, nombre_esquema);
END;
$wrapper$ LANGUAGE plpgsql;

SELECT crear_funcion_registro_sede('sede_umsa');
SELECT crear_funcion_registro_sede('sede_ucb');

-- =====================================================================
-- Función equivalente para roles de la BD Global
-- =====================================================================
CREATE OR REPLACE FUNCTION global.registrar_usuario_global(
    p_email          VARCHAR,
    p_password_hash  VARCHAR,
    p_rol_nombre     VARCHAR,
    p_nombre         VARCHAR DEFAULT NULL,
    p_apellido       VARCHAR DEFAULT NULL
) RETURNS TABLE(id_usuario INTEGER, rol VARCHAR) AS $$
DECLARE
    v_id_rol      INTEGER;
    v_id_usuario  INTEGER;
BEGIN
    IF EXISTS (SELECT 1 FROM global.usuarios_globales WHERE email = p_email) THEN
        RAISE EXCEPTION 'EMAIL_DUPLICADO';
    END IF;

    SELECT id_rol INTO v_id_rol FROM global.roles_globales WHERE nombre = p_rol_nombre;
    IF v_id_rol IS NULL THEN
        RAISE EXCEPTION 'ROL_INVALIDO';
    END IF;

    INSERT INTO global.usuarios_globales (nombre, apellido, email, password_hash, id_rol)
    VALUES (COALESCE(p_nombre, split_part(p_email, '@', 1)), COALESCE(p_apellido, '-'), p_email, p_password_hash, v_id_rol)
    RETURNING id_usuario INTO v_id_usuario;

    RETURN QUERY SELECT v_id_usuario, p_rol_nombre;
END;
$$ LANGUAGE plpgsql;

-- Roles que pide HU-08 textualmente para la BD Global.
-- Si prefieres usar los que ya sembraste ('Administrador Global',
-- 'Dirección Académica'), no corras este INSERT y ajusta GLOBAL_ROLES
-- en lib/auth/roles.ts para que coincida con tu seed real.
INSERT INTO global.roles_globales (nombre) VALUES
    ('Admin Global'), ('Coordinador de Intercambios')
ON CONFLICT (nombre) DO NOTHING;

SELECT crear_funcion_registro_sede('sede_lapaz');
SELECT crear_funcion_registro_sede('sede_buenosaires');