import Link from 'next/link'

import { EstudianteForm } from '../estudiante-form'
import { crearEstudiante } from '../actions'

export default async function NuevoEstudiantePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <div className="mx-auto max-w-md space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Nuevo estudiante</h1>
        <Link href="/estudiantes" className="text-sm underline">
          Volver
        </Link>
      </div>
      <EstudianteForm action={crearEstudiante} error={error} />
    </div>
  )
}
