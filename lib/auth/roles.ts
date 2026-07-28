// Ajusta esta lista para que coincida EXACTO con los nombres que tengas
// en global.roles_globales. Incluyo ambas variantes (la de tu seed
// original y la que pide el texto de HU-08) para que funcione sin
// importar cuál termines usando.
export const GLOBAL_ROLES = [
  'Admin Global',
  'Coordinador de Intercambios',
  'Administrador Global',
  'Dirección Académica',
];

export function esRolGlobal(rolNombre: string): boolean {
  return GLOBAL_ROLES.includes(rolNombre);
}