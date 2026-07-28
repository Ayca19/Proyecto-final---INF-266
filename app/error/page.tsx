export default async function ErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>
}) {
  const { message } = await searchParams

  return (
    <div style={{ padding: 24 }}>
      <p>Sorry, something went wrong</p>
      {message && (
        <p style={{ marginTop: 12, color: 'crimson' }}>
          Detalle: {message}
        </p>
      )}
    </div>
  )
}
