'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import type { EstadoAcademico } from '@/lib/types/estudiante'

function parseEstudianteForm(formData: FormData) {
  return {
    nombre: (formData.get('nombre') as string)?.trim(),
    apellido: (formData.get('apellido') as string)?.trim(),
    ci: (formData.get('ci') as string)?.trim(),
    email: (formData.get('email') as string)?.trim(),
    fecha_nacimiento: formData.get('fecha_nacimiento') as string,
    estado_academico: (formData.get('estado_academico') as EstadoAcademico) || 'regular',
    fecha_ingreso: (formData.get('fecha_ingreso') as string) || undefined,
  }
}

function esValido(data: ReturnType<typeof parseEstudianteForm>) {
  return Boolean(data.nombre && data.apellido && data.ci && data.email && data.fecha_nacimiento)
}

// Criterio de aceptación: "Se puede registrar un nuevo estudiante con datos completos."
export async function crearEstudiante(formData: FormData) {
  const data = parseEstudianteForm(formData)

  if (!esValido(data)) {
    redirect(`/estudiantes/nuevo?error=${encodeURIComponent('Completa todos los campos obligatorios.')}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.from('estudiantes').insert(data)

  if (error) {
    redirect(`/estudiantes/nuevo?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/estudiantes')
  redirect('/estudiantes')
}

// Criterio de aceptación: "Se puede editar la información existente."
export async function actualizarEstudiante(id: number, formData: FormData) {
  const data = parseEstudianteForm(formData)

  if (!esValido(data)) {
    redirect(`/estudiantes/${id}/editar?error=${encodeURIComponent('Completa todos los campos obligatorios.')}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.from('estudiantes').update(data).eq('id', id)

  if (error) {
    redirect(`/estudiantes/${id}/editar?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/estudiantes')
  revalidatePath(`/estudiantes/${id}`)
  redirect(`/estudiantes/${id}`)
}

// Criterio de aceptación: "Se puede dar de baja a un estudiante y marcarlo como inactivo."
export async function darDeBajaEstudiante(id: number) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('estudiantes')
    .update({ estado_academico: 'inactivo' })
    .eq('id', id)

  if (error) {
    redirect(`/estudiantes?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/estudiantes')
  redirect('/estudiantes')
}
