'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Recover } from '@/components/alki/ui';
import { ROLE_LABEL, useApp } from '@/lib/alki/store';

type RoleKey = 'mostrador' | 'deposito' | 'administracion';

const DESTINO: Record<RoleKey, string> = {
  mostrador: '/ordenes',
  deposito: '/deposito',
  administracion: '/metricas',
};

const PERFILES: { key: RoleKey; texto: string; glyph: ReactNode }[] = [
  {
    key: 'mostrador',
    texto: 'Creás y editás órdenes, consultás el stock y confirmás.',
    glyph: (
      <svg aria-hidden className="size-16" viewBox="0 0 64 64">
        <rect className="fill-accent" height="14" rx="3" width="56" x="4" y="14" />
        <rect className="fill-current" height="22" rx="3" width="44" x="10" y="32" />
      </svg>
    ),
  },
  {
    key: 'deposito',
    texto: 'Preparás órdenes, cargás horas y registrás devoluciones.',
    glyph: (
      <svg aria-hidden className="size-16" viewBox="0 0 64 64">
        <circle className="fill-current" cx="22" cy="22" r="16" />
        <circle className="fill-accent" cx="42" cy="30" r="16" />
        <circle className="fill-none stroke-current" cx="32" cy="46" r="13" strokeWidth="5" />
      </svg>
    ),
  },
  {
    key: 'administracion',
    texto: 'Todo lo anterior, más costos y métricas.',
    glyph: (
      <svg aria-hidden className="size-16" viewBox="0 0 64 64">
        <rect className="fill-current" height="56" rx="3" width="26" x="4" y="4" />
        <circle className="fill-accent" cx="46" cy="18" r="14" />
        <rect className="fill-current" height="20" rx="3" width="26" x="34" y="40" />
      </svg>
    ),
  },
];

// Mesa vista desde arriba: mantel (rectángulo), sendero azul y platos (círculos).
function Mesa() {
  return (
    <svg aria-hidden className="h-auto w-full" viewBox="0 0 440 340">
      <rect className="fill-paper" height="260" rx="20" width="420" x="10" y="40" />
      <rect className="fill-brand/90" height="56" width="420" x="10" y="142" />
      <rect className="fill-accent" height="260" width="14" x="76" y="40" />
      <circle className="fill-white stroke-line" cx="140" cy="170" r="84" strokeWidth="4" />
      <circle className="fill-none stroke-line" cx="140" cy="170" r="54" strokeWidth="4" />
      <circle className="fill-accent" cx="300" cy="170" r="84" />
      <circle className="fill-none stroke-brand" cx="300" cy="170" r="54" strokeWidth="4" />
      <circle className="fill-brand" cx="300" cy="170" r="22" />
      <circle className="fill-paper stroke-brand" cx="396" cy="84" r="30" strokeWidth="8" />
    </svg>
  );
}

export default function Home() {
  const { phase, role, setRole, reset } = useApp();
  const router = useRouter();
  const [error, setError] = useState('');

  if (phase === 'invalid') return <Recover />;

  const cargando = phase === 'loading';

  function elegir(r: RoleKey) {
    setRole(r);
    router.push(DESTINO[r]);
  }

  function reiniciar() {
    if (!window.confirm('Se borran los datos de ejemplo de este navegador y vuelven los originales. ¿Seguimos?')) return;
    setError(reset() ?? '');
  }

  return (
    <main>
      <section className="overflow-hidden bg-brand text-paper">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
          <div className="min-w-0">
            <span aria-hidden className="mb-6 block h-2 w-20 rounded-full bg-accent" />
            <h1 className="font-display text-5xl font-black leading-[0.95] tracking-tight break-words sm:text-7xl">
              La mesa puesta. <span className="text-accent">El margen a la vista.</span>
            </h1>
            <p className="mt-6 max-w-prose text-lg leading-8 text-paper/90">
              Vajilla, manteles y sillas para la mesa de todos. Cada orden con su costo real y lo que te queda.
            </p>
          </div>
          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <Mesa />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16" aria-labelledby="perfil-titulo">
        <h2 className="font-display text-3xl font-black tracking-tight text-brand sm:text-4xl" id="perfil-titulo">
          ¿Quién sos hoy?
        </h2>
        <p className="mt-2 text-base leading-7 text-ink/80">Elegí tu perfil y entrá.</p>

        <div
          className="mt-6 rounded-2xl border-2 border-ink bg-accent p-4 text-base font-bold leading-7 text-ink sm:p-5"
          role="note"
        >
          Acceso local sin verificación de identidad: elegí un perfil para probar. Los datos son de ejemplo y quedan solo en este navegador.
        </div>

        {role && !cargando && (
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-base leading-7">
            <span>
              Perfil actual: <strong className="font-black text-brand">{ROLE_LABEL[role]}</strong>
            </span>
            <button
              className="min-h-11 rounded-xl border-2 border-brand px-4 text-sm font-bold text-brand transition-colors hover:bg-brand/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              onClick={() => router.push(DESTINO[role])}
              type="button"
            >
              Seguir como {ROLE_LABEL[role]}
            </button>
          </p>
        )}

        {cargando && <p className="mt-6 text-base font-medium text-ink/80">Cargando…</p>}

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PERFILES.map((p) => {
            const actual = role === p.key;
            return (
              <button
                aria-pressed={actual}
                className={`group flex min-h-44 flex-col items-start gap-4 rounded-3xl border-2 border-brand p-6 text-left transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60 ${
                  actual ? 'bg-brand text-paper' : 'bg-white text-brand hover:bg-brand hover:text-paper disabled:hover:bg-white disabled:hover:text-brand'
                }`}
                disabled={cargando}
                key={p.key}
                onClick={() => elegir(p.key)}
                type="button"
              >
                {p.glyph}
                <span className="font-display text-3xl font-black tracking-tight">
                  {ROLE_LABEL[p.key]}
                  {actual && (
                    <span className="ml-2 inline-block rounded-full bg-accent px-2.5 py-0.5 align-middle font-sans text-xs font-bold text-ink">
                      Actual
                    </span>
                  )}
                </span>
                <span className={`text-base leading-7 ${actual ? 'text-paper/90' : 'text-ink/80 group-hover:text-paper/90'}`}>
                  {p.texto}
                </span>
                <span className="mt-auto flex items-center gap-2 text-sm font-bold">
                  Entrar
                  <svg aria-hidden className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-10 grid gap-6 border-t-2 border-dashed border-line pt-8 sm:grid-cols-2 sm:items-start">
          <div>
            <p className="text-sm font-bold text-ink/70">Horario de atención</p>
            <p className="mt-1 font-display text-2xl font-black tracking-tight text-brand sm:text-3xl">
              Lunes a viernes de 9 a 17
            </p>
          </div>
          <div className="sm:justify-self-end">
            <button
              className="min-h-11 rounded-xl border-2 border-bad px-5 text-sm font-bold text-bad transition-colors hover:bg-bad/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bad disabled:opacity-50"
              disabled={cargando}
              onClick={reiniciar}
              type="button"
            >
              Reiniciar datos de ejemplo
            </button>
            {error && (
              <p className="mt-3 max-w-prose text-sm font-bold text-bad" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
