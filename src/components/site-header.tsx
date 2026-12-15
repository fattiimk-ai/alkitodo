import Link from 'next/link';

import { site } from '@/lib/site';

// Cabecera sobria: solo la marca. Cada pantalla tiene su propia barra de navegación por perfil.
export function SiteHeader() {
  return (
    <header className="border-b-4 border-brand bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          aria-label={`${site.name}: ir al inicio`}
          className="flex min-w-0 items-center gap-3 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
          href="/"
        >
          {/* plato visto desde arriba: el mismo círculo que usa el inicio */}
          <svg aria-hidden className="size-9 shrink-0" viewBox="0 0 40 40">
            <circle className="fill-brand" cx="20" cy="20" r="20" />
            <circle className="fill-none stroke-paper" cx="20" cy="20" r="13" strokeWidth="2" />
            <circle className="fill-accent" cx="20" cy="20" r="6" />
          </svg>
          <span className="font-display text-2xl font-black tracking-tight text-brand">{site.name}</span>
        </Link>
        <p className="hidden text-sm font-medium text-ink/70 sm:block">Vajilla, mantelería y mobiliario · Montevideo</p>
      </div>
    </header>
  );
}
