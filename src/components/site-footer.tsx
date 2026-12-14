import { site } from '@/lib/site';

export function SiteFooter() {
  return (
    <footer className="bg-brand text-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-3 font-display text-xl font-black tracking-tight">
          <svg aria-hidden className="size-7 shrink-0" viewBox="0 0 40 40">
            <circle className="fill-paper" cx="20" cy="20" r="20" />
            <circle className="fill-accent" cx="20" cy="20" r="8" />
          </svg>
          {site.name}
        </p>
        <p className="text-sm leading-6 text-paper/85">
          Atención de lunes a viernes de 9 a 17 · Montevideo, Uruguay · Datos de ejemplo
        </p>
      </div>
    </footer>
  );
}
