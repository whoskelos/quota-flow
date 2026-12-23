import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useBudgetStore } from "@/stores/useBudgetStore";

const idsOf = (store) => store.missingFields.map((field) => field.id);

const fillClient = (store) => {
  store.formBudget.cliente.titulo = "Presupuesto";
  store.formBudget.cliente.nombre = "Ayuntamiento";
  store.formBudget.cliente.evento = "Mercado navideño";
};

describe("missingFields", () => {
  let store;

  beforeEach(() => {
    setActivePinia(createPinia());
    store = useBudgetStore();
  });

  it("en un presupuesto vacío lista cliente y la primera opción", () => {
    expect(idsOf(store)).toEqual([
      "c-titulo",
      "c-nombre",
      "c-evento",
      "add-offer-0",
    ]);
    expect(store.canDownload).toBe(false);
  });

  it("trata los campos de texto con solo espacios como vacíos", () => {
    fillClient(store);
    store.formBudget.cliente.nombre = "   ";
    expect(idsOf(store)).toContain("c-nombre");
  });

  it("pide unidades y precio de cada línea con el id de su input", () => {
    fillClient(store);
    store.addOffer(0, { id: 1, name: "Pase", units: 0, unitPrice: 0 });
    store.addOffer(0, { id: 1, name: "Pase", units: 2, unitPrice: 0 });

    expect(idsOf(store)).toEqual([
      "o-unidades-0-0",
      "o-precio-0-0",
      "o-precio-0-1",
    ]);
  });

  it("no pide el precio por unidad cuando la opción tiene total manual", () => {
    fillClient(store);
    store.addOffer(0, { id: 1, name: "Pase", units: 1, unitPrice: 0 });
    store.formBudget.opciones[0].totalManual = "500";

    expect(store.missingFields).toEqual([]);
    expect(store.canDownload).toBe(true);
  });

  it("valida los servicios extras campo a campo", () => {
    fillClient(store);
    store.addOffer(0, { id: 1, name: "Pase", units: 1, unitPrice: 10 });
    store.addServicioExtra();
    const { id } = store.formBudget.serviciosExtras[0];

    expect(idsOf(store)).toEqual([
      `se-desc-${id}`,
      `se-horas-${id}`,
      `se-precio-${id}`,
    ]);

    Object.assign(store.formBudget.serviciosExtras[0], {
      descripcion: "Animación",
      horas: "2",
      precioHora: "30,5",
    });
    expect(store.missingFields).toEqual([]);
  });

  it("dietas, transporte y alojamiento no son obligatorios", () => {
    fillClient(store);
    store.addOffer(0, { id: 1, name: "Pase", units: 1, unitPrice: 10 });
    store.formBudget.dietas.activo = true;
    store.formBudget.transporte.activo = true;
    store.formBudget.alojamiento.activo = true;

    expect(store.canDownload).toBe(true);
  });
});
