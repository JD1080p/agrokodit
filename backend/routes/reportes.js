const express = require("express");
const { Prisma } = require("@prisma/client");

function crearRutasReportes(prisma) {
  const router = express.Router();

  router.get("/produccion", async (req, res) => {
    try {
      const { desde, hasta } = req.query;

      function convertirFecha(valor) {
        if (typeof valor !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
          return null;
        }

        const fecha = new Date(`${valor}T00:00:00.000Z`);

        return !Number.isNaN(fecha.getTime()) &&
          fecha.toISOString().slice(0, 10) === valor
          ? fecha
          : null;
      }

      const fechaDesde = desde ? convertirFecha(desde) : null;
      const fechaHasta = hasta ? convertirFecha(hasta) : null;

      if (
        (desde && !fechaDesde) ||
        (hasta && !fechaHasta) ||
        (fechaDesde && fechaHasta && fechaDesde > fechaHasta)
      ) {
        return res.status(400).json({
          error: "Rango de fechas inválido"
        });
      }

      const filtroFecha = {};

      if (fechaDesde) filtroFecha.gte = fechaDesde;
      if (fechaHasta) filtroFecha.lte = fechaHasta;

      const jornadas = await prisma.jornada.findMany({
        where: {
          estado: "CERRADA",
          ...(Object.keys(filtroFecha).length
            ? { fecha: filtroFecha }
            : {})
        },
        include: {
          cuartel: {
            include: {
              huerto: {
                include: {
                  predio: true
                }
              }
            }
          },
          cuadrilla: true,
          producciones: {
            include: { collera: true }
          }
        },
        orderBy: { fecha: "asc" }
      });

      const porCuadrilla = new Map();
      const porCuartel = new Map();
      const porFecha = new Map();

      let totalKilos = new Prisma.Decimal(0);

      for (const jornada of jornadas) {
        const kilosJornada = jornada.producciones.reduce(
          (total, registro) =>
            total.plus(registro.kilos),
          new Prisma.Decimal(0)
        );

        totalKilos = totalKilos.plus(kilosJornada);

        const claveFecha = jornada.fecha
          .toISOString()
          .slice(0, 10);

        const acumular = (mapa, id, nombre, kilos) => {
          const actual = mapa.get(id) || {
            id,
            nombre,
            kilos: new Prisma.Decimal(0),
            jornadas: 0
          };

          actual.kilos = actual.kilos.plus(kilos);
          actual.jornadas += 1;
          mapa.set(id, actual);
        };

        acumular(
          porCuadrilla,
          jornada.cuadrilla.id,
          jornada.cuadrilla.nombre,
          kilosJornada
        );

        acumular(
          porCuartel,
          jornada.cuartel.id,
          jornada.cuartel.nombre,
          kilosJornada
        );

        const fechaActual = porFecha.get(claveFecha) ||
          new Prisma.Decimal(0);

        porFecha.set(
          claveFecha,
          fechaActual.plus(kilosJornada)
        );
      }

      const serializarGrupo = mapa =>
        Array.from(mapa.values()).map(item => ({
          id: item.id,
          nombre: item.nombre,
          kilos: item.kilos.toFixed(2),
          jornadas: item.jornadas
        }));

      res.json({
        resumen: {
          jornadasCerradas: jornadas.length,
          totalKilos: totalKilos.toFixed(2),
          cuadrillasConActividad: porCuadrilla.size,
          promedioPorJornada: jornadas.length
            ? totalKilos.div(jornadas.length).toFixed(2)
            : "0.00"
        },
        porCuadrilla: serializarGrupo(porCuadrilla),
        porCuartel: serializarGrupo(porCuartel),
        porFecha: Array.from(porFecha.entries()).map(
          ([fecha, kilos]) => ({
            fecha,
            kilos: kilos.toFixed(2)
          })
        )
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudo generar el reporte"
      });
    }
  });

  return router;
}

module.exports = crearRutasReportes;