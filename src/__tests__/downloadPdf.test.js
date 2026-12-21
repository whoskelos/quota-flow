import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("descargar PDF", () => {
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

  it("un borrador pasa a Generados y deja de estar en Borradores", async () => {
    app = await mountApp();
    app.fillValid();
    await app.button("Guardar borrador").trigger("click");
    await flushPromises();
    const id = app.budgetStore.currentBudgetId;

    await app.button("Descargar PDF").trigger("click");
    await flushPromises();

    expect(exportarPDF).toHaveBeenCalledOnce();
    expect(app.budgetsStore.getBudget(id).status).toBe("generated");
    expect(app.budgetsStore.items).toHaveLength(1);
    expect(app.tab("Borradores").text()).toBe("Borradores");
    expect(app.tab("Generados").text()).toContain("(1)");
    expect(app.wrapper.find("[data-test=save-message]").text()).toContain(
      "PDF generado",
    );
  });

  it("si el PDF falla no se crea ni cambia nada", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    exportarPDF.mockRejectedValue(new Error("fallo"));
    app = await mountApp();
    app.fillValid();
    await app.button("Guardar borrador").trigger("click");
    await flushPromises();
    const id = app.budgetStore.currentBudgetId;

    await app.button("Descargar PDF").trigger("click");
    await flushPromises();

    expect(app.budgetsStore.getBudget(id).status).toBe("draft");
    expect(app.budgetsStore.items).toHaveLength(1);
  });

  it("con campos obligatorios sin rellenar no se genera ni se registra", async () => {
    app = await mountApp();
    await app.button("Descargar PDF").trigger("click");
    await flushPromises();

    expect(exportarPDF).not.toHaveBeenCalled();
    expect(app.budgetsStore.items).toEqual([]);
  });
});
