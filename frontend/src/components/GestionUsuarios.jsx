import { useEffect, useState } from "react";
import {
  UserCog,
  Plus,
  Pencil,
  KeyRound,
  Power,
  X,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import api from "../services/api";

const ROLES = [
  { valor: "ADMIN", etiqueta: "Administrador" },
  { valor: "SUPERVISOR", etiqueta: "Supervisor" },
  { valor: "OPERADOR", etiqueta: "Operador" },
];

const FORM_INICIAL = {
  nombre: "",
  email: "",
  password: "",
  rol: "OPERADOR",
};

export default function GestionUsuarios({ usuarioActual }) {
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [editandoId, setEditandoId] = useState(null);
  const [formulario, setFormulario] = useState(FORM_INICIAL);

  const [usuarioPassword, setUsuarioPassword] = useState(null);
  const [nuevaPassword, setNuevaPassword] = useState("");

  async function cargarUsuarios() {
    setCargando(true);
    setError("");
    try {
      const { data } = await api.get("/usuarios");
      setUsuarios(data);
    } catch (err) {
      setError(
        err.response?.data?.error || "No se pudieron cargar los usuarios."
      );
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarUsuarios();
  }, []);

  function actualizarCampo(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
  }

  function comenzarEdicion(u) {
    setEditandoId(u.id);
    setFormulario({
      nombre: u.nombre || "",
      email: u.email || "",
      password: "",
      rol: u.rol || "OPERADOR",
    });
    setUsuarioPassword(null);
    setNuevaPassword("");
    setError("");
    setMensaje("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelarEdicion() {
    setEditandoId(null);
    setFormulario(FORM_INICIAL);
  }

  async function guardarUsuario(evento) {
    evento.preventDefault();
    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      if (editandoId !== null) {
        await api.put(`/usuarios/${editandoId}`, {
          nombre: formulario.nombre,
          email: formulario.email,
          rol: formulario.rol,
        });
        setMensaje("Usuario actualizado correctamente.");
      } else {
        await api.post("/usuarios", formulario);
        setMensaje("Usuario creado correctamente.");
      }

      cancelarEdicion();
      await cargarUsuarios();
    } catch (err) {
      setError(
        err.response?.data?.error || "No se pudo guardar el usuario."
      );
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(u) {
    const accion = u.activo ? "desactivar" : "activar";
    if (!window.confirm(`¿Seguro que deseas ${accion} a "${u.nombre}"?`)) {
      return;
    }

    setError("");
    setMensaje("");
    try {
      await api.put(`/usuarios/${u.id}`, { activo: !u.activo });
      setMensaje(
        `Usuario ${u.activo ? "desactivado" : "activado"} correctamente.`
      );
      await cargarUsuarios();
    } catch (err) {
      setError(
        err.response?.data?.error || "No se pudo cambiar el estado del usuario."
      );
    }
  }

  async function guardarNuevaPassword(evento) {
    evento.preventDefault();
    if (!usuarioPassword) return;

    setGuardando(true);
    setError("");
    setMensaje("");
    try {
      await api.put(`/usuarios/${usuarioPassword.id}/password`, {
        password: nuevaPassword,
      });
      setMensaje(`Contraseña actualizada para ${usuarioPassword.nombre}.`);
      setUsuarioPassword(null);
      setNuevaPassword("");
    } catch (err) {
      setError(
        err.response?.data?.error || "No se pudo actualizar la contraseña."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-encabezado">
        <div className="panel-titulo">
          <UserCog size={24} />
          <h2>Gestión de Usuarios</h2>
        </div>

        <button
          type="button"
          className="btn-secundario"
          onClick={cargarUsuarios}
          disabled={cargando}
        >
          <RefreshCw size={17} />
          Actualizar
        </button>
      </div>

      {error && (
        <div className="alerta error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {mensaje && <div className="alerta exito">{mensaje}</div>}

      {usuarioPassword && (
        <form onSubmit={guardarNuevaPassword} className="formulario">
          <h3>
            <KeyRound size={19} />
            Cambiar contraseña de {usuarioPassword.nombre}
          </h3>

          <div className="campos">
            <label>
              Nueva contraseña (mínimo 8 caracteres)
              <input
                type="password"
                required
                minLength={8}
                value={nuevaPassword}
                onChange={(e) => setNuevaPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
              />
            </label>
          </div>

          <button className="btn-primario" type="submit" disabled={guardando}>
            {guardando ? "Guardando..." : "Actualizar contraseña"}
          </button>

          <button
            type="button"
            className="btn-secundario"
            onClick={() => {
              setUsuarioPassword(null);
              setNuevaPassword("");
            }}
          >
            <X size={17} />
            Cancelar
          </button>
        </form>
      )}

      <form onSubmit={guardarUsuario} className="formulario">
        <h3>
          <Plus size={19} />
          {editandoId !== null ? "Editar usuario" : "Nuevo usuario"}
        </h3>

        <div className="campos">
          <label>
            Nombre
            <input
              required
              value={formulario.nombre}
              onChange={(e) => actualizarCampo("nombre", e.target.value)}
              placeholder="Nombre completo"
            />
          </label>

          <label>
            Correo electrónico
            <input
              type="email"
              required
              value={formulario.email}
              onChange={(e) => actualizarCampo("email", e.target.value)}
              placeholder="usuario@agrokodit.cl"
            />
          </label>

          <label>
            Rol
            <select
              required
              value={formulario.rol}
              onChange={(e) => actualizarCampo("rol", e.target.value)}
              disabled={editandoId !== null && editandoId === usuarioActual?.id}
            >
              {ROLES.map((r) => (
                <option key={r.valor} value={r.valor}>
                  {r.etiqueta}
                </option>
              ))}
            </select>
          </label>

          {editandoId === null && (
            <label>
              Contraseña (mínimo 8 caracteres)
              <input
                type="password"
                required
                minLength={8}
                value={formulario.password}
                onChange={(e) => actualizarCampo("password", e.target.value)}
                placeholder="Mínimo 8 caracteres"
              />
            </label>
          )}
        </div>

        <button className="btn-primario" type="submit" disabled={guardando}>
          <Plus size={18} />
          {guardando
            ? "Guardando..."
            : editandoId !== null
              ? "Guardar cambios"
              : "Crear usuario"}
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

      <div className="listado">
        <h3>Usuarios registrados</h3>

        {cargando ? (
          <p>Cargando usuarios...</p>
        ) : usuarios.length === 0 ? (
          <p className="sin-datos">No hay usuarios registrados.</p>
        ) : (
          <div className="tabla-contenedor">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => {
                  const esMismoUsuario = u.id === usuarioActual?.id;
                  return (
                    <tr key={u.id}>
                      <td>#{u.id}</td>
                      <td>
                        {u.nombre}
                        {esMismoUsuario ? " (tú)" : ""}
                      </td>
                      <td>{u.email}</td>
                      <td>{u.rol}</td>
                      <td>{u.activo ? "Activo" : "Inactivo"}</td>
                      <td>
                        <div className="acciones">
                          <button
                            type="button"
                            className="btn-accion editar"
                            onClick={() => comenzarEdicion(u)}
                            title="Editar usuario"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            className="btn-accion editar"
                            onClick={() => {
                              setUsuarioPassword(u);
                              setNuevaPassword("");
                              setError("");
                              setMensaje("");
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            title="Cambiar contraseña"
                          >
                            <KeyRound size={17} />
                          </button>

                          <button
                            type="button"
                            className="btn-accion eliminar"
                            disabled={esMismoUsuario}
                            onClick={() => cambiarEstado(u)}
                            title={
                              esMismoUsuario
                                ? "No puedes desactivar tu propio usuario"
                                : u.activo
                                  ? "Desactivar usuario"
                                  : "Activar usuario"
                            }
                          >
                            <Power size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}