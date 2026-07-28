'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const ROLES_SEDE = ['Estudiante', 'Docente', 'Administrador', 'Coordinador'];
const ROLES_GLOBAL = ['Admin Global', 'Coordinador de Intercambios'];
const SEDES = [
  { value: 'sede_lapaz', label: 'La Paz' },
  { value: 'sede_buenosaires', label: 'Buenos Aires' },
];

export default function RegisterPage() {
  const router = useRouter();
  const [rolNombre, setRolNombre] = useState('');
  const [sede, setSede] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [ci, setCi] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [especialidad, setEspecialidad] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const esGlobal = ROLES_GLOBAL.includes(rolNombre);
  const requiereSede = rolNombre !== '' && !esGlobal;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          rolNombre,
          sede: requiereSede ? sede : undefined,
          nombre: nombre || undefined,
          apellido: apellido || undefined,
          ci: ci || undefined,
          fechaNacimiento: fechaNacimiento || undefined,
          especialidad: especialidad || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Error al registrar');
        return;
      }

      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      router.push('/');
    } catch {
      setError('No se pudo conectar con el servidor');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto mt-10 space-y-4 p-6 border rounded-lg">
      <h1 className="text-xl font-semibold">Registro de usuario</h1>

      {error && <p className="text-destructive text-sm">{error}</p>}

      <div>
        <label className="block text-sm mb-1">Rol *</label>
        <select
          className="w-full border rounded-lg p-2 bg-background"
          value={rolNombre}
          onChange={(e) => { setRolNombre(e.target.value); setSede(''); }}
          required
        >
          <option value="">Selecciona un rol</option>
          <optgroup label="Roles de sede">
            {ROLES_SEDE.map((r) => <option key={r} value={r}>{r}</option>)}
          </optgroup>
          <optgroup label="Roles globales">
            {ROLES_GLOBAL.map((r) => <option key={r} value={r}>{r}</option>)}
          </optgroup>
        </select>
      </div>

      {requiereSede && (
        <div>
          <label className="block text-sm mb-1">Sede *</label>
          <select
            className="w-full border rounded-lg p-2 bg-background"
            value={sede}
            onChange={(e) => setSede(e.target.value)}
            required
          >
            <option value="">Selecciona una sede</option>
            {SEDES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      )}

      <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <Input type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
      <Input placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Input placeholder="Apellido" value={apellido} onChange={(e) => setApellido(e.target.value)} />

      {(rolNombre === 'Estudiante' || rolNombre === 'Docente') && (
        <Input placeholder="CI" value={ci} onChange={(e) => setCi(e.target.value)} />
      )}

      {rolNombre === 'Estudiante' && (
        <div>
          <label className="block text-sm mb-1">Fecha de nacimiento *</label>
          <Input type="date" value={fechaNacimiento} onChange={(e) => setFechaNacimiento(e.target.value)} required />
        </div>
      )}

      {rolNombre === 'Docente' && (
        <Input placeholder="Especialidad" value={especialidad} onChange={(e) => setEspecialidad(e.target.value)} />
      )}

      <Button type="submit" disabled={loading} className="w-full" size="lg">
        {loading ? 'Registrando...' : 'Registrarme'}
      </Button>
    </form>
  );
}