import { useEffect, useState } from "react";
import api from "../services/api";
import Login from "./Login";

export default function Sesion({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    let vigente = true;

    async function comprobarSesion() {
      const token = sessionStorage.getItem("agrokodit_token");

      if (!token) {
        if (vigente) setVerificando(false);
        return;
      }

      try {
        const respuesta = await api.get("/auth/me");

        if (vigente) {
          setUsuario(respuesta.data);
        }
      } catch {
        sessionStorage.removeItem("agrokodit_token");
      } finally {
        if (vigente) setVerificando(false);
      }
    }

    comprobarSesion();

    return () => {
      vigente = false;
    };
  }, []);

  function cerrarSesion() {
    sessionStorage.removeItem("agrokodit_token");
    setUsuario(null);
  }

  if (verificando) {
    return (
      <div className="login-pagina">
        <p>Verificando sesión de AgroKODIT...</p>
      </div>
    );
  }

  if (!usuario) {
    return <Login onLogin={setUsuario} />;
  }

  return children({ usuario, cerrarSesion });
}