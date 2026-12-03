import { useState } from "react";
import { LockKeyhole, Mail, Sprout, LogIn } from "lucide-react";
import api from "../services/api";
import "./Login.css";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function iniciarSesion(e) {
    e.preventDefault();
    setError("");
    setCargando(true);

    try {
      const respuesta = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password
      });

      const { token, usuario } = respuesta.data;

      if (!token || !usuario) {
        throw new Error("Respuesta de sesión incompleta.");
      }

      sessionStorage.setItem("agrokodit_token", token);
      onLogin(usuario);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.message ||
        "No fue posible iniciar sesión."
      );
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login-pagina">
      <section className="login-tarjeta">
        <div className="login-marca">
          <div className="login-logo">
            <Sprout size={30} />
          </div>

          <h1>AgroKODIT</h1>
          <p>Gestión agrícola inteligente</p>
        </div>

        <div className="login-bienvenida">
          <h2>Bienvenido</h2>
          <p>Ingresa tus credenciales para continuar.</p>
        </div>

        <form onSubmit={iniciarSesion}>
          <label htmlFor="login-email">
            Correo electrónico
          </label>

          <div className="login-campo">
            <Mail size={19} />
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="usuario@empresa.cl"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </div>

          <label htmlFor="login-password">
            Contraseña
          </label>

          <div className="login-campo">
            <LockKeyhole size={19} />
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Ingresa tu contraseña"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button
            className="login-boton"
            type="submit"
            disabled={cargando}
          >
            <LogIn size={19} />
            {cargando ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>

        <p className="login-pie">
          AgroKODIT · Prototipo académico
        </p>
      </section>
    </main>
  );
}