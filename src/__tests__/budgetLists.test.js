import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("listas de borradores y generados", () => {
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

  describe("caso cero", () => {
    it("cada lista sin registros muestra su estado vacío y el botón vuelve al formulario", async () => {
      app = await mountApp("/generados");
      expect(app.wrapper.find("[data-test=empty-state]").text()).toContain(
        "Aún no has generado ningún presupuesto",
      );

      await app.go("/borradores");
      expect(app.wrapper.find("[data-test=empty-state]").text()).toContain(
        "Aún no tienes borradores",
      );
      expect(app.wrapper.findAll("[data-test=budget-card]")).toHaveLength(0);

      await app.wrapper.find("[data-test=empty-state] a").trigger("click");
      // la vista del formulario se carga bajo demanda
      await vi.waitFor(() =>
        expect(app.router.currentRoute.value.name).toBe("budget-new"),
      );
    });
  });

  describe("duplicar y eliminar", () => {
    it("duplicar crea un borrador, lo abre y la lista de generados no cambia", async () => {
      app = await mountApp();
      app.fillValid();
      await app.button("Descargar PDF").trigger("click");
      await flushPromises();
      await app.button("Nuevo presupuesto").trigger("click");
      await app.go("/generados");

      await app.button("Duplicar").trigger("click");
      await flushPromises();

      expect(app.budgetsStore.generated).toHaveLength(1);
      expect(app.budgetsStore.drafts).toHaveLength(1);
      expect(app.router.currentRoute.value.params.id).toBe(app.budgetsStore.drafts[0].id);
      expect(app.wrapper.find("[data-test=budget-status]").text()).toBe("Borrador");
    });

    it("cancelar al duplicar con cambios sin guardar no crea la copia", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.wrapper.find("#c-nombre").setValue("Sin guardar");
      await app.go("/borradores");

      window.confirm.mockReturnValueOnce(false);
      await app.button("Duplicar").trigger("click");
      await flushPromises();

      expect(app.budgetsStore.items).toHaveLength(1);
      expect(app.budgetStore.formBudget.cliente.nombre).toBe("Sin guardar");

      window.confirm.mockClear();
      await app.button("Duplicar").trigger("click");
      await flushPromises();

      expect(window.confirm).toHaveBeenCalledOnce();
      expect(app.budgetsStore.items).toHaveLength(2);
    });

    it("eliminar pide confirmación y, al borrar el último, vuelve el caso cero", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.button("Nuevo presupuesto").trigger("click");
      await app.go("/borradores");

      window.confirm.mockReturnValueOnce(false);
      await app.button("Eliminar").trigger("click");
      expect(app.budgetsStore.items).toHaveLength(1);

      await app.button("Eliminar").trigger("click");
      await flushPromises();
      expect(app.budgetsStore.items).toHaveLength(0);
      expect(app.wrapper.find("[data-test=empty-state]").exists()).toBe(true);
    });

    it("eliminar el registro abierto deja el formulario como presupuesto nuevo sin guardar", async () => {
      app = await mountApp();
      await app.wrapper.find("#c-nombre").setValue("Cliente");
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.go("/borradores");

      await app.button("Eliminar").trigger("click");
      await flushPromises();

      expect(app.budgetStore.currentBudgetId).toBeNull();
      expect(app.budgetStore.isDirty).toBe(true);
      expect(app.tab("Presupuesto").attributes("href")).toBe("/presupuesto/nuevo");
    });
  });
});
