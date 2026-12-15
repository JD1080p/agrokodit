const test = require("node:test");
const assert = require("node:assert/strict");
const {
  idValido,
  fechaValida,
  kilosValidos,
  rutValido,
} = require("../utils/validaciones");
const { responderErrorPrisma } = require("../utils/errores");

test("idValido acepta enteros positivos y rechaza valores inválidos", () => {
  assert.equal(idValido(1), 1);
  assert.equal(idValido("42"), 42);
  assert.equal(idValido(0), null);
  assert.equal(idValido(-5), null);
  assert.equal(idValido(1.5), null);
  assert.equal(idValido("abc"), null);
  assert.equal(idValido(null), null);
});

test("fechaValida acepta YYYY-MM-DD entre 2000 y 2100 y rechaza fechas inválidas", () => {
  const fecha = fechaValida("2026-12-10");
  assert.ok(fecha instanceof Date);
  assert.equal(fecha.toISOString().slice(0, 10), "2026-12-10");

  assert.equal(fechaValida("10-12-2026"), null);
  assert.equal(fechaValida("2026-02-30"), null);
  assert.equal(fechaValida("1999-05-01"), null);
  assert.equal(fechaValida("2105-01-01"), null);
  assert.equal(fechaValida(""), null);
});

test("kilosValidos acepta montos válidos hasta 2 decimales y rechaza inválidos", () => {
  assert.equal(kilosValidos("0"), true);
  assert.equal(kilosValidos("125.5"), true);
  assert.equal(kilosValidos(1000.25), true);

  assert.equal(kilosValidos("-1"), false);
  assert.equal(kilosValidos("12.345"), false);
  assert.equal(kilosValidos("abc"), false);
  assert.equal(kilosValidos(""), false);
  assert.equal(kilosValidos(null), false);
});

test("rutValido verifica formato y dígito verificador módulo 11", () => {
  assert.equal(rutValido("11.111.111-1"), true);
  assert.equal(rutValido("12.345.678-5"), true);

  assert.equal(rutValido("11.111.111-2"), false);
  assert.equal(rutValido("123456"), false);
  assert.equal(rutValido(null), false);
});

test("responderErrorPrisma devuelve códigos HTTP esperados", () => {
  const crearResMock = () => {
    const res = { statusCode: null, body: null };
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data) => {
      res.body = data;
      return res;
    };
    return res;
  };

  const res409 = crearResMock();
  responderErrorPrisma({ code: "P2002" }, res409);
  assert.equal(res409.statusCode, 409);

  const res404 = crearResMock();
  responderErrorPrisma({ code: "P2025" }, res404);
  assert.equal(res404.statusCode, 404);

  const resCustom = crearResMock();
  responderErrorPrisma({ status: 400, message: "Dato inválido" }, resCustom);
  assert.equal(resCustom.statusCode, 400);
  assert.equal(resCustom.body.error, "Dato inválido");
});