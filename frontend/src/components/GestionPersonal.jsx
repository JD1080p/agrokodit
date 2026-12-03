import { useCallback, useEffect, useState } from 'react';
import { Users, UsersRound, UserRoundCheck, RefreshCw } from 'lucide-react';
import api from '../services/api';
import './GestionPersonal.css';

const inicial = { trabajadores: [], cuadrillas: [], colleras: [] };
const nombre = t => `${t.nombres} ${t.apellidos}`;
const msgError = e => e.response?.data?.error || 'No se pudo completar la operación. Revisa la conexión con el backend.';

export default function GestionPersonal() {
  const [datos, setDatos] = useState(inicial);
  const [tab, setTab] = useState('trabajadores');
  const [form, setForm] = useState({});
  const [asignacion, setAsignacion] = useState({});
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

  async function ejecutar(accion, mensaje) {
    setOcupado(true); setError(''); setExito('');
    try {
      await accion();
      await cargar();
      setExito(mensaje);
      setForm({});
      setAsignacion({});
    } catch (e) { setError(msgError(e)); }
    finally { setOcupado(false); }
  }

  function guardar(e) {
    e.preventDefault();
    if (tab === 'trabajadores') {
      ejecutar(() => api.post('/trabajadores', {
        rut: form.rut?.trim(), nombres: form.nombres?.trim(),
        apellidos: form.apellidos?.trim(), telefono: form.telefono?.trim() || null
      }), 'Trabajador registrado.');
    } else if (tab === 'cuadrillas') {
      ejecutar(() => api.post('/cuadrillas', { nombre: form.nombre?.trim() }), 'Cuadrilla creada.');
    } else {
      ejecutar(() => api.post('/colleras', {
        nombre: form.nombre?.trim(), cuadrillaId: Number(form.cuadrillaId)
      }), 'Collera creada.');
    }
  }

  function asignar(e) {
    e.preventDefault();
    const trabajadorId = Number(asignacion.trabajadorId);
    if (asignacion.tipo === 'cuadrilla') {
      ejecutar(() => api.put(`/trabajadores/${trabajadorId}/cuadrilla`, {
        cuadrillaId: Number(asignacion.destinoId)
      }), 'Trabajador asignado a la cuadrilla.');
    } else if (asignacion.tipo === 'collera') {
      ejecutar(() => api.put(`/trabajadores/${trabajadorId}/collera`, {
        colleraId: Number(asignacion.destinoId)
      }), 'Trabajador asignado a la collera.');
    } else {
      ejecutar(() => api.put(`/cuadrillas/${Number(asignacion.destinoId)}/jefe`, {
        jefeId: trabajadorId
      }), 'Jefe de cuadrilla asignado.');
    }
  }

  const elegida = datos.trabajadores.find(t => t.id === Number(asignacion.trabajadorId));
  const destinos = asignacion.tipo === 'collera'
    ? datos.colleras.filter(c => c.activa && elegida?.cuadrillaId === c.cuadrillaId)
    : datos.cuadrillas.filter(c => c.activa && (asignacion.tipo !== 'jefe' || elegida?.cuadrillaId === c.id));
  const activos = datos.trabajadores.filter(t => t.activo);

  return <section className="personal">
    <div className="personal-top"><div><h2>Gestión de personal</h2><p>Trabajadores, cuadrillas y colleras agrícolas</p></div>
      <button type="button" onClick={cargar} disabled={cargando || ocupado}><RefreshCw size={17}/> Actualizar</button></div>
    <div className="personal-stats">
      <article><Users/><strong>{activos.length}</strong><span>Trabajadores activos</span></article>
      <article><UsersRound/><strong>{datos.cuadrillas.filter(c => c.activa).length}</strong><span>Cuadrillas activas</span></article>
      <article><UserRoundCheck/><strong>{datos.colleras.filter(c => c.activa).length}</strong><span>Colleras activas</span></article>
    </div>
    {error && <p role="alert" className="personal-error">{error}</p>}
    {exito && <p role="status" className="personal-exito">{exito}</p>}
    <div className="personal-tabs">
      {['trabajadores','cuadrillas','colleras'].map(k => <button key={k} type="button" className={tab === k ? 'seleccionada' : ''}
        onClick={() => { setTab(k); setForm({}); setError(''); setExito(''); }}>{k[0].toUpperCase()+k.slice(1)}</button>)}
    </div>
    <div className="personal-panel"><h3>Nuevo registro</h3>
      <form onSubmit={guardar} className="personal-form">
        {tab === 'trabajadores' ? <>
          <label>Identificador ficticio (RUT en producción)<input required value={form.rut || ''} onChange={e => setForm({...form,rut:e.target.value})}/></label>
          <label>Nombres<input required value={form.nombres || ''} onChange={e => setForm({...form,nombres:e.target.value})}/></label>
          <label>Apellidos<input required value={form.apellidos || ''} onChange={e => setForm({...form,apellidos:e.target.value})}/></label>
          <label>Teléfono (opcional)<input value={form.telefono || ''} onChange={e => setForm({...form,telefono:e.target.value})}/></label>
        </> : <>
          <label>Nombre<input required value={form.nombre || ''} onChange={e => setForm({...form,nombre:e.target.value})}/></label>
          {tab === 'colleras' && <label>Cuadrilla<select required value={form.cuadrillaId || ''} onChange={e => setForm({...form,cuadrillaId:e.target.value})}>
            <option value="">Seleccionar cuadrilla</option>{datos.cuadrillas.filter(c => c.activa).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select></label>}
        </>}
        <button className="personal-primary" disabled={ocupado || cargando}>Guardar registro</button>
      </form>
    </div>
    <div className="personal-panel"><h3>Asignaciones</h3>
      <form onSubmit={asignar} className="personal-form">
        <label>Operación<select required value={asignacion.tipo || ''} onChange={e => setAsignacion({tipo:e.target.value})}>
          <option value="">Seleccionar operación</option><option value="cuadrilla">Asignar a cuadrilla</option>
          <option value="collera">Asignar a collera</option><option value="jefe">Designar jefe</option>
        </select></label>
        <label>Trabajador<select required value={asignacion.trabajadorId || ''} onChange={e => setAsignacion({...asignacion,trabajadorId:e.target.value,destinoId:''})}>
          <option value="">Seleccionar trabajador</option>{activos.map(t => <option key={t.id} value={t.id}>{nombre(t)}</option>)}
        </select></label>
        <label>{asignacion.tipo === 'collera' ? 'Collera' : 'Cuadrilla'}<select required value={asignacion.destinoId || ''} onChange={e => setAsignacion({...asignacion,destinoId:e.target.value})}>
          <option value="">Seleccionar destino</option>{destinos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
        </select></label>
        <button className="personal-primary" disabled={ocupado || cargando || !asignacion.tipo || !asignacion.trabajadorId}>Confirmar asignación</button>
      </form>
      <p className="personal-note">Para formar una collera, asigna primero ambos trabajadores a su cuadrilla. El backend controla el máximo de dos integrantes.</p>
    </div>
    <div className="personal-panel"><h3>Registros existentes</h3>
      {cargando ? <p>Cargando...</p> : <div className="personal-table"><table><thead><tr><th>ID</th><th>Nombre</th><th>Detalle</th><th>Estado</th></tr></thead><tbody>
        {datos[tab].map(item => <tr key={item.id}><td>#{item.id}</td>
          <td>{tab === 'trabajadores' ? nombre(item) : item.nombre}</td>
          <td>{tab === 'trabajadores' ? `Cuadrilla: ${item.cuadrilla?.nombre || 'Sin asignar'} · Collera: ${item.collera?.nombre || 'Sin asignar'}`
            : tab === 'cuadrillas' ? `Jefe: ${item.jefe ? nombre(item.jefe) : 'Sin designar'} · ${item.trabajadores?.length || 0} trabajadores`
            : `Cuadrilla: ${item.cuadrilla?.nombre || '—'} · ${item.trabajadores?.length || 0}/2 integrantes`}</td>
          <td>{item.activo ?? item.activa ? 'Activo' : 'Inactivo'}</td></tr>)}
      </tbody></table>{datos[tab].length === 0 && <p>No hay registros todavía.</p>}</div>}
    </div>
  </section>;
}
