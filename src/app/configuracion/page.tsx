'use client';

import { useState } from 'react';

import { Card } from '@/components/ui';
import { Field, Notice, Screen, btn, field } from '@/components/alki/ui';
import { money } from '@/lib/alki/format';
import { useApp } from '@/lib/alki/store';

const num = (v: string) => Number(v.replace(',', '.'));

export default function ConfigPage() {
  const { phase } = useApp();
  if (phase !== 'ready') return <Screen title="Configuración">{null}</Screen>;
  return <ConfigInner />;
}

function ConfigInner() {
  const { state: s, run, exportText, restore, reset } = useApp();
  const c = s.config;
  const init = () => ({ washBasic: String(c.washBasic), washLinen: String(c.washLinen), washNapkin: String(c.washNapkin), washFurniture: String(c.washFurniture), washEquip: String(c.washEquip), amortPct: String(c.amortPct), depotHour: String(c.depotHour), minMargin: String(c.minMargin) });
  const [v, setV] = useState(init);
  const [zones, setZones] = useState(c.zones.map((z) => ({ id: z.id, cost: String(z.cost), price: String(z.price) })));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [art, setArt] = useState<Record<string, { p: string; r: string }>>({});
  const [text, setText] = useState('');
  const [bk, setBk] = useState<{ ok: boolean; text: string } | null>(null);

  const save = () => {
    const r = run({ type: 'guardarConfig', entity: 'config', entityId: 'config', expectedRevision: c.version, data: { config: { ...c, ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, num(x)])), zones: c.zones.map((z) => ({ ...z, cost: num(zones.find((q) => q.id === z.id)?.cost ?? String(z.cost)), price: num(zones.find((q) => q.id === z.id)?.price ?? String(z.price)) })) } } });
    setMsg({ ok: r.ok, text: r.ok ? 'Costos guardados. Rigen para las órdenes que confirmes desde ahora; las ya confirmadas conservan los suyos.' : r.message });
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'alkitodo-copia.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  const F = (k: keyof typeof v, label: string, hint?: string) => (
    <Field label={label} hint={hint}><input className={field} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>
  );

  return (
    <Screen title="Costos y configuración" description="Los números con los que se calcula cada margen. Todo es de ejemplo y se puede cambiar." roles={['administracion']}>
      {msg && <Notice kind={msg.ok ? 'ok' : 'bad'} title={msg.ok ? 'Hecho' : 'No se guardó'}>{msg.text}</Notice>}
      <Card title={`Costos (versión ${c.version})`}>
        <div className="grid gap-3 sm:grid-cols-3">
          {F('washBasic', 'Lavado por pieza de Básicos ($)')}
          {F('washLinen', 'Lavado por mantel o sendero ($)')}
          {F('washNapkin', 'Lavado por servilleta ($)')}
          {F('washFurniture', 'Lavado de Mobiliario ($)')}
          {F('washEquip', 'Lavado de Equipamiento ($)', 'No estaba en el encargo: valor de ejemplo.')}
          {F('amortPct', 'Desgaste por uso (% del precio de reposición)')}
          {F('depotHour', 'Hora de depósito ($)')}
          {F('minMargin', 'Margen mínimo (%)')}
        </div>
        <h3 className="mt-5 font-display font-bold">Flete ida y vuelta</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {c.zones.map((z) => {
            const q = zones.find((x) => x.id === z.id) ?? { id: z.id, cost: String(z.cost), price: String(z.price) };
            return (
              <div key={z.id} className="rounded-lg border border-line p-3">
                <p className="font-bold">{z.name}</p>
                <Field label="Costo ($)"><input className={field} inputMode="decimal" value={q.cost} onChange={(e) => setZones(c.zones.map((y) => { const x = zones.find((w) => w.id === y.id) ?? { id: y.id, cost: String(y.cost), price: String(y.price) }; return y.id === z.id ? { ...x, cost: e.target.value } : x; }))} /></Field>
                <Field label="Precio al cliente ($)"><input className={field} inputMode="decimal" value={q.price} onChange={(e) => setZones(c.zones.map((y) => { const x = zones.find((w) => w.id === y.id) ?? { id: y.id, cost: String(y.cost), price: String(y.price) }; return y.id === z.id ? { ...x, price: e.target.value } : x; }))} /></Field>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-sm">Retiro en el local: sin flete.</p>
        <div className="mt-4"><button className={btn.primary} onClick={save}>Guardar costos</button></div>
      </Card>

      <Card title="Precios y reposición de cada artículo">
        <div className="-mx-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-ink/70"><tr><th className="px-4 py-2">Artículo</th><th className="px-2">Por día ($)</th><th className="px-2">Reposición ($)</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {s.items.map((i) => {
                const a = art[i.id] ?? { p: String(i.pricePerDay), r: String(i.replacement) };
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-2 font-semibold">{i.name}</td>
                    <td className="px-2 py-1"><input aria-label={`Precio por día de ${i.name}`} className={`${field} !mt-0 w-24`} inputMode="decimal" value={a.p} onChange={(e) => setArt({ ...art, [i.id]: { ...a, p: e.target.value } })} /></td>
                    <td className="px-2 py-1"><input aria-label={`Reposición de ${i.name}`} className={`${field} !mt-0 w-24`} inputMode="decimal" value={a.r} onChange={(e) => setArt({ ...art, [i.id]: { ...a, r: e.target.value } })} /></td>
                    <td className="px-2 py-1"><button className={btn.secondary} onClick={() => { const r = run({ type: 'editarArticulo', entity: 'articulo', entityId: i.id, data: { pricePerDay: num(a.p), replacement: num(a.r) } }); setMsg({ ok: r.ok, text: r.ok ? `${i.name} actualizado: ${money(num(a.p))} por día.` : r.message }); }}>Guardar</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Copia de seguridad y datos de ejemplo">
        <p className="text-sm">Todo vive en este navegador. Hacé una copia antes de probar cosas fuertes.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btn.secondary} onClick={download}>Descargar copia</button>
          <button className={btn.danger} onClick={() => window.confirm('Se borran los datos de este navegador y vuelven los de ejemplo. ¿Seguimos?') && setBk({ ok: !reset(), text: 'Datos de ejemplo cargados otra vez.' })}>Reiniciar datos de ejemplo</button>
        </div>
        <label className="mt-4 block text-sm font-semibold">Restaurar desde una copia (pegá el contenido)
          <textarea className={`${field} h-28 font-mono text-xs`} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="mt-2"><button className={btn.secondary} onClick={() => { if (!window.confirm('Se reemplazan los datos de esta app por la copia pegada. ¿Seguimos?')) return; const e = restore(text); setBk(e ? { ok: false, text: e } : { ok: true, text: 'Copia restaurada.' }); }}>Restaurar copia</button></div>
        {bk && <div className="mt-3"><Notice kind={bk.ok ? 'ok' : 'bad'}>{bk.text}</Notice></div>}
      </Card>
    </Screen>
  );
}
