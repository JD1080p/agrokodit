import { useEffect, useState } from "react";
import api from "../services/api";
import {
  BarChart3,
  CalendarDays,
  Scale,
  UsersRound,
  RefreshCw,
  AlertTriangle,
  Download,
} from "lucide-react";
import "./Reportes.css";

const formatoKilos = (valor) =>
  Number(valor || 0).toLocaleString("es-CL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function escaparCsv(valor) {
  const texto = String(valor ?? "");
  if (/[",\n;]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export default function Reportes() {
  const [datos, setDatos] = useState(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function cargarReportes() {
    setCargando(true);
    setError("");

    try {
      const respuesta = await api.get("/reportes/produccion", {
        params: {
          ...(desde ? { desde } : {}),
          ...(hasta ? { hasta } : {}),
        },
      });

      setDatos(respuesta.data);
    } catch (err) {
      setError(
        err.response?.data?.error || "No se pudieron cargar los reportes."
      );
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarReportes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exportarCsv() {
    if (!datos) return;

    const filas = [];
    const agregar = (...cols) => filas.push(cols.map(escaparCsv).join(","));

    agregar("RESUMEN GENERAL");
    agregar("Indicador", "Valor");
    agregar("Jornadas cerradas", datos.resumen?.jornadasCerradas ?? 0);
    agregar("Total kilos cosechados", datos.resumen?.totalKilos ?? "0.00");
    agregar("Total pérdidas (kg)", datos.resumen?.totalPerdidasKilos ?? "0.00");
    agregar("Cuadrillas con actividad", datos.resumen?.cuadrillasConActividad ?? 0);
    agregar("Promedio por jornada (kg)", datos.resumen?.promedioPorJornada ?? "0.00");
    filas.push("");

    agregar("PRODUCCIÓN POR CUADRILLA");
    agregar("Cuadrilla", "Jornadas", "Kilos", "Pérdidas (kg)");
    for (const item of datos.porCuadrilla || []) {
      agregar(item.nombre, item.jornadas, item.kilos, item.perdidasKilos ?? "0.00");
    }
    filas.push("");

    agregar("PRODUCCIÓN POR HUERTO");
    agregar("Huerto", "Predio", "Jornadas", "Kilos", "Pérdidas (kg)");
    for (const item of datos.porHuerto || []) {
      agregar(item.nombre, item.predio || "—", item.jornadas, item.kilos, item.perdidasKilos ?? "0.00");
    }
    filas.push("");

    agregar("PRODUCCIÓN POR CUARTEL");
    agregar("Cuartel", "Huerto", "Jornadas", "Kilos", "Pérdidas (kg)");
    for (const item of datos.porCuartel || []) {
      agregar(item.nombre, item.huerto || "—", item.jornadas, item.kilos, item.perdidasKilos ?? "0.00");
    }
    filas.push("");

    agregar("PRODUCCIÓN POR COLLERA");
    agregar("Collera", "Jornadas", "Registros", "Kilos", "Pérdidas (kg)");
    for (const item of datos.porCollera || []) {
      agregar(item.nombre, item.jornadas, item.registros, item.kilos, item.perdidasKilos ?? "0.00");
    }
    filas.push("");

    agregar("PRODUCCIÓN POR FECHA");
    agregar("Fecha", "Kilos");
    for (const item of datos.porFecha || []) {
      agregar(item.fecha, item.kilos);
    }

    const contenido = "\uFEFF" + filas.join("\r\n");
    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    const sufijo = [desde, hasta].filter(Boolean).join("_a_");
    enlace.download = sufijo
      ? `reporte-produccion-${sufijo}.csv`
      : "reporte-produccion-agrokodit.csv";
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  }

  const resumen = datos?.resumen;

  const indicadores = [
    {
      titulo: "Kilos cosechados",
      valor: `${formatoKilos(resumen?.totalKilos)} kg`,
      icono: Scale,
    },
    {
      titulo: "Pérdidas registradas",
      valor: `${formatoKilos(resumen?.totalPerdidasKilos)} kg`,
      icono: AlertTriangle,
    },
    {
      titulo: "Jornadas cerradas",
      valor: resumen?.jornadasCerradas ?? 0,
      icono: CalendarDays,
    },
    {
      titulo: "Cuadrillas con actividad",
      valor: resumen?.cuadrillasConActividad ?? 0,
      icono: UsersRound,
    },
    {
      titulo: "Promedio por jornada",
      valor: `${formatoKilos(resumen?.promedioPorJornada)} kg`,
      icono: BarChart3,
    },
  ];

  const maximo = Math.max(
    0,
    ...(datos?.porCuadrilla || []).map((item) => Number(item.kilos))
  );

  return (
    <section className="reportes">
      <div className="reportes-encabezado">
        <div>
          <h2>Reportes de producción</h2>
          <p>Rendimiento agrícola de jornadas cerradas</p>
        </div>

        <div className="acciones">
          <button
            type="button"
            onClick={exportarCsv}
            disabled={cargando || !datos}
          >
            <Download size={17} />
            Exportar CSV
          </button>

          <button onClick={cargarReportes} disabled={cargando}>
            <RefreshCw size={17} />
            Actualizar
          </button>
        </div>
      </div>

      <form
        className="reportes-filtros"
        onSubmit={(e) => {
          e.preventDefault();
          cargarReportes();
        }}
      >
        <label>
          Desde
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </label>

        <label>
          Hasta
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </label>

        <button type="submit" disabled={cargando}>
          Aplicar filtros
        </button>
      </form>

      {error && <p className="reportes-error">{error}</p>}

      {cargando && <p>Cargando reportes...</p>}

      {datos && (
        <>
          <div className="reportes-indicadores">
            {indicadores.map((item) => {
              const Icono = item.icono;

              return (
                <article className="reportes-tarjeta" key={item.titulo}>
                  <Icono size={22} />
                  <span>{item.titulo}</span>
                  <strong>{item.valor}</strong>
                </article>
              );
            })}
          </div>

          <div className="reportes-panel">
            <h3>Producción por cuadrilla</h3>

            {datos.porCuadrilla.length === 0 ? (
              <p>No hay producción cerrada en este período.</p>
            ) : (
              datos.porCuadrilla.map((item) => (
                <div className="reportes-barra-item" key={item.id}>
                  <div className="reportes-barra-texto">
                    <span>{item.nombre}</span>
                    <strong>{formatoKilos(item.kilos)} kg</strong>
                  </div>

                  <div className="reportes-barra-fondo">
                    <div
                      className="reportes-barra-valor"
                      style={{
                        width:
                          maximo > 0
                            ? `${(Number(item.kilos) / maximo) * 100}%`
                            : "0%",
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="reportes-panel">
            <h3>Producción por huerto</h3>

            <div className="reportes-tabla-contenedor">
              <table>
                <thead>
                  <tr>
                    <th>Huerto</th>
                    <th>Predio</th>
                    <th>Jornadas</th>
                    <th>Kilos</th>
                    <th>Pérdidas</th>
                  </tr>
                </thead>
                <tbody>
                  {(datos.porHuerto || []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.nombre}</td>
                      <td>{item.predio || "—"}</td>
                      <td>{item.jornadas}</td>
                      <td>{formatoKilos(item.kilos)} kg</td>
                      <td>{formatoKilos(item.perdidasKilos)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(!datos.porHuerto || datos.porHuerto.length === 0) && (
              <p>No hay registros para mostrar.</p>
            )}
          </div>

          <div className="reportes-panel">
            <h3>Producción por cuartel</h3>

            <div className="reportes-tabla-contenedor">
              <table>
                <thead>
                  <tr>
                    <th>Cuartel</th>
                    <th>Huerto</th>
                    <th>Jornadas</th>
                    <th>Kilos</th>
                    <th>Pérdidas</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.porCuartel.map((item) => (
                    <tr key={item.id}>
                      <td>{item.nombre}</td>
                      <td>{item.huerto || "—"}</td>
                      <td>{item.jornadas}</td>
                      <td>{formatoKilos(item.kilos)} kg</td>
                      <td>{formatoKilos(item.perdidasKilos)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {datos.porCuartel.length === 0 && (
              <p>No hay registros para mostrar.</p>
            )}
          </div>

          <div className="reportes-panel">
            <h3>Producción por collera</h3>

            <div className="reportes-tabla-contenedor">
              <table>
                <thead>
                  <tr>
                    <th>Collera</th>
                    <th>Jornadas</th>
                    <th>Registros</th>
                    <th>Kilos</th>
                    <th>Pérdidas</th>
                  </tr>
                </thead>
                <tbody>
                  {(datos.porCollera || []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.nombre}</td>
                      <td>{item.jornadas}</td>
                      <td>{item.registros}</td>
                      <td>{formatoKilos(item.kilos)} kg</td>
                      <td>{formatoKilos(item.perdidasKilos)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(!datos.porCollera || datos.porCollera.length === 0) && (
              <p>No hay registros para mostrar.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}