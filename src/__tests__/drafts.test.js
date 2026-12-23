import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("borradores", () => {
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

  describe("guardar borrador", () => {
    it("guarda aunque el formulario esté vacío, sin mostrar el aviso de campos", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();

      expect(app.budgetsStore.drafts).toHaveLength(1);
      expect(app.wrapper.find("#missing-fields-callout").exists()).toBe(false);
      expect(app.wrapper.find("[data-test=save-message]").text()).toBe(
        "Borrador guardado.",
      );
    });

    it("la URL pasa a /presupuesto/:id y un segundo guardado no duplica", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      const { id } = app.router.currentRoute.value.params;

      expect(app.router.currentRoute.value.name).toBe("budget");
      expect(id).toBe(app.budgetsStore.drafts[0].id);

      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      expect(app.budgetsStore.items).toHaveLength(1);
    });

    it("el contador de Borradores sube y el borrador aparece en la lista", async () => {
      app = await mountApp();
      await app.wrapper.find("#c-nombre").setValue("Ayuntamiento");
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();

      expect(app.tab("Borradores").text()).toContain("(1)");

      await app.go("/borradores");
      expect(app.wrapper.findAll("[data-test=budget-card]")).toHaveLength(1);
      expect(app.wrapper.text()).toContain("Ayuntamiento");
      expect(app.wrapper.text()).toContain("Sin título");
    });
  });

  describe("marca de incompleto", () => {
    it("aparece en un borrador a medias y no en uno completo", async () => {
      app = await mountApp();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.go("/borradores");
      expect(app.wrapper.find("[data-test=incomplete-badge]").exists()).toBe(true);

      await app.go(`/presupuesto/${app.budgetStore.currentBudgetId}`);
      app.fillValid();
      await app.button("Guardar borrador").trigger("click");
      await flushPromises();
      await app.go("/borradores");
      expect(app.wrapper.find("[data-test=incomplete-badge]").exists()).toBe(false);
    });
  });
});
