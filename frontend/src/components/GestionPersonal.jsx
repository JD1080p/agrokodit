import { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, UsersRound, UserRoundCheck, RefreshCw, ChevronRight } from 'lucide-react';
import api from '../services/api';
import './GestionPersonal.css';

const inicial = { trabajadores: [], cuadrillas: [], colleras: [] };
const nombre = t => `${t.nombres} ${t.apellidos}`;
const msgError = e => e.response?.data?.error || 'No se pudo completar la operación. Revisa la conexión con el backend.';

const PESTANAS = [
  { id: 'trabajadores', etiqueta: 'Trabajadores' },
  { id: 'cuadrillas', etiqueta: 'Cuadrillas' },
  { id: 'colleras', etiqueta: 'Colleras' }
];

function Chip({ tipo, children }) {
  return <span className={`personal-chip ${tipo}`}>{children}</span>;
}

export default function GestionPersonal() {
  const [datos, setDatos] = useState(inicial);
  const [tab, setTab] = useState('trabajadores');
  const [form, setForm] = useState({});
  const [sel, setSel] = useState({});
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [t, q, c] = await Promise.all([
        api.get('/trabajadores'), api.get('/cuadrillas'), api.get('/colleras')
      ]);
      setDatos({ trabajadores: t.data, cuadrillas: q.data, colleras: c.data });
      setError('');
    } catch (e) { setError(msgError(e)); }
    finally { setCargando(false); }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  async function ejecutar(accion, mensaje, alExito) {
    setOcupado(true); setError(''); setExito('');
    try {
      await accion();
      await cargar();
      setExito(mensaje);
      setSel({});
      if (alExito) alExito();
    } catch (e) {
      setError(msgError(e));
      // Si hubo conflicto (otra persona cambió los datos) se refresca para mostrar el estado real.
      if (e.response?.status === 409) cargar();
    } finally { setOcupado(false); }
  }

  const cambiarSel = (clave, valor) => setSel(prev => ({ ...prev, [clave]: valor }));

  // ---------- Datos derivados ----------
  const { trabajadores, cuadrillas, colleras } = datos;

  const derivado = useMemo(() => {
    const porId = new Map(trabajadores.map(t => [t.id, t]));
    const colleraPorId = new Map(colleras.map(c => [c.id, c]));
    const cuadrillaPorId = new Map(cuadrillas.map(q => [q.id, q]));

    const estadoDe = t => {
      if (!t.activo) return 'inactivo';
      if (!t.cuadrillaId) return 'sinCuadrilla';
      if (!t.colleraId) return 'sinCollera';
      return 'conCollera';
    };

    const activos = trabajadores.filter(t => t.activo);
    const sinCuadrilla = activos.filter(t => !t.cuadrillaId);
    const libresDe = cid => activos.filter(t => t.cuadrillaId === cid && !t.colleraId);
    const cuadrillasActivas = cuadrillas.filter(q => q.activa);
    const colleraActivas = colleras.filter(c => c.activa);
    const incompletas = colleraActivas.filter(c => (c.trabajadores?.length || 0) < 2);
    const cuadrillaConPareja = cuadrillasActivas.find(q => libresDe(q.id).length >= 2);
    const sinPareja = activos.filter(t => t.cuadrillaId && !t.colleraId);

    return { porId, colleraPorId, cuadrillaPorId, estadoDe, activos, sinCuadrilla, libresDe,
      cuadrillasActivas, colleraActivas, incompletas, cuadrillaConPareja, sinPareja };
  }, [trabajadores, cuadrillas, colleras]);

  const { colleraPorId, cuadrillaPorId, estadoDe, activos, sinCuadrilla, libresDe,
    cuadrillasActivas, colleraActivas, incompletas, cuadrillaConPareja, sinPareja } = derivado;

  const siguientePaso = useMemo(() => {
    if (cargando) return null;
    if (activos.length < 2) return { tab: 'trabajadores', texto: 'Registra al menos 2 trabajadores para empezar.' };
    if (!cuadrillasActivas.length) return { tab: 'cuadrillas', texto: 'Crea una cuadrilla para agrupar a tus trabajadores.' };
    if (sinCuadrilla.length) return { tab: 'trabajadores', texto: `Asigna a una cuadrilla a ${sinCuadrilla.length} trabajador${sinCuadrilla.length === 1 ? '' : 'es'} sin cuadrilla.` };
    if (incompletas.length) return { tab: 'colleras', texto: `Completa o desarma ${incompletas.length} collera${incompletas.length === 1 ? '' : 's'} incompleta${incompletas.length === 1 ? '' : 's'}.` };
    if (cuadrillaConPareja) return { tab: 'colleras', texto: `Arma una collera en «${cuadrillaConPareja.nombre}»: hay trabajadores libres para formar una pareja.` };
    if (sinPareja.length) return { tab: 'trabajadores', texto: `${sinPareja.length} trabajador${sinPareja.length === 1 ? '' : 'es'} sin pareja. Muévelo${sinPareja.length === 1 ? '' : 's'} a otra cuadrilla o registra más personal.` };
    return { tab: null, texto: 'La estructura está lista: todos los trabajadores activos están en una collera.' };
  }, [cargando, activos, cuadrillasActivas, sinCuadrilla, incompletas, cuadrillaConPareja, sinPareja]);

  // ---------- Altas ----------
  function crearTrabajador(e) {
    e.preventDefault();
    ejecutar(() => api.post('/trabajadores', {
      rut: form.rut?.trim(), nombres: form.nombres?.trim(),
      apellidos: form.apellidos?.trim(), telefono: form.telefono?.trim() || null
    }), 'Trabajador registrado.', () => setForm({}));
  }

  function crearCuadrilla(e) {
    e.preventDefault();
    ejecutar(() => api.post('/cuadrillas', { nombre: form.nombre?.trim() }), 'Cuadrilla creada.', () => setForm({}));
  }

  // Nombre sugerido para la próxima collera, evitando repetidos.
  const nombreSugerido = useMemo(() => {
    const usados = new Set(colleras.map(c => c.nombre.trim().toLowerCase()));
    let n = colleras.length + 1;
    while (usados.has(`collera ${n}`)) n += 1;
    return `Collera ${n}`;
  }, [colleras]);

  const cuadrillaForm = Number(form.cuadrillaId) || 0;
  const libresForm = cuadrillaForm ? libresDe(cuadrillaForm) : [];
  const idA = Number(form.a) || 0;
  const idB = Number(form.b) || 0;
  const parejaValida = cuadrillaForm && idA && idB && idA !== idB;

  function crearCollera(e) {
    e.preventDefault();
    if (!parejaValida) return;
    ejecutar(() => api.post('/colleras', {
      nombre: (form.nombre?.trim() || nombreSugerido),
      cuadrillaId: cuadrillaForm,
      trabajadorIds: [idA, idB]
    }), 'Collera armada.', () => setForm({}));
  }

  // ---------- Acciones ----------
  function moverTrabajador(t) {
    const destino = Number(sel[`cuad-${t.id}`]);
    if (!destino) return;
    if (t.colleraId || cuadrillas.some(q => q.jefeId === t.id)) {
      const avisos = [];
      if (t.colleraId) avisos.push('saldrá de su collera');
      if (cuadrillas.some(q => q.jefeId === t.id)) avisos.push('dejará de ser jefe de su cuadrilla');
      if (!window.confirm(`${nombre(t)} ${avisos.join(' y ')}. ¿Continuar?`)) return;
    }
    ejecutar(() => api.put(`/trabajadores/${t.id}/cuadrilla`, { cuadrillaId: destino }),
      `${nombre(t)} asignado a la cuadrilla.`);
  }

  const quitarDeCollera = t => ejecutar(
    () => api.put(`/trabajadores/${t.id}/collera`, { colleraId: null }),
    'Trabajador quitado de la collera.'
  );

  function alternarTrabajador(t) {
    if (t.activo && !window.confirm(`¿Desactivar a ${nombre(t)}? Saldrá de su collera y de la jefatura si la tuviera.`)) return;
    ejecutar(() => api.put(`/trabajadores/${t.id}`, { activo: !t.activo }),
      t.activo ? 'Trabajador desactivado.' : 'Trabajador activado.');
  }

  function alternarCuadrilla(q) {
    ejecutar(() => api.put(`/cuadrillas/${q.id}`, { activa: !q.activa }),
      q.activa ? 'Cuadrilla desactivada.' : 'Cuadrilla activada.');
  }

  function alternarCollera(c) {
    if (c.activa && (c.trabajadores?.length || 0) > 0 &&
      !window.confirm(`¿Desactivar «${c.nombre}»? Sus integrantes quedarán sin collera.`)) return;
    ejecutar(() => api.put(`/colleras/${c.id}`, { activa: !c.activa }),
      c.activa ? 'Collera desactivada.' : 'Collera activada.');
  }

  function desarmar(c) {
    if (!window.confirm(`¿Desarmar «${c.nombre}»? Sus integrantes quedarán libres en la cuadrilla.`)) return;
    ejecutar(() => api.put(`/colleras/${c.id}`, { vaciar: true }), 'Collera desarmada.');
  }

  function completar(c, faltan) {
    const nuevos = Array.from({ length: faltan }, (_, i) => Number(sel[`comp-${c.id}-${i}`]) || 0);
    if (nuevos.some(n => !n)) return;
    const existentes = (c.trabajadores || []).map(t => t.id);
    ejecutar(() => api.put(`/colleras/${c.id}`, { trabajadorIds: [...existentes, ...nuevos] }),
      'Collera completada.');
  }

  const agregarACuadrilla = (q) => {
    const id = Number(sel[`add-${q.id}`]);
    if (!id) return;
    ejecutar(() => api.put(`/trabajadores/${id}/cuadrilla`, { cuadrillaId: q.id }), 'Trabajador agregado a la cuadrilla.');
  };

  const designarJefe = (q) => {
    const id = Number(sel[`jefe-${q.id}`]);
    if (!id) return;
    ejecutar(() => api.put(`/cuadrillas/${q.id}/jefe`, { jefeId: id }), 'Jefe de cuadrilla designado.');
  };

  // ---------- Vistas ----------
  function chipEstado(t) {
    const estado = estadoDe(t);
    if (estado === 'inactivo') return <Chip tipo="inactivo">Inactivo</Chip>;
    if (estado === 'sinCuadrilla') return <Chip tipo="alerta">Sin cuadrilla</Chip>;
    const cuad = t.cuadrilla?.nombre || cuadrillaPorId.get(t.cuadrillaId)?.nombre || 'Cuadrilla';
    if (estado === 'sinCollera') return <Chip tipo="info">{cuad} · sin collera</Chip>;
    const col = t.collera?.nombre || colleraPorId.get(t.colleraId)?.nombre || 'Collera';
    return <Chip tipo="ok">{cuad} · {col}</Chip>;
  }

  const orden = { sinCuadrilla: 0, sinCollera: 1, conCollera: 2, inactivo: 3 };
  const trabajadoresOrdenados = [...trabajadores].sort((a, b) =>
    orden[estadoDe(a)] - orden[estadoDe(b)] || nombre(a).localeCompare(nombre(b), 'es'));

  const vistaTrabajadores = <>
    <div className="personal-panel"><h3>Registrar trabajador</h3>
      <form onSubmit={crearTrabajador} className="personal-form">
        <label>Identificador ficticio (RUT en producción)<input required value={form.rut || ''} onChange={e => setForm({ ...form, rut: e.target.value })} /></label>
        <label>Nombres<input required value={form.nombres || ''} onChange={e => setForm({ ...form, nombres: e.target.value })} /></label>
        <label>Apellidos<input required value={form.apellidos || ''} onChange={e => setForm({ ...form, apellidos: e.target.value })} /></label>
        <label>Teléfono (opcional)<input value={form.telefono || ''} onChange={e => setForm({ ...form, telefono: e.target.value })} /></label>
        <button className="personal-primary" disabled={ocupado || cargando}>Registrar trabajador</button>
      </form>
    </div>
    <div className="personal-panel"><h3>Trabajadores ({trabajadores.length})</h3>
      <p className="personal-note">Primero aparecen quienes necesitan una acción. Cada trabajador pasa por: sin cuadrilla → en cuadrilla → en collera.</p>
      {cargando ? <p>Cargando...</p> : !trabajadores.length ? <p>No hay trabajadores registrados todavía.</p> :
        <ul className="personal-lista">{trabajadoresOrdenados.map(t => {
          const otras = cuadrillasActivas.filter(q => q.id !== t.cuadrillaId);
          const clave = `cuad-${t.id}`;
          return <li key={t.id} className="personal-fila">
            <div className="personal-fila-info"><strong>{nombre(t)}</strong>{chipEstado(t)}</div>
            <div className="personal-fila-acciones">
              {t.activo && <div className="personal-inline">
                <select aria-label={`Cuadrilla para ${nombre(t)}`} value={sel[clave] || ''} disabled={ocupado || !otras.length}
                  onChange={e => cambiarSel(clave, e.target.value)}>
                  <option value="">{otras.length ? (t.cuadrillaId ? 'Mover a cuadrilla…' : 'Asignar a cuadrilla…') : 'Sin otras cuadrillas'}</option>
                  {otras.map(q => <option key={q.id} value={q.id}>{q.nombre}</option>)}
                </select>
                <button type="button" disabled={ocupado || !sel[clave]} onClick={() => moverTrabajador(t)}>{t.cuadrillaId ? 'Mover' : 'Asignar'}</button>
              </div>}
              {t.activo && t.colleraId && <button type="button" disabled={ocupado} onClick={() => quitarDeCollera(t)}>Quitar de collera</button>}
              <button type="button" className={t.activo ? 'personal-peligro' : ''} disabled={ocupado} onClick={() => alternarTrabajador(t)}>{t.activo ? 'Desactivar' : 'Activar'}</button>
            </div>
          </li>;
        })}</ul>}
    </div>
  </>;

  const vistaCuadrillas = <>
    <div className="personal-panel"><h3>Crear cuadrilla</h3>
      <form onSubmit={crearCuadrilla} className="personal-form">
        <label>Nombre<input required value={form.nombre || ''} onChange={e => setForm({ ...form, nombre: e.target.value })} /></label>
        <button className="personal-primary" disabled={ocupado || cargando}>Crear cuadrilla</button>
      </form>
      <p className="personal-note">Después de crearla, agrega trabajadores sin cuadrilla desde su tarjeta.</p>
    </div>
    {cargando ? <p>Cargando...</p> : !cuadrillas.length ? <div className="personal-panel"><p>No hay cuadrillas todavía.</p></div> :
      <div className="personal-grid">{cuadrillas.map(q => {
        const miembros = trabajadores.filter(t => t.cuadrillaId === q.id);
        const miembrosActivos = miembros.filter(t => t.activo);
        const jefe = q.jefe || (q.jefeId ? derivado.porId.get(q.jefeId) : null);
        return <article key={q.id} className={`personal-card ${q.activa ? '' : 'inactiva'}`}>
          <header><h4>{q.nombre}</h4>{q.activa ? <Chip tipo="ok">Activa</Chip> : <Chip tipo="inactivo">Inactiva</Chip>}</header>
          <p className="personal-meta">Jefe: <strong>{jefe ? nombre(jefe) : 'Sin designar'}</strong> · {miembros.length} integrante{miembros.length === 1 ? '' : 's'}</p>
          {miembrosActivos.length < 2 && q.activa && <p className="personal-aviso">Necesita al menos 2 trabajadores activos para formar una collera.</p>}
          {miembros.length > 0 && <ul className="personal-miembros">{miembros.map(t => <li key={t.id}>
            <span>{nombre(t)}</span>{chipEstado(t)}
          </li>)}</ul>}
          {q.activa && <>
            <div className="personal-inline">
              <select aria-label={`Agregar trabajador a ${q.nombre}`} value={sel[`add-${q.id}`] || ''} disabled={ocupado || !sinCuadrilla.length}
                onChange={e => cambiarSel(`add-${q.id}`, e.target.value)}>
                <option value="">{sinCuadrilla.length ? 'Agregar trabajador sin cuadrilla…' : 'No hay trabajadores sin cuadrilla'}</option>
                {sinCuadrilla.map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
              </select>
              <button type="button" disabled={ocupado || !sel[`add-${q.id}`]} onClick={() => agregarACuadrilla(q)}>Agregar</button>
            </div>
            <div className="personal-inline">
              <select aria-label={`Jefe de ${q.nombre}`} value={sel[`jefe-${q.id}`] || ''} disabled={ocupado || !miembrosActivos.length}
                onChange={e => cambiarSel(`jefe-${q.id}`, e.target.value)}>
                <option value="">{miembrosActivos.length ? 'Designar jefe entre sus integrantes…' : 'Sin integrantes activos'}</option>
                {miembrosActivos.filter(t => t.id !== q.jefeId).map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
              </select>
              <button type="button" disabled={ocupado || !sel[`jefe-${q.id}`]} onClick={() => designarJefe(q)}>Designar</button>
            </div>
          </>}
          <footer><button type="button" className={q.activa ? 'personal-peligro' : ''} disabled={ocupado} onClick={() => alternarCuadrilla(q)}>{q.activa ? 'Desactivar' : 'Activar'}</button></footer>
        </article>;
      })}</div>}
  </>;

  const colleraOrdenadas = [...colleras].sort((a, b) => {
    const rango = c => !c.activa ? 2 : (c.trabajadores?.length || 0) < 2 ? 0 : 1;
    return rango(a) - rango(b) || a.id - b.id;
  });

  const vistaColleras = <>
    <div className="personal-panel"><h3>Armar collera</h3>
      <form onSubmit={crearCollera} className="personal-form">
        <label>Cuadrilla<select required value={form.cuadrillaId || ''} onChange={e => setForm({ ...form, cuadrillaId: e.target.value, a: '', b: '' })}>
          <option value="">Seleccionar cuadrilla</option>
          {cuadrillasActivas.map(q => {
            const libres = libresDe(q.id).length;
            return <option key={q.id} value={q.id} disabled={libres < 2}>{q.nombre} ({libres} libre{libres === 1 ? '' : 's'})</option>;
          })}
        </select></label>
        <label>Nombre de la collera<input value={form.nombre || ''} placeholder={nombreSugerido} onChange={e => setForm({ ...form, nombre: e.target.value })} /></label>
        <label>Integrante 1<select required disabled={!cuadrillaForm} value={form.a || ''} onChange={e => setForm({ ...form, a: e.target.value })}>
          <option value="">Seleccionar trabajador</option>
          {libresForm.filter(t => t.id !== idB).map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
        </select></label>
        <label>Integrante 2<select required disabled={!cuadrillaForm} value={form.b || ''} onChange={e => setForm({ ...form, b: e.target.value })}>
          <option value="">Seleccionar trabajador</option>
          {libresForm.filter(t => t.id !== idA).map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
        </select></label>
        <button className="personal-primary" disabled={ocupado || cargando || !parejaValida}>Armar collera</button>
      </form>
      <p className="personal-note">Solo se ofrecen trabajadores activos de la cuadrilla elegida que aún no están en otra collera. Una collera siempre tiene exactamente 2 integrantes distintos.</p>
    </div>
    {cargando ? <p>Cargando...</p> : !colleras.length ? <div className="personal-panel"><p>No hay colleras todavía.</p></div> :
      <div className="personal-grid">{colleraOrdenadas.map(c => {
        const integrantes = c.trabajadores || [];
        const faltan = 2 - integrantes.length;
        const libres = libresDe(c.cuadrillaId);
        const incompleta = c.activa && faltan > 0;
        const elegidos = Array.from({ length: Math.max(faltan, 0) }, (_, i) => Number(sel[`comp-${c.id}-${i}`]) || 0);
        const listo = incompleta && elegidos.every(Boolean) && new Set(elegidos).size === elegidos.length;
        return <article key={c.id} className={`personal-card ${c.activa ? '' : 'inactiva'}`}>
          <header><h4>{c.nombre}</h4>
            {!c.activa ? <Chip tipo="inactivo">Inactiva</Chip> : incompleta ? <Chip tipo="alerta">Incompleta {integrantes.length}/2</Chip> : <Chip tipo="ok">Completa 2/2</Chip>}
          </header>
          <p className="personal-meta">Cuadrilla: <strong>{c.cuadrilla?.nombre || cuadrillaPorId.get(c.cuadrillaId)?.nombre || '—'}</strong></p>
          {integrantes.length > 0 && <ul className="personal-miembros">{integrantes.map(t => <li key={t.id}><span>{nombre(t)}</span></li>)}</ul>}
          {incompleta && (libres.length ? <div className="personal-completar">
            {Array.from({ length: faltan }, (_, i) => <select key={i} aria-label={`Integrante faltante ${i + 1} de ${c.nombre}`} disabled={ocupado}
              value={sel[`comp-${c.id}-${i}`] || ''} onChange={e => cambiarSel(`comp-${c.id}-${i}`, e.target.value)}>
              <option value="">Agregar integrante…</option>
              {libres.filter(t => !elegidos.some((x, j) => j !== i && x === t.id)).map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
            </select>)}
            <button type="button" disabled={ocupado || !listo} onClick={() => completar(c, faltan)}>Completar collera</button>
          </div> : <p className="personal-aviso">No hay trabajadores libres en esta cuadrilla. Asigna más personal a la cuadrilla o desarma la collera.</p>)}
          <footer>
            {integrantes.length > 0 && <button type="button" disabled={ocupado} onClick={() => desarmar(c)}>Desarmar</button>}
            <button type="button" className={c.activa ? 'personal-peligro' : ''} disabled={ocupado} onClick={() => alternarCollera(c)}>{c.activa ? 'Desactivar' : 'Activar'}</button>
          </footer>
        </article>;
      })}</div>}
  </>;

  return <section className="personal">
    <div className="personal-top"><div><h2>Gestión de personal</h2><p>Trabajadores, cuadrillas y colleras agrícolas</p></div>
      <button type="button" onClick={cargar} disabled={cargando || ocupado}><RefreshCw size={17} /> Actualizar</button></div>
    <div className="personal-stats">
      <article><Users /><strong>{activos.length}</strong><span>Trabajadores activos</span></article>
      <article><UsersRound /><strong>{cuadrillasActivas.length}</strong><span>Cuadrillas activas</span></article>
      <article><UserRoundCheck /><strong>{colleraActivas.length}</strong><span>Colleras activas</span></article>
    </div>
    {siguientePaso && <div className={`personal-guia ${siguientePaso.tab ? '' : 'completa'}`}>
      <div><span className="personal-guia-titulo">{siguientePaso.tab ? 'Siguiente paso' : 'Todo en orden'}</span><p>{siguientePaso.texto}</p></div>
      {siguientePaso.tab && siguientePaso.tab !== tab && <button type="button" onClick={() => { setTab(siguientePaso.tab); setForm({}); setSel({}); }}>
        Ir a {PESTANAS.find(p => p.id === siguientePaso.tab).etiqueta.toLowerCase()} <ChevronRight size={16} /></button>}
    </div>}
    {error && <p role="alert" className="personal-error">{error}</p>}
    {exito && <p role="status" className="personal-exito">{exito}</p>}
    <div className="personal-tabs" role="tablist">
      {PESTANAS.map((p, i) => <button key={p.id} type="button" role="tab" aria-selected={tab === p.id} className={tab === p.id ? 'seleccionada' : ''}
        onClick={() => { setTab(p.id); setForm({}); setSel({}); setError(''); setExito(''); }}><span className="personal-tab-num">{i + 1}</span>{p.etiqueta}</button>)}
    </div>
    {tab === 'trabajadores' && vistaTrabajadores}
    {tab === 'cuadrillas' && vistaCuadrillas}
    {tab === 'colleras' && vistaColleras}
  </section>;
}