const express = require("express");
const { Prisma } = require("@prisma/client");
const { fechaValida } = require("../utils/validaciones");

function crearRutasReportes(prisma) {
  const router = express.Router();

  router.get("/produccion", async (req, res) => {
    try {
      const { desde, hasta } = req.query;

      const fechaDesde = desde ? fechaValida(desde) : null;
      const fechaHasta = hasta ? fechaValida(hasta) : null;

      if (
        (desde && !fechaDesde) ||
        (hasta && !fechaHasta) ||
        (fechaDesde && fechaHasta && fechaDesde > fechaHasta)
      ) {
        return res.status(400).json({
          error: "Rango de fechas inválido",
        });
      }

      const filtroFecha = {};
      if (fechaDesde) filtroFecha.gte = fechaDesde;
      if (fechaHasta) filtroFecha.lte = fechaHasta;

      const jornadas = await prisma.jornada.findMany({
        where: {
          estado: "CERRADA",
          ...(Object.keys(filtroFecha).length ? { fecha: filtroFecha } : {}),
        },
        include: {
          cuartel: {
            include: {
              huerto: {
                include: {
                  predio: true,
                },
              },
            },
          },
          cuadrilla: true,
          producciones: {
            include: { collera: true },
          },
        },
        orderBy: { fecha: "asc" },
      });

      const porCuadrilla = new Map();
      const porCuartel = new Map();
      const porHuerto = new Map();
      const porCollera = new Map();
      const porFecha = new Map();

      let totalKilos = new Prisma.Decimal(0);
      let totalPerdidasKilos = new Prisma.Decimal(0);

      const acumularGrupo = (mapa, id, nombre, kilos, perdidas, extra = {}) => {
        const actual = mapa.get(id) || {
          id,
          nombre,
          ...extra,
          kilos: new Prisma.Decimal(0),
          perdidasKilos: new Prisma.Decimal(0),
          jornadas: 0,
        };

        actual.kilos = actual.kilos.plus(kilos);
        actual.perdidasKilos = actual.perdidasKilos.plus(perdidas);
        actual.jornadas += 1;
        mapa.set(id, actual);
      };

      for (const jornada of jornadas) {
        let kilosJornada = new Prisma.Decimal(0);
        let perdidasJornada = new Prisma.Decimal(0);

        for (const registro of jornada.producciones) {
          const kilosReg = new Prisma.Decimal(registro.kilos || 0);
          const perdidasReg = new Prisma.Decimal(registro.perdidasKilos || 0);

          kilosJornada = kilosJornada.plus(kilosReg);
          perdidasJornada = perdidasJornada.plus(perdidasReg);

          const colleraId = registro.collera ? registro.collera.id : 0;
          const colleraNombre = registro.collera
            ? registro.collera.nombre
            : "Sin collera asignada";

          const actualCollera = porCollera.get(colleraId) || {
            id: colleraId,
            nombre: colleraNombre,
            kilos: new Prisma.Decimal(0),
            perdidasKilos: new Prisma.Decimal(0),
            registros: 0,
            jornadasIds: new Set(),
          };

          actualCollera.kilos = actualCollera.kilos.plus(kilosReg);
          actualCollera.perdidasKilos = actualCollera.perdidasKilos.plus(perdidasReg);
          actualCollera.registros += 1;
          actualCollera.jornadasIds.add(jornada.id);
          porCollera.set(colleraId, actualCollera);
        }

        totalKilos = totalKilos.plus(kilosJornada);
        totalPerdidasKilos = totalPerdidasKilos.plus(perdidasJornada);

        acumularGrupo(
          porCuadrilla,
          jornada.cuadrilla.id,
          jornada.cuadrilla.nombre,
          kilosJornada,
          perdidasJornada
        );

        acumularGrupo(
          porCuartel,
          jornada.cuartel.id,
          jornada.cuartel.nombre,
          kilosJornada,
          perdidasJornada,
          { huerto: jornada.cuartel.huerto?.nombre || "—" }
        );

        if (jornada.cuartel.huerto) {
          acumularGrupo(
            porHuerto,
            jornada.cuartel.huerto.id,
            jornada.cuartel.huerto.nombre,
            kilosJornada,
            perdidasJornada,
            { predio: jornada.cuartel.huerto.predio?.nombre || "—" }
          );
        }

        const claveFecha = jornada.fecha.toISOString().slice(0, 10);
        const fechaActual = porFecha.get(claveFecha) || new Prisma.Decimal(0);
        porFecha.set(claveFecha, fechaActual.plus(kilosJornada));
      }

      const serializarGrupo = (mapa) =>
        Array.from(mapa.values())
          .sort((a, b) => b.kilos.comparedTo(a.kilos))
          .map((item) => ({
            id: item.id,
            nombre: item.nombre,
            ...(item.huerto ? { huerto: item.huerto } : {}),
            ...(item.predio ? { predio: item.predio } : {}),
            kilos: item.kilos.toFixed(2),
            perdidasKilos: item.perdidasKilos.toFixed(2),
            jornadas: item.jornadas,
          }));

      const serializarColleras = Array.from(porCollera.values())
        .sort((a, b) => b.kilos.comparedTo(a.kilos))
        .map((item) => ({
          id: item.id,
          nombre: item.nombre,
          kilos: item.kilos.toFixed(2),
          perdidasKilos: item.perdidasKilos.toFixed(2),
          jornadas: item.jornadasIds.size,
          registros: item.registros,
        }));

      res.json({
        resumen: {
          jornadasCerradas: jornadas.length,
          totalKilos: totalKilos.toFixed(2),
          totalPerdidasKilos: totalPerdidasKilos.toFixed(2),
          cuadrillasConActividad: porCuadrilla.size,
          promedioPorJornada: jornadas.length
            ? totalKilos.div(jornadas.length).toFixed(2)
            : "0.00",
        },
        porCuadrilla: serializarGrupo(porCuadrilla),
        porCuartel: serializarGrupo(porCuartel),
        porHuerto: serializarGrupo(porHuerto),
        porCollera: serializarColleras,
        porFecha: Array.from(porFecha.entries()).map(([fecha, kilos]) => ({
          fecha,
          kilos: kilos.toFixed(2),
        })),
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "No se pudo generar el reporte",
      });
    }
  });

  return router;
}

module.exports = crearRutasReportes;