import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("reabrir un generado", () => {
  let app;

  beforeEach(() => {
    localStorage.clear();
    exportarPDF.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    app.wrapper.unmount();
    vi.restoreAllMocks();
  });

  let id;

  beforeEach(async () => {
    app = await mountApp();
    app.fillValid();
    await app.button("Descargar PDF").trigger("click");
    await flushPromises();
    id = app.budgetStore.currentBudgetId;
    await app.button("Nuevo presupuesto").trigger("click");
    await flushPromises();
  });

  it("se abre desde la lista con sus datos y el botón de guardar cambios", async () => {
    await app.go("/generados");
    await app.wrapper.find("[data-test=budget-card] a").trigger("click");
    await flushPromises();

    expect(app.router.currentRoute.value.params.id).toBe(id);
    expect(app.budgetStore.formBudget.cliente.nombre).toBe("Ayuntamiento");
    expect(app.button("Guardar cambios")).toBeDefined();
    expect(app.button("Guardar borrador")).toBeUndefined();
    expect(app.wrapper.find("[data-test=budget-status]").text()).toBe(
      "Presupuesto generado",
    );
  });

  it("guardar cambios mantiene el estado generado", async () => {
    await app.go(`/presupuesto/${id}`);
    await app.wrapper.find("#c-nombre").setValue("Otro cliente");
    await app.button("Guardar cambios").trigger("click");
    await flushPromises();

    const budget = app.budgetsStore.getBudget(id);
    expect(budget.status).toBe("generated");
    expect(budget.data.cliente.nombre).toBe("Otro cliente");
    expect(app.budgetsStore.drafts).toHaveLength(0);
  });

  it("no deja guardar cambios si faltan campos obligatorios", async () => {
    await app.go(`/presupuesto/${id}`);
    await app.wrapper.find("#c-nombre").setValue("");
    await app.button("Guardar cambios").trigger("click");
    await flushPromises();

    expect(app.budgetsStore.getBudget(id).data.cliente.nombre).toBe("Ayuntamiento");
    expect(app.wrapper.find("#missing-fields-callout").exists()).toBe(true);
  });

  it("un generado incompleto no lleva la marca de los borradores", async () => {
    app.budgetsStore.getBudget(id).data.cliente.nombre = "";
    await app.go("/generados");

    expect(app.wrapper.find("[data-test=budget-card]").exists()).toBe(true);
    expect(app.wrapper.find("[data-test=incomplete-badge]").exists()).toBe(false);
  });

  it("volver a descargar actualiza el mismo registro", async () => {
    await app.go(`/presupuesto/${id}`);
    await app.wrapper.find("#c-nombre").setValue("Otro cliente");
    await app.button("Descargar PDF").trigger("click");
    await flushPromises();

    expect(app.budgetsStore.items).toHaveLength(1);
    expect(app.budgetsStore.getBudget(id).data.cliente.nombre).toBe("Otro cliente");
  });
});
