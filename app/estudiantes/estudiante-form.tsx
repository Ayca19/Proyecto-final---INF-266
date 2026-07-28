import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ESTADOS_ACADEMICOS, type Estudiante } from '@/lib/types/estudiante'

export function EstudianteForm({
  estudiante,
  action,
  error,
}: {
  estudiante?: Estudiante
  action: (formData: FormData) => void
  error?: string
}) {
  const hoy = new Date().toISOString().slice(0, 10)

  return (
    <form action={action} className="space-y-4">
      {error && (
        <p className="rounded border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor="nombre" className="text-sm font-medium">
          Nombre
        </label>
        <Input id="nombre" name="nombre" defaultValue={estudiante?.nombre} required />
      </div>

      <div className="space-y-1">
        <label htmlFor="apellido" className="text-sm font-medium">
          Apellido
        </label>
        <Input id="apellido" name="apellido" defaultValue={estudiante?.apellido} required />
      </div>

      <div className="space-y-1">
        <label htmlFor="ci" className="text-sm font-medium">
          Carnet de identidad (CI)
        </label>
        <Input id="ci" name="ci" defaultValue={estudiante?.ci} required />
      </div>

      <div className="space-y-1">
        <label htmlFor="email" className="text-sm font-medium">
          Correo electrónico
        </label>
        <Input id="email" name="email" type="email" defaultValue={estudiante?.email} required />
      </div>

      <div className="space-y-1">
        <label htmlFor="fecha_nacimiento" className="text-sm font-medium">
          Fecha de nacimiento
        </label>
        <Input
          id="fecha_nacimiento"
          name="fecha_nacimiento"
          type="date"
          defaultValue={estudiante?.fecha_nacimiento}
          required
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="fecha_ingreso" className="text-sm font-medium">
          Fecha de ingreso
        </label>
        <Input
          id="fecha_ingreso"
          name="fecha_ingreso"
          type="date"
          defaultValue={estudiante?.fecha_ingreso ?? hoy}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="estado_academico" className="text-sm font-medium">
          Estado académico
        </label>
        <select
          id="estado_academico"
          name="estado_academico"
          defaultValue={estudiante?.estado_academico ?? 'regular'}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
        >
          {ESTADOS_ACADEMICOS.map((e) => (
            <option key={e.value} value={e.value}>
              {e.label}
            </option>
          ))}
        </select>
      </div>

      <Button type="submit">{estudiante ? 'Guardar cambios' : 'Registrar estudiante'}</Button>
    </form>
  )
}
