import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("trabajo en curso", () => {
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

  describe("no perder ni duplicar trabajo", () => {
    const tryToLeave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    it("avisa al cerrar o recargar solo si hay cambios sin guardar", async () => {
      app = await mountApp();
      expect(tryToLeave()).toBe(false);

      await app.wrapper.find("#c-nombre").setValue("Cliente");
      expect(tryToLeave()).toBe(true);

      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      expect(tryToLeave()).toBe(false);
    });

    it("un doble clic en Descargar PDF genera un solo PDF", async () => {
      app = await mountApp();
      app.fillValid();
      const download = app.button("Descargar PDF");
      download.trigger("click");
      download.trigger("click");
      await flushPromises();

      expect(exportarPDF).toHaveBeenCalledOnce();
      expect(app.budgetsStore.items).toHaveLength(1);
    });
  });

  describe("pestañas y nuevo presupuesto", () => {
    it("Presupuesto apunta al registro que se está editando", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.go("/borradores");

      expect(app.tab("Presupuesto").attributes("href")).toBe(
        `/presupuesto/${app.budgetStore.currentBudgetId}`,
      );
    });

    it("Nuevo presupuesto vacía el formulario y desvincula el registro", async () => {
      app = await mountApp();
      await app.wrapper.find("#c-nombre").setValue("Cliente");
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();

      await app.button("Nuevo presupuesto").trigger("click");
      await flushPromises();

      expect(app.budgetStore.currentBudgetId).toBeNull();
      expect(app.budgetStore.formBudget.cliente.nombre).toBe("");
      expect(app.router.currentRoute.value.name).toBe("budget-new");
      expect(app.budgetsStore.items).toHaveLength(1);
    });

    it("Nuevo presupuesto con cambios sin guardar pide confirmación y respeta el cancelar", async () => {
      app = await mountApp();
      await app.wrapper.find("#c-nombre").setValue("Cliente");
      window.confirm.mockReturnValueOnce(false);

      await app.button("Nuevo presupuesto").trigger("click");

      expect(window.confirm).toHaveBeenCalledOnce();
      expect(app.budgetStore.formBudget.cliente.nombre).toBe("Cliente");
    });
  });
});
