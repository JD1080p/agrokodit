import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, RefreshCw, LockKeyhole, Users, Scale, Check, Circle } from 'lucide-react';
import api from '../services/api';
import './Jornadas.css';

const errorTexto = (e) => e.response?.data?.error || 'No fue posible completar la operación. Comprueba el servidor.';
const fechaLocal = (iso) => iso ? iso.slice(0, 10) : '';
const fechaHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const nombre = (t) => `${t.nombres} ${t.apellidos}`;
const kilosFormato = (n) => Number(n).toLocaleString('es-CL', {minimumFractionDigits:2,maximumFractionDigits:2});
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Valores guardados de una producción, como texto para los campos del formulario.
const guardados = (p) => ({
  kilos: p ? String(p.kilos) : '',
  calidad: p?.calidad ?? '',
  perdidasKilos: p?.perdidasKilos != null ? String(p.perdidasKilos) : '',
  observacion: p?.observacion ?? ''
});

const mismoNumero = (a, b) => (a === '' || b === '') ? a === b : Number(a) === Number(b);

export default function Jornadas({
  puedeCrear = false,
  puedeRegistrar = false,
  puedeCerrar = false
}) {
  const [jornadas, setJornadas] = useState([]);
  const [cuarteles, setCuarteles] = useState([]);
  const [cuadrillas, setCuadrillas] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [seleccion, setSeleccion] = useState('');
  const [form, setForm] = useState({fecha:fechaHoy(),cuartelId:'',cuadrillaId:'',observacion:''});
  const [borradores, setBorradores] = useState({});
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');

  const cargar = useCallback(async (idPreferido) => {
    setCargando(true);
    try {
      const [j, c, q] = await Promise.all([
        api.get('/jornadas'),
        api.get('/cuarteles'),
        puedeCrear ? api.get('/cuadrillas') : Promise.resolve({ data: [] })
      ]);
      setJornadas(j.data); setCuarteles(c.data); setCuadrillas(q.data);
      const id = idPreferido || seleccion || (j.data[0]?.id ? String(j.data[0].id) : '');
      if (id && j.data.some(x => String(x.id) === String(id))) {
        const r = await api.get(`/jornadas/${id}`);
        setDetalle(r.data); setSeleccion(String(id));
      } else { setDetalle(null); setSeleccion(''); }
      setError('');
    } catch (e) { setError(errorTexto(e)); }
    finally { setCargando(false); }
  }, [seleccion, puedeCrear]);

  useEffect(() => { cargar(); }, []); // carga inicial

  async function elegir(id) {
    setSeleccion(String(id)); setError(''); setExito('');
    try { const r = await api.get(`/jornadas/${id}`); setDetalle(r.data); }
    catch(e) { setError(errorTexto(e)); }
  }

  async function operar(fn, mensaje, id, alExito) {
    setOcupado(true); setError(''); setExito('');
    try { await fn(); await cargar(id || seleccion); setExito(mensaje); if (alExito) alExito(); }
    catch(e) { setError(errorTexto(e)); }
    finally { setOcupado(false); }
  }

  async function crear(e) {
    e.preventDefault();
    if (!puedeCrear) return;
    const body = {fecha:form.fecha,cuartelId:Number(form.cuartelId),cuadrillaId:Number(form.cuadrillaId),observacion:form.observacion};
    setOcupado(true); setError(''); setExito('');
    try {
      const r = await api.post('/jornadas', body);
      await cargar(String(r.data.id));
      setExito('Jornada creada correctamente.');
    } catch(e) { setError(errorTexto(e)); }
    finally { setOcupado(false); }
  }

  const trabajadores = detalle?.cuadrilla?.trabajadores || [];
  const asistencias = detalle?.asistencias || [];
  const producciones = detalle?.producciones || [];
  const colleras = (detalle?.cuadrilla?.colleras || []).filter(c => c.activa !== false || producciones.some(p => p.colleraId === c.id));
  const presentes = asistencias.filter(a=>a.presente).length;
  const totalKilos = producciones.reduce((s,p)=>s+Number(p.kilos),0);
  const resumen = useMemo(() => ({total:jornadas.length,abiertas:jornadas.filter(j=>j.estado==='ABIERTA').length,cerradas:jornadas.filter(j=>j.estado==='CERRADA').length}),[jornadas]);
  const abierta = detalle?.estado === 'ABIERTA';

  // ---- Producción por collera: valores, estado y cambios sin guardar ----
  const claveDe = (c) => `${detalle?.id}-${c.id}`;
  const prodDe = (c) => producciones.find(x => x.colleraId === c.id);
  const valoresDe = (c) => ({ ...guardados(prodDe(c)), ...(borradores[claveDe(c)] || {}) });

  // 'vacia' (sin datos) | 'guardada' | 'sin-guardar'
  function estadoProduccion(c) {
    const p = prodDe(c);
    const v = valoresDe(c);
    const g = guardados(p);
    if (!p) {
      const hayDatos = v.kilos !== '' || v.calidad.trim() !== '' || v.perdidasKilos !== '' || v.observacion.trim() !== '';
      return hayDatos ? 'sin-guardar' : 'vacia';
    }
    const igual = mismoNumero(v.kilos, g.kilos) && mismoNumero(v.perdidasKilos, g.perdidasKilos)
      && v.calidad.trim() === g.calidad.trim() && v.observacion.trim() === g.observacion.trim();
    return igual ? 'guardada' : 'sin-guardar';
  }

  const integrantesDe = (c) => trabajadores.filter(t => t.colleraId === c.id);
  const colleraLista = (c) => {
    const ints = integrantesDe(c);
    return ints.length === 2 && ints.every(t => t.activo);
  };

  function cambiarCampo(c, campo, valor) {
    const clave = claveDe(c);
    setBorradores(prev => ({ ...prev, [clave]: { ...(prev[clave] || {}), [campo]: valor } }));
  }

  function guardarProduccion(ev, c) {
    ev.preventDefault();
    if (!puedeRegistrar) return;
    const v = valoresDe(c);
    operar(() => api.put(`/jornadas/${detalle.id}/produccion`, {
      colleraId: c.id,
      kilos: v.kilos,
      observacion: v.observacion,
      calidad: v.calidad,
      perdidasKilos: v.perdidasKilos
    }), `Producción de ${c.nombre} guardada.`, undefined, () => {
      setBorradores(prev => { const sig = { ...prev }; delete sig[claveDe(c)]; return sig; });
    });
  }

  // ---- Checklist de cierre ----
  const activos = trabajadores.filter(t => t.activo);
  const conAsistencia = activos.filter(t => asistencias.some(a => a.trabajadorId === t.id));
  const pendientesAsistencia = activos.length - conAsistencia.length;
  const sinGuardar = colleras.filter(c => estadoProduccion(c) === 'sin-guardar').length;
  const sinProduccion = colleras.filter(c => colleraLista(c) && !prodDe(c)).length;

  const checklist = [
    {
      ok: activos.length > 0 && pendientesAsistencia === 0,
      texto: activos.length === 0
        ? 'La cuadrilla no tiene trabajadores activos'
        : pendientesAsistencia === 0
          ? `Asistencia completa (${activos.length}/${activos.length})`
          : `Falta registrar asistencia de ${plural(pendientesAsistencia, 'trabajador', 'trabajadores')} (${conAsistencia.length}/${activos.length})`
    },
    {
      ok: producciones.length > 0,
      texto: producciones.length > 0
        ? `${plural(producciones.length, 'producción guardada', 'producciones guardadas')}`
        : 'Guarda al menos 1 producción'
    },
    {
      ok: sinGuardar === 0,
      texto: sinGuardar === 0
        ? 'Sin cambios pendientes de guardar'
        : `${plural(sinGuardar, 'collera tiene', 'colleras tienen')} cambios sin guardar`
    }
  ];
  const puedeCerrarAhora = checklist.every(i => i.ok);

  return <section className="jornadas">
    <div className="jornadas-head"><div><h2>Jornadas agrícolas</h2><p>Asistencia, producción y cierre de cosechas</p></div>
      <button type="button" disabled={ocupado || cargando} onClick={()=>cargar()}><RefreshCw size={16}/> Actualizar</button></div>
    <div className="jornadas-stats">
      <article><CalendarDays/><strong>{resumen.total}</strong><span>Jornadas</span></article>
      <article><Users/><strong>{resumen.abiertas}</strong><span>Abiertas</span></article>
      <article><LockKeyhole/><strong>{resumen.cerradas}</strong><span>Cerradas</span></article>
    </div>
    {error && <p className="jornadas-error" role="alert">{error}</p>}
    {exito && <p className="jornadas-ok" role="status">{exito}</p>}
    <div className="jornadas-layout">
      <div className="jornadas-col">
        {puedeCrear && (
          <form className="jornadas-panel" onSubmit={crear}>
            <h3>Nueva jornada</h3>
            <label>Fecha<input type="date" required value={form.fecha} onChange={e=>setForm({...form,fecha:e.target.value})}/></label>
            <label>Cuartel<select required value={form.cuartelId} onChange={e=>setForm({...form,cuartelId:e.target.value})}><option value="">Seleccionar cuartel</option>{cuarteles.map(c=><option key={c.id} value={c.id}>{c.huerto?.nombre ? `${c.huerto.nombre} · ` : ""}{c.nombre} (#{c.id})</option>)}</select></label>
            <label>Cuadrilla<select required value={form.cuadrillaId} onChange={e=>setForm({...form,cuadrillaId:e.target.value})}><option value="">Seleccionar cuadrilla</option>{cuadrillas.filter(q=>q.activa).map(q=><option key={q.id} value={q.id}>{q.nombre}</option>)}</select></label>
            <label>Observación<textarea rows="2" value={form.observacion} onChange={e=>setForm({...form,observacion:e.target.value})} placeholder="Opcional"/></label>
            <button className="jornadas-primary" type="submit" disabled={ocupado || cargando}>Crear jornada</button>
          </form>
        )}
        <div className="jornadas-panel"><h3>Jornadas registradas</h3>
          {cargando && <p>Cargando...</p>}
          {!cargando && !jornadas.length && <p>Aún no hay jornadas.</p>}
          <div className="jornadas-lista">{jornadas.map(j=><button type="button" key={j.id} className={String(j.id)===seleccion?'elegida':''} onClick={()=>elegir(j.id)}>
            <span><strong>Jornada #{j.id}</strong><small>{fechaLocal(j.fecha)} · {j.cuartel?.nombre || `Cuartel #${j.cuartelId}`}</small></span><em className={j.estado==='ABIERTA'?'abierta':'cerrada'}>{j.estado}</em>
          </button>)}</div>
        </div>
      </div>
      <div className="jornadas-col">
        {!detalle ? <div className="jornadas-panel"><h3>Detalle de jornada</h3><p>Selecciona una jornada para administrar la asistencia y la producción.</p></div> : <>
          <div className="jornadas-panel"><div className="jornadas-title"><h3>Jornada #{detalle.id}</h3><em className={abierta?'abierta':'cerrada'}>{detalle.estado}</em></div>
            <p>{fechaLocal(detalle.fecha)} · {detalle.cuartel?.nombre} · {detalle.cuadrilla?.nombre}</p>
            {!abierta && detalle.cerradaEn && <p>Cerrada el {fechaLocal(detalle.cerradaEn)}.</p>}
            <div className="jornadas-resumen"><span><Users size={16}/> {presentes} presentes / {asistencias.length} registrados</span><span><Scale size={16}/> {kilosFormato(totalKilos)} kg</span></div>
          </div>
          <div className="jornadas-panel"><h3>Control de asistencia</h3>
            {!trabajadores.length && <p>Esta cuadrilla no tiene trabajadores asignados.</p>}
            {trabajadores.map(t=>{
              const a = asistencias.find(x=>x.trabajadorId===t.id);
              const deshabilitado = !abierta||ocupado||!t.activo||!puedeRegistrar;
              return <div className="jornadas-item" key={t.id}>
                <div><strong>{nombre(t)}</strong><small>{!t.activo ? 'Inactivo' : a ? (a.presente?'Presente':'Ausente') : 'Sin registrar'}</small></div>
                <div className="jornadas-actions">
                  <button type="button" className={a?.presente === true ? 'activo-presente' : ''} aria-pressed={a?.presente === true} disabled={deshabilitado} onClick={()=>operar(()=>api.put(`/jornadas/${detalle.id}/asistencia`,{trabajadorId:t.id,presente:true}),'Asistencia actualizada.')}>Presente</button>
                  <button type="button" className={a?.presente === false ? 'activo-ausente' : ''} aria-pressed={a?.presente === false} disabled={deshabilitado} onClick={()=>operar(()=>api.put(`/jornadas/${detalle.id}/asistencia`,{trabajadorId:t.id,presente:false}),'Asistencia actualizada.')}>Ausente</button>
                </div>
              </div>;
            })}
          </div>
          <div className="jornadas-panel"><h3>Producción por collera</h3>
            {!colleras.length && <p>Esta cuadrilla no tiene colleras asignadas.</p>}
            {colleras.map(c=>{
              const p = prodDe(c);
              const v = valoresDe(c);
              const estado = estadoProduccion(c);
              const lista = colleraLista(c);
              const ints = integrantesDe(c);
              const bloqueado = !abierta || ocupado || !puedeRegistrar || !lista;
              const id = `prod-${claveDe(c)}`;
              return <form className={`jornadas-produccion ${estado}`} key={c.id} onSubmit={ev=>guardarProduccion(ev, c)}>
                <div className="jornadas-produccion-top">
                  <div className="jornadas-produccion-cabecera">
                    <strong>{c.nombre}</strong>
                    <small>{ints.length ? ints.map(nombre).join(' · ') : 'Sin integrantes'}</small>
                  </div>
                  {estado === 'guardada' && <span className="jornadas-badge guardado">Guardada</span>}
                  {estado === 'sin-guardar' && <span className="jornadas-badge pendiente">Sin guardar</span>}
                  {estado === 'vacia' && <span className="jornadas-badge vacio">Sin producción</span>}
                </div>
                {!lista && <p className="jornadas-aviso">Esta collera no está completa: necesita 2 trabajadores activos. Corrígelo en Gestión de personal.</p>}
                <div className="jornadas-produccion-campos">
                  <label htmlFor={`${id}-kilos`}>Kilos *
                    <input id={`${id}-kilos`} type="number" inputMode="decimal" min="0" step="0.01" required disabled={bloqueado} placeholder="0,00" value={v.kilos} onChange={ev=>cambiarCampo(c,'kilos',ev.target.value)}/>
                  </label>
                  <label htmlFor={`${id}-calidad`}>Calidad
                    <input id={`${id}-calidad`} type="text" maxLength={40} disabled={bloqueado} placeholder="Opcional" value={v.calidad} onChange={ev=>cambiarCampo(c,'calidad',ev.target.value)}/>
                  </label>
                  <label htmlFor={`${id}-perdidas`}>Pérdidas (kg)
                    <input id={`${id}-perdidas`} type="number" inputMode="decimal" min="0" step="0.01" disabled={bloqueado} placeholder="Opcional" value={v.perdidasKilos} onChange={ev=>cambiarCampo(c,'perdidasKilos',ev.target.value)}/>
                  </label>
                  <label htmlFor={`${id}-obs`}>Observación
                    <input id={`${id}-obs`} type="text" maxLength={200} disabled={bloqueado} placeholder="Opcional" value={v.observacion} onChange={ev=>cambiarCampo(c,'observacion',ev.target.value)}/>
                  </label>
                </div>
                <div className="jornadas-produccion-accion">
                  {p && estado === 'guardada' && <small>Registrado: {kilosFormato(p.kilos)} kg</small>}
                  <button type="submit" disabled={bloqueado || estado !== 'sin-guardar' || v.kilos === ''}>Guardar producción</button>
                </div>
              </form>;
            })}
          </div>
          {puedeCerrar && (
            <div className="jornadas-panel"><h3>Cierre de jornada</h3>
              {abierta ? <>
                <p>Revisa que todo esté listo. Una vez cerrada no podrás modificar asistencia ni producción.</p>
                <ul className="jornadas-checklist" aria-label="Requisitos para cerrar la jornada">
                  {checklist.map((i, n) => <li key={n} className={i.ok ? 'ok' : 'falta'}>
                    {i.ok ? <Check size={16}/> : <Circle size={16}/>}<span>{i.texto}</span>
                  </li>)}
                </ul>
                {sinProduccion > 0 && <p className="jornadas-aviso">Aviso: {plural(sinProduccion, 'collera completa aún no tiene', 'colleras completas aún no tienen')} producción. No bloquea el cierre.</p>}
              </> : <p>Esta jornada ya está cerrada.</p>}
              <button type="button" className="jornadas-primary" disabled={!abierta||ocupado||!puedeCerrarAhora} onClick={()=>{if(window.confirm('¿Cerrar esta jornada? No podrás modificar asistencia ni producción después.')) operar(()=>api.put(`/jornadas/${detalle.id}/cerrar`),'Jornada cerrada.');}}><LockKeyhole size={16}/> {abierta?'Cerrar jornada':'Jornada cerrada'}</button>
              {abierta && !puedeCerrarAhora && <small className="jornadas-ayuda">Completa los requisitos marcados para habilitar el cierre.</small>}
            </div>
          )}
        </>}
      </div>
    </div>
  </section>;
}