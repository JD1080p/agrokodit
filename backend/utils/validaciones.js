const KILOS_RE = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;

function idValido(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function fechaValida(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return null;
  }

  const anio = Number(valor.slice(0, 4));
  if (anio < 2000 || anio > 2100) {
    return null;
  }

  const fecha = new Date(`${valor}T00:00:00.000Z`);

  return !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
    ? fecha
    : null;
}

function kilosValidos(valor) {
  if (valor === undefined || valor === null || valor === "") {
    return false;
  }
  return KILOS_RE.test(String(valor));
}

function rutValido(rut) {
  if (typeof rut !== "string") return false;
  const limpio = rut.replace(/\./g, "").replace(/-/g, "").trim().toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(limpio)) return false;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);

  let suma = 0;
  let multiplicador = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? "0" : resto === 10 ? "K" : String(resto);

  return dv === dvEsperado;
}

module.exports = {
  idValido,
  fechaValida,
  kilosValidos,
  rutValido,
};