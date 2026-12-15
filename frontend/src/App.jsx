import GestionPersonal from "./components/GestionPersonal";
import GestionUsuarios from "./components/GestionUsuarios";
import Jornadas from "./components/Jornadas";
import Reportes from "./components/Reportes";
import { useEffect, useState } from "react";
import {
  Sprout,
  Building2,
  Map,
  Trees,
  LayoutDashboard,
  RefreshCw,
  Plus,
  AlertCircle,
  Pencil,
  Trash2,
  X,
  Users,
  UserCog,
  CalendarDays,
  ChartColumnIncreasing
} from "lucide-react";

import api from "./services/api";
import Organizacion from "./components/Organizacion";
import "./App.css";

const modulos = {
  empresas: {
    titulo: "Empresas",
    icono: Building2,
    endpoint: "/empresas"
  },
  predios: {
    titulo: "Predios",
    icono: Map,
    endpoint: "/predios"
  },
  huertos: {
    titulo: "Huertos",
    icono: Trees,
    endpoint: "/huertos"
  },
  cuarteles: {
    titulo: "Cuarteles",
    icono: Sprout,
    endpoint: "/cuarteles"
  }
};

const inicial = {
  empresas: [],
  predios: [],
  huertos: [],
  cuarteles: []
};

function App({ usuario, cerrarSesion }) {
  // Cálculo de permisos según el rol del usuario
  const esAdmin = usuario?.rol === "ADMIN";
  const gestionaPersonal = [
    "ADMIN",
    "SUPERVISOR"
  ].includes(usuario?.rol);
  const puedeCrearJornadas = gestionaPersonal;
  const puedeRegistrarProduccion = [
    "ADMIN",
    "SUPERVISOR",
    "OPERADOR"
  ].includes(usuario?.rol);

  const [vista, setVista] = useState(esAdmin ? "modulos" : "organizacion");
  const [editandoId, setEditandoId] = useState(null);
  const [datos, setDatos] = useState(inicial);
  const [modulo, setModulo] = useState("empresas");
  const [formulario, setFormulario] = useState({});
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargarDatos() {
    setCargando(true);
    setError("");

    try {
      const respuestas = await Promise.all(
        Object.values(modulos).map((m) =>
          api.get(m.endpoint)
        )
      );

      const resultado = {};

      Object.keys(modulos).forEach((clave, i) => {
        resultado[clave] = respuestas[i].data;
      });

      setDatos(resultado);
    } catch {
      setError(
        "No se pudo conectar con la API. Comprueba que Express esté funcionando."
      );
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  function cambiarModulo(clave) {
    setVista("modulos");
    setModulo(clave);
    setFormulario({});
    setEditandoId(null);
    setError("");
    setMensaje("");
  }

  function actualizar(campo, valor) {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor
    }));
  }

  function comenzarEdicion(item) {
    setEditandoId(item.id);

    const copia = { ...item };

    delete copia.empresa;
    delete copia.predio;
    delete copia.huerto;
    delete copia.huertos;
    delete copia.predios;
    delete copia.cuarteles;

    setFormulario(copia);
    setError("");
    setMensaje("");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  function cancelarEdicion() {
    setEditandoId(null);
    setFormulario({});
  }

  async function eliminarRegistro(item) {
    const confirmar = window.confirm(
      `¿Seguro que deseas eliminar "${item.nombre}"?`
    );

    if (!confirmar) return;

    try {
      setError("");
      setMensaje("");

      await api.delete(
        `${modulos[modulo].endpoint}/${item.id}`
      );

      setMensaje("Registro eliminado correctamente.");

      if (editandoId === item.id) {
        cancelarEdicion();
      }

      await cargarDatos();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "No se pudo eliminar el registro."
      );
    }
  }

  async function guardar(evento) {
    evento.preventDefault();

    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      const endpoint = modulos[modulo].endpoint;

      if (editandoId !== null) {
        await api.put(
          `${endpoint}/${editandoId}`,
          formulario
        );

        setMensaje("Registro actualizado correctamente.");
      } else {
        await api.post(endpoint, formulario);

        setMensaje("Registro creado correctamente.");
      }

      setFormulario({});
      setEditandoId(null);

      await cargarDatos();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "No se pudo guardar el registro."
      );
    } finally {
      setGuardando(false);
    }
  }

  const IconoActual = modulos[modulo].icono;
  const enAdministracion = vista === "modulos" || vista === "organizacion";

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="marca">
          <Sprout size={30} />
          <div>
            <h2>AgroKODIT</h2>
            <span>Gestión agrícola</span>
          </div>
        </div>

        <p className="menu-titulo">ADMINISTRACIÓN</p>

        <button
          className={
            "menu-item " + (vista === "organizacion" ? "activo" : "")
          }
          onClick={() => setVista("organizacion")}
        >
          <LayoutDashboard size={19} />
          Organización
        </button>

        {esAdmin && Object.entries(modulos).map(([clave, m]) => {
          const Icono = m.icono;

          return (
            <button
              key={clave}
              className={
                "menu-item " +
                (vista === "modulos" && modulo === clave ? "activo" : "")
              }
              onClick={() => cambiarModulo(clave)}
            >
              <Icono size={19} />
              {m.titulo}
            </button>
          );
        })}

        {esAdmin && (
          <button
            className={
              "menu-item " + (vista === "usuarios" ? "activo" : "")
            }
            onClick={() => setVista("usuarios")}
          >
            <UserCog size={19} />
            Usuarios
          </button>
        )}

        {/* Sección de Gestión de Personal */}
        <p className="menu-titulo">GESTIÓN DE PERSONAL</p>

        {gestionaPersonal && (
          <button
            className={
              "menu-item " + (vista === "personal" ? "activo" : "")
            }
            onClick={() => setVista("personal")}
          >
            <Users size={19} />
            Trabajadores y equipos
          </button>
        )}

        <button
          className={
            "menu-item " +
            (vista === "jornadas" ? "activo" : "")
          }
          onClick={() => setVista("jornadas")}
        >
          <CalendarDays size={19} />
          Jornadas agrícolas
        </button>

        <button
          className={
            "menu-item " +
            (vista === "reportes" ? "activo" : "")
          }
          onClick={() => setVista("reportes")}
        >
          <ChartColumnIncreasing size={19} />
          Reportes de producción
        </button>

        {usuario && (
          <div className="usuario-panel">
            <p>
              <strong>{usuario.nombre}</strong>
            </p>

            <small>{usuario.rol}</small>

            <button
              type="button"
              onClick={cerrarSesion}
              className="menu-item"
            >
              Cerrar sesión
            </button>
          </div>
        )}

        <div className="sidebar-footer">
          AgroKODIT v0.1
          <span>Proyecto Integrado</span>
        </div>
      </aside>

      <main className="contenido">
        {enAdministracion && (
          <>
            <header className="encabezado">
              <div>
                <p className="subtitulo">Panel administrativo</p>
                <h1>Organización agrícola</h1>
                <p className="descripcion">
                  Administra la estructura territorial de
                  las empresas agrícolas.
                </p>
              </div>

              <button
                className="btn-secundario"
                onClick={cargarDatos}
                disabled={cargando}
              >
                <RefreshCw size={17} />
                Actualizar
              </button>
            </header>

            <section className="estadisticas">
              {Object.entries(modulos).map(([clave, m]) => {
                const Icono = m.icono;

                return (
                  <article className="estadistica" key={clave}>
                    <Icono size={23} />
                    <strong>{datos[clave].length}</strong>
                    <span>{m.titulo}</span>
                  </article>
                );
              })}
            </section>
          </>
        )}

        {error && (
          <div className="alerta error">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {mensaje && (
          <div className="alerta exito">
            {mensaje}
          </div>
        )}

        {vista === "organizacion" ? (
          <Organizacion />
        ) : vista === "usuarios" && esAdmin ? (
          <GestionUsuarios usuarioActual={usuario} />
        ) : vista === "personal" ? (
          <GestionPersonal />
        ) : vista === "jornadas" ? (
          <Jornadas
            puedeCrear={puedeCrearJornadas}
            puedeRegistrar={puedeRegistrarProduccion}
            puedeCerrar={gestionaPersonal}
          />
        ) : vista === "reportes" ? (
          <Reportes />
        ) : (
          <section className="panel">
            <div className="panel-encabezado">
              <div className="panel-titulo">
                <IconoActual size={24} />
                <h2>Gestión de {modulos[modulo].titulo}</h2>
              </div>
            </div>

            {esAdmin && (
              <form onSubmit={guardar} className="formulario">
                <h3>
                  <Plus size={19} />
                  {editandoId !== null ? "Editar registro" : "Nuevo registro"}
                </h3>

                <div className="campos">
                  <label>
                    Nombre
                    <input
                      required
                      value={formulario.nombre || ""}
                      onChange={(e) =>
                        actualizar("nombre", e.target.value)
                      }
                      placeholder="Nombre del registro"
                    />
                  </label>

                  {modulo === "empresas" && (
                    <label>
                      RUT (opcional)
                      <input
                        value={formulario.rut || ""}
                        onChange={(e) =>
                          actualizar("rut", e.target.value)
                        }
                        placeholder="Identificador de empresa"
                      />
                    </label>
                  )}

                  {modulo === "predios" && (
                    <>
                      <label>
                        Empresa
                        <select
                          required
                          value={formulario.empresaId || ""}
                          onChange={(e) =>
                            actualizar("empresaId", Number(e.target.value))
                          }
                        >
                          <option value="">Seleccionar empresa</option>
                          {datos.empresas.map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.nombre}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Ubicación
                        <input
                          value={formulario.ubicacion || ""}
                          onChange={(e) =>
                            actualizar("ubicacion", e.target.value)
                          }
                          placeholder="Ej. Región del Maule"
                        />
                      </label>
                    </>
                  )}

                  {modulo === "huertos" && (
                    <label>
                      Predio
                      <select
                        required
                        value={formulario.predioId || ""}
                        onChange={(e) =>
                          actualizar("predioId", Number(e.target.value))
                        }
                      >
                        <option value="">Seleccionar predio</option>
                        {datos.predios.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {modulo === "cuarteles" && (
                    <>
                      <label>
                        Huerto
                        <select
                          required
                          value={formulario.huertoId || ""}
                          onChange={(e) =>
                            actualizar("huertoId", Number(e.target.value))
                          }
                        >
                          <option value="">Seleccionar huerto</option>
                          {datos.huertos.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.nombre}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Superficie (hectáreas)
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={formulario.superficie || ""}
                          onChange={(e) =>
                            actualizar("superficie", e.target.value)
                          }
                          placeholder="Ej. 2.5"
                        />
                      </label>
                    </>
                  )}
                </div>

                <button
                  className="btn-primario"
                  type="submit"
                  disabled={guardando}
                >
                  <Plus size={18} />
                  {guardando
                    ? "Guardando..."
                    : editandoId !== null
                      ? "Guardar cambios"
                      : "Guardar registro"}
                </button>

                {editandoId !== null && (
                  <button
                    type="button"
                    className="btn-secundario"
                    onClick={cancelarEdicion}
                  >
                    <X size={17} />
                    Cancelar
                  </button>
                )}
              </form>
            )}

            <div className="listado">
              <h3>Registros existentes</h3>

              {cargando ? (
                <p>Cargando información...</p>
              ) : datos[modulo].length === 0 ? (
                <p className="sin-datos">
                  Todavía no existen registros.
                </p>
              ) : (
                <div className="tabla-contenedor">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Nombre</th>
                        <th>Información adicional</th>
                        {esAdmin && <th>Acciones</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {datos[modulo].map((item) => (
                        <tr key={item.id}>
                          <td>#{item.id}</td>
                          <td>{item.nombre}</td>
                          <td>
                            {modulo === "empresas" &&
                              (item.rut || "Sin RUT")}

                            {modulo === "predios" &&
                              (item.empresa?.nombre || "Sin empresa")}

                            {modulo === "huertos" &&
                              (item.predio?.nombre || "Sin predio")}

                            {modulo === "cuarteles" &&
                              (item.huerto?.nombre || "Sin huerto")}
                          </td>
                          {esAdmin && (
                            <td>
                              <div className="acciones">
                                <button
                                  className="btn-accion editar"
                                  onClick={() => comenzarEdicion(item)}
                                  title="Editar registro"
                                >
                                  <Pencil size={17} />
                                </button>

                                <button
                                  className="btn-accion eliminar"
                                  onClick={() => eliminarRegistro(item)}
                                  title="Eliminar registro"
                                >
                                  <Trash2 size={17} />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;