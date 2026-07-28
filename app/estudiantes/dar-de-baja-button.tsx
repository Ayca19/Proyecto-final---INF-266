'use client'

export function DarDeBajaButton() {
  return (
    <button
      type="submit"
      className="text-sm text-destructive underline"
      onClick={(e) => {
        if (!confirm('¿Seguro que quieres dar de baja a este estudiante?')) {
          e.preventDefault()
        }
      }}
    >
      Dar de baja
    </button>
  )
}
