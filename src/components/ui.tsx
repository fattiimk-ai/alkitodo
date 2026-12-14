import type { ReactNode } from 'react';

// The app-page pieces every dashboard, list, admin and detail page uses (_system-docs/design.md §3–4). They read the
// project's tokens (bg-brand, font-display), so a new look in globals.css restyles every page at once.

export const button = {
  primary:
    'inline-flex items-center justify-center gap-2 min-h-11 rounded-xl bg-brand px-5 py-2 text-sm font-bold text-paper transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:opacity-50',
  secondary:
    'inline-flex items-center justify-center gap-2 min-h-11 rounded-xl border-2 border-brand bg-white px-5 py-2 text-sm font-bold text-brand transition-colors hover:bg-brand/5 focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:opacity-50',
};
export const input =
  'mt-1.5 w-full min-h-11 rounded-xl border border-line bg-white px-3 py-2 text-ink outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/20';

/** An app page: the soft surface, the title row (title, one line, the main action), then the content. */
export function AppPage(props: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[70dvh] bg-paper">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span aria-hidden className="mb-3 block h-1.5 w-12 rounded-full bg-accent" />
            <h1 className="font-display text-3xl font-black tracking-tight text-brand sm:text-4xl">{props.title}</h1>
            {props.description && <p className="mt-2 max-w-prose text-base leading-7 text-ink/75">{props.description}</p>}
          </div>
          {props.action}
        </div>
        <div className="mt-8 grid gap-6">{props.children}</div>
      </main>
    </div>
  );
}

/** A white card; `title` (with `action` on its right) gives it a header row. */
export function Card(props: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-line bg-white ${props.className ?? ''}`}
    >
      {props.title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <h2 className="font-display text-lg font-bold tracking-tight text-brand">{props.title}</h2>
          {props.action}
        </div>
      )}
      <div className="p-4 sm:p-6">{props.children}</div>
    </section>
  );
}

/** One figure of a dashboard: put 2–4 in `grid gap-4 sm:grid-cols-2 lg:grid-cols-4`. */
export function Stat(props: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line border-t-4 border-t-brand bg-white p-5">
      <p className="text-sm font-medium text-ink/70">{props.label}</p>
      <p className="mt-2 font-display text-4xl font-black tabular-nums text-brand">{props.value}</p>
      {props.hint && <p className="mt-1 text-sm text-ink/70">{props.hint}</p>}
    </div>
  );
}

const tones = {
  green: 'bg-ok/10 text-ok ring-ok/30',
  amber: 'bg-accent/20 text-ink ring-accent/60',
  red: 'bg-bad/10 text-bad ring-bad/30',
  blue: 'bg-brand/10 text-brand ring-brand/30',
  gray: 'bg-line/40 text-ink/75 ring-line',
};
/** A status pill: green = done/paid, amber = pending, red = overdue/failed, blue = new/in progress, gray = draft. */
export function Badge(props: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${tones[props.tone ?? 'gray']}`}
    >
      {props.children}
    </span>
  );
}

/** What an empty list or a first-run dashboard shows: a title, one line of help and the action that fills it. */
export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="rounded-full bg-brand/10 p-3 text-brand">
        <svg
          aria-hidden
          className="size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </div>
      <p className="mt-4 font-display text-lg font-bold text-brand">{props.title}</p>
      {props.text && <p className="mt-1 max-w-sm text-sm text-ink/75">{props.text}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}
