import Link from 'next/link'
import { notFound } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { EstudianteForm } from '../../estudiante-form'
import { actualizarEstudiante } from '../../actions'

export default async function EditarEstudiantePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  const { error } = await searchParams
  const supabase = await createClient()
  const { data: estudiante } = await supabase
    .from('estudiantes')
    .select('*')
    .eq('id', id)
    .single()

  if (!estudiante) {
    notFound()
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Editar estudiante</h1>
        <Link href={`/estudiantes/${id}`} className="text-sm underline">
          Volver
        </Link>
      </div>
      <EstudianteForm
        estudiante={estudiante}
        action={actualizarEstudiante.bind(null, estudiante.id)}
        error={error}
      />
    </div>
  )
}
