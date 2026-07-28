import Link from 'next/link'
import { notFound } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { estadoAcademicoLabel } from '@/lib/types/estudiante'

export default async function DetalleEstudiantePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const { data: estudiante, error } = await supabase
    .from('estudiantes')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !estudiante) {
    notFound()
  }

  const filas: [string, string][] = [
    ['CI', estudiante.ci],
    ['Email', estudiante.email],
    ['Fecha de nacimiento', estudiante.fecha_nacimiento],
    ['Fecha de ingreso', estudiante.fecha_ingreso],
    ['Estado académico', estadoAcademicoLabel(estudiante.estado_academico)],
  ]

  return (
    <div className="mx-auto max-w-md space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          {estudiante.nombre} {estudiante.apellido}
        </h1>
        <Link href="/estudiantes" className="text-sm underline">
          Volver
        </Link>
      </div>

      <dl className="space-y-2 text-sm">
        {filas.map(([label, valor]) => (
          <div
            key={label}
            className="flex justify-between border-b border-zinc-200 pb-1 dark:border-zinc-800"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      <Link href={`/estudiantes/${estudiante.id}/editar`} className="text-sm underline">
        Editar estudiante
      </Link>
    </div>
  )
}
