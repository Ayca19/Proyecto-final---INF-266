export type EstadoAcademico = "regular" | "condicional" | "egresado" | "inactivo"

export interface Estudiante {
  id: number
  nombre: string
  apellido: string
  ci: string
  email: string
  fecha_nacimiento: string // formato ISO (yyyy-mm-dd)
  estado_academico: EstadoAcademico
  fecha_ingreso: string
  created_at: string
}

export const ESTADOS_ACADEMICOS: { value: EstadoAcademico; label: string }[] = [
  { value: "regular", label: "Regular" },
  { value: "condicional", label: "Condicional" },
  { value: "egresado", label: "Egresado" },
  { value: "inactivo", label: "Inactivo" },
]

export function estadoAcademicoLabel(estado: string) {
  return ESTADOS_ACADEMICOS.find((e) => e.value === estado)?.label ?? estado
}
