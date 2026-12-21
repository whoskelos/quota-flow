import { num } from "./parseNumber";

// Cálculo puro de importes a partir de los datos de un presupuesto. Lo usan el
// store del formulario y las tarjetas de las listas (borradores y generados).
export function calculateBudgetTotals(data) {
  const { dietas, transporte, alojamiento, serviciosExtras, opciones } = data;

  const dietasTotal = dietas.activo
    ? num(dietas.personas) * num(dietas.precio) * num(dietas.dias)
    : 0;

  const transporteTotal = transporte.activo
    ? num(transporte.km) * (transporte.idaVuelta ? 2 : 1) * num(transporte.precio)
    : 0;

  const alojamientoTotal = alojamiento.activo
    ? num(alojamiento.unidades) * num(alojamiento.precio)
    : 0;

  const serviciosExtrasTotal = serviciosExtras.reduce(
    (acc, servicio) => acc + num(servicio.horas) * num(servicio.precioHora),
    0,
  );

  const extrasTotal =
    dietasTotal + transporteTotal + alojamientoTotal + serviciosExtrasTotal;

  const options = opciones.map((opcion) => {
    const subtotal = opcion.lineas.reduce(
      (acc, offer) => acc + num(offer.units) * num(offer.unitPrice),
      0,
    );
    const discount = (subtotal * num(opcion.descuentoPct)) / 100;
    const discounted = subtotal - discount;
    const calculated = discounted + extrasTotal;
    const isManual = num(opcion.totalManual) > 0;

    return {
      subtotal,
      discount,
      discounted,
      total: isManual ? num(opcion.totalManual) : calculated,
      isManual,
    };
  });

  return {
    dietasTotal,
    transporteTotal,
    alojamientoTotal,
    serviciosExtrasTotal,
    extrasTotal,
    options,
  };
}
