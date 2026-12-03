import { useEffect, useState } from "react";
import {
  Building2,
  Map,
  Trees,
  Sprout,
  ChevronDown,
  ChevronRight,
  RefreshCw
} from "lucide-react";

import api from "../services/api";

function Nodo({ titulo, icono: Icono, detalle, children }) {
  const [abierto, setAbierto] = useState(true);

  return (
    <div className="nodo">
      <button
        type="button"
        className="nodo-encabezado"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
      >
        {abierto
          ? <ChevronDown size={18} />
          : <ChevronRight size={18} />}

        <Icono size={20} className="nodo-icono" />

        <span className="nodo-nombre">{titulo}</span>

        {detalle && (
          <span className="nodo-detalle">{detalle}</span>
        )}
      </button>

      {abierto && children && (
        <div className="nodo-hijos">
          {children}
        </div>
      )}
    </div>
  );
}

export default function Organizacion() {
  const [empresas, setEmpresas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargarOrganizacion() {
    setCargando(true);
    setError("");

    try {
      const respuesta = await api.get("/organizacion");
      setEmpresas(respuesta.data);
    } catch {
      setError("No se pudo cargar la organización agrícola.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarOrganizacion();
  }, []);

  return (
    <section className="panel">
      <div className="organizacion-cabecera">
        <div>
          <h2>Organización territorial</h2>
          <p>
            Consulta la distribución de empresas,
            predios, huertos y cuarteles.
          </p>
        </div>

        <button
          className="btn-secundario"
          onClick={cargarOrganizacion}
          disabled={cargando}
        >
          <RefreshCw size={17} />
          Actualizar
        </button>
      </div>

      {error && <div className="alerta error">{error}</div>}

      {cargando ? (
        <p>Cargando organización...</p>
      ) : empresas.length === 0 ? (
        <p>No existen empresas registradas.</p>
      ) : (
        <div className="arbol-agricola">
          {empresas.map((empresa) => (
            <Nodo
              key={empresa.id}
              titulo={empresa.nombre}
              icono={Building2}
              detalle={`${empresa.predios.length} predios`}
            >
              {empresa.predios.map((predio) => (
                <Nodo
                  key={predio.id}
                  titulo={predio.nombre}
                  icono={Map}
                  detalle={`${predio.huertos.length} huertos`}
                >
                  {predio.huertos.map((huerto) => (
                    <Nodo
                      key={huerto.id}
                      titulo={huerto.nombre}
                      icono={Trees}
                      detalle={`${huerto.cuarteles.length} cuarteles`}
                    >
                      {huerto.cuarteles.map((cuartel) => (
                        <div
                          className="cuartel-hoja"
                          key={cuartel.id}
                        >
                          <Sprout size={18} />
                          <span>{cuartel.nombre}</span>
                          {cuartel.superficie != null && (
                            <small>
                              {cuartel.superficie} ha
                            </small>
                          )}
                        </div>
                      ))}
                    </Nodo>
                  ))}
                </Nodo>
              ))}
            </Nodo>
          ))}
        </div>
      )}
    </section>
  );
}