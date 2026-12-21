import { describe, expect, it } from "vitest";
import { calculateBudgetTotals } from "@/utils/budgetTotals";

const budget = (overrides = {}) => ({
  opciones: [
    {
      lineas: [
        { units: 2, unitPrice: "150,50" },
        { units: "1", unitPrice: 99 },
      ],
      descuentoPct: 0,
      totalManual: null,
    },
  ],
  dietas: { activo: false, personas: 3, precio: 20, dias: 2 },
  transporte: { activo: false, km: 100, precio: "0,25", idaVuelta: false },
  alojamiento: { activo: false, unidades: 2, precio: 60 },
  serviciosExtras: [],
  ...overrides,
});

describe("calculateBudgetTotals", () => {
  it("suma unidades por precio, aceptando coma decimal", () => {
    const [option] = calculateBudgetTotals(budget()).options;

    expect(option.subtotal).toBe(400);
    expect(option.total).toBe(400);
  });

  it("los apartados desactivados no suman aunque tengan datos", () => {
    expect(calculateBudgetTotals(budget()).extrasTotal).toBe(0);
  });

  it("calcula cada extra y lo suma al total de la opción", () => {
    const data = budget({
      serviciosExtras: [{ horas: 2, precioHora: "30,5" }],
    });
    data.dietas.activo = true;
    data.transporte.activo = true;
    data.alojamiento.activo = true;

    const totals = calculateBudgetTotals(data);

    expect(totals).toMatchObject({
      dietasTotal: 120,
      transporteTotal: 25,
      alojamientoTotal: 120,
      serviciosExtrasTotal: 61,
      extrasTotal: 326,
    });
    expect(totals.options[0].total).toBe(726);
  });

  it("ida y vuelta duplica los kilómetros", () => {
    const data = budget();
    Object.assign(data.transporte, { activo: true, idaVuelta: true });

    expect(calculateBudgetTotals(data).transporteTotal).toBe(50);
  });

  it("el descuento se aplica a las ofertas, no a los extras", () => {
    const data = budget();
    data.opciones[0].descuentoPct = 10;
    data.alojamiento.activo = true;

    const [option] = calculateBudgetTotals(data).options;

    expect(option.discount).toBe(40);
    expect(option.total).toBe(480);
  });

  it("el total manual sustituye al cálculo solo en su opción", () => {
    const data = budget();
    data.opciones.push({ ...data.opciones[0], totalManual: "1000" });

    const [calculated, manual] = calculateBudgetTotals(data).options;

    expect(calculated.total).toBe(400);
    expect(manual.total).toBe(1000);
  });
});
