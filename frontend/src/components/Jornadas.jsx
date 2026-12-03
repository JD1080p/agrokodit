import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, RefreshCw, LockKeyhole, Users, Scale } from 'lucide-react';
import api from '../services/api';
import './Jornadas.css';

const errorTexto = (e) => e.response?.data?.error || 'No fue posible completar la operación. Comprueba el servidor.';
const fechaLocal = (iso) => iso ? iso.slice(0, 10) : '';
const fechaHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const nombre = (t) => `${t.nombres} ${t.apellidos}`;
const kilosFormato = (n) => Number(n).toLocaleString('es-CL', {minimumFractionDigits:2,maximumFractionDigits:2});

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
  const [kilos, setKilos] = useState({});
  const [notas, setNotas] = useState({});
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');

  const cargar = useCallback(async (idPreferido) => {
    setCargando(true);
    try {
      const [j,c,q] = await Promise.all([api.get('/jornadas'),api.get('/cuarteles'),api.get('/cuadrillas')]);
      setJornadas(j.data); setCuarteles(c.data); setCuadrillas(q.data);
      const id = idPreferido || seleccion || (j.data[0]?.id ? String(j.data[0].id) : '');
      if (id && j.data.some(x => String(x.id) === String(id))) {
        const r = await api.get(`/jornadas/${id}`);
        setDetalle(r.data); setSeleccion(String(id));
      } else { setDetalle(null); setSeleccion(''); }
      setError('');
    } catch (e) { setError(errorTexto(e)); }
    finally { setCargando(false); }
  }, [seleccion]);

  useEffect(() => { cargar(); }, []); // carga inicial

  async function elegir(id) {
    setSeleccion(String(id)); setError(''); setExito('');
    try { const r = await api.get(`/jornadas/${id}`); setDetalle(r.data); }
    catch(e) { setError(errorTexto(e)); }
  }

  async function operar(fn, mensaje, id) {
    setOcupado(true); setError(''); setExito('');
    try { await fn(); await cargar(id || seleccion); setExito(mensaje); }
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
  const colleras = detalle?.cuadrilla?.colleras || [];
  const asistencias = detalle?.asistencias || [];
  const producciones = detalle?.producciones || [];
  const presentes = asistencias.filter(a=>a.presente).length;
  const totalKilos = producciones.reduce((s,p)=>s+Number(p.kilos),0);
  const resumen = useMemo(() => ({total:jornadas.length,abiertas:jornadas.filter(j=>j.estado==='ABIERTA').length,cerradas:jornadas.filter(j=>j.estado==='CERRADA').length}),[jornadas]);
  const abierta = detalle?.estado === 'ABIERTA';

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
            <label>Cuartel<select required value={form.cuartelId} onChange={e=>setForm({...form,cuartelId:e.target.value})}><option value="">Seleccionar cuartel</option>{cuarteles.map(c=><option key={c.id} value={c.id}>{c.nombre} (#{c.id})</option>)}</select></label>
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
            <div className="jornadas-resumen"><span><Users size={16}/> {presentes} presentes / {asistencias.length} registrados</span><span><Scale size={16}/> {kilosFormato(totalKilos)} kg</span></div>
          </div>
          <div className="jornadas-panel"><h3>Control de asistencia</h3>
            {!trabajadores.length && <p>Esta cuadrilla no tiene trabajadores asignados.</p>}
            {trabajadores.map(t=>{const a=asistencias.find(x=>x.trabajadorId===t.id);return <div className="jornadas-item" key={t.id}>
              <div><strong>{nombre(t)}</strong><small>{a ? (a.presente?'Presente':'Ausente') : 'Sin registrar'}</small></div>
              <div className="jornadas-actions">
                <button type="button" disabled={!abierta||ocupado||!t.activo||!puedeRegistrar} onClick={()=>operar(()=>api.put(`/jornadas/${detalle.id}/asistencia`,{trabajadorId:t.id,presente:true}),'Asistencia actualizada.')}>Presente</button>
                <button type="button" disabled={!abierta||ocupado||!t.activo||!puedeRegistrar} onClick={()=>operar(()=>api.put(`/jornadas/${detalle.id}/asistencia`,{trabajadorId:t.id,presente:false}),'Asistencia actualizada.')}>Ausente</button>
              </div>
            </div>})}
          </div>
          <div className="jornadas-panel"><h3>Producción por collera</h3>
            {!colleras.length && <p>Esta cuadrilla no tiene colleras asignadas.</p>}
            {colleras.map(c=>{const p=producciones.find(x=>x.colleraId===c.id);const clave=`${detalle.id}-${c.id}`;return <form className="jornadas-produccion" key={c.id} onSubmit={e=>{e.preventDefault(); if(!puedeRegistrar) return; operar(()=>api.put(`/jornadas/${detalle.id}/produccion`,{colleraId:c.id,kilos:kilos[clave] ?? String(p?.kilos ?? ''),observacion:notas[clave]||''}),'Producción actualizada.');}}>
              <div><strong>{c.nombre}</strong><small>Registrado: {p ? `${kilosFormato(p.kilos)} kg` : 'Sin producción'}</small></div>
              <input aria-label={`Kilos de ${c.nombre}`} type="number" min="0" step="0.01" required disabled={!abierta||ocupado||!puedeRegistrar} placeholder="Kilos" value={kilos[clave] ?? String(p?.kilos ?? '')} onChange={e=>setKilos({...kilos,[clave]:e.target.value})}/>
              <button type="submit" disabled={!abierta||ocupado||!puedeRegistrar}>Guardar</button>
            </form>})}
          </div>
          {puedeCerrar && (
            <div className="jornadas-panel"><h3>Cierre de jornada</h3><p>Antes de cerrar, registra la asistencia de todos los trabajadores activos de la cuadrilla. El cierre impide nuevas modificaciones ordinarias.</p>
              <button type="button" className="jornadas-primary" disabled={!abierta||ocupado} onClick={()=>{if(window.confirm('¿Cerrar esta jornada? No podrás modificar asistencia ni producción después.')) operar(()=>api.put(`/jornadas/${detalle.id}/cerrar`),'Jornada cerrada.');}}><LockKeyhole size={16}/> {abierta?'Cerrar jornada':'Jornada cerrada'}</button>
            </div>
          )}
        </>}
      </div>
    </div>
  </section>;
}