import Link from 'next/link'

import { createClient } from '@/lib/supabase/server'
import { buttonVariants } from '@/components/ui/button'
import { estadoAcademicoLabel, type Estudiante } from '@/lib/types/estudiante'
import { darDeBajaEstudiante } from './actions'
import { DarDeBajaButton } from './dar-de-baja-button'

export default async function EstudiantesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error: errorParam } = await searchParams
  const supabase = await createClient()
  const { data: estudiantes, error } = await supabase
    .from('estudiantes')
    .select('*')
    .order('apellido')

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Estudiantes</h1>
        <Link href="/estudiantes/nuevo" className={buttonVariants({})}>
          Nuevo estudiante
        </Link>
      </div>

      {(error || errorParam) && (
        <p className="rounded border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
          {errorParam || 'No se pudieron cargar los estudiantes.'}
        </p>
      )}

      <div className="overflow-x-auto rounded border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left dark:bg-zinc-900">
            <tr>
              <th className="p-2">Nombre</th>
              <th className="p-2">CI</th>
              <th className="p-2">Email</th>
              <th className="p-2">Estado</th>
              <th className="p-2 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {estudiantes?.map((estudiante: Estudiante) => (
              <tr key={estudiante.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="p-2">
                  {estudiante.nombre} {estudiante.apellido}
                </td>
                <td className="p-2">{estudiante.ci}</td>
                <td className="p-2">{estudiante.email}</td>
                <td className="p-2">{estadoAcademicoLabel(estudiante.estado_academico)}</td>
                <td className="p-2">
                  <div className="flex justify-end gap-3">
                    <Link href={`/estudiantes/${estudiante.id}`} className="underline">
                      Ver
                    </Link>
                    <Link href={`/estudiantes/${estudiante.id}/editar`} className="underline">
                      Editar
                    </Link>
                    {estudiante.estado_academico !== 'inactivo' && (
                      <form action={darDeBajaEstudiante.bind(null, estudiante.id)}>
                        <DarDeBajaButton />
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {estudiantes?.length === 0 && (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  No hay estudiantes registrados todavía.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
