import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import { createMemoryHistory } from "vue-router";
import { createAppRouter } from "@/router";
import BudgetForm from "@/components/budget/BudgetForm.vue";
import { useBudgetStore } from "@/stores/useBudgetStore";

const exportarPDF = vi.fn();
vi.mock("@/utils/useBudgetPDF", () => ({
  useBudgetPdf: () => ({ exportarPDF }),
}));

describe("guardar con campos obligatorios sin rellenar", () => {
  let wrapper;
  let store;
  let scrolled;

  const downloadButton = () =>
    wrapper.findAll("button").find((b) => b.text().includes("Descargar PDF"));
  const callout = () => wrapper.find("#missing-fields-callout");
  const clickDownload = async () => {
    await downloadButton().trigger("click");
    await nextTick();
  };

  beforeEach(() => {
    exportarPDF.mockReset();
    scrolled = [];
    Element.prototype.scrollIntoView = vi.fn(function scroll() {
      scrolled.push(this.id);
    });

    setActivePinia(createPinia());
    store = useBudgetStore();
    localStorage.clear();
    const router = createAppRouter(createMemoryHistory());
    wrapper = mount(BudgetForm, {
      attachTo: document.body,
      global: { plugins: [router] },
    });
  });

  afterEach(() => {
    wrapper.unmount();
  });

  it("cada intento muestra el aviso, hace scroll hasta él y no genera el PDF", async () => {
    await clickDownload();

    expect(exportarPDF).not.toHaveBeenCalled();
    expect(callout().exists()).toBe(true);
    expect(callout().text()).toContain("Faltan 4 campos obligatorios");
    await clickDownload();
    expect(scrolled).toEqual(Array(2).fill("missing-fields-callout"));
  });

  it("pulsar un enlace del aviso hace scroll y da foco a su campo", async () => {
    await clickDownload();
    scrolled.length = 0;

    const link = callout()
      .findAll("a")
      .find((a) => a.text() === "Nombre del cliente");
    await link.trigger("click");

    expect(scrolled).toEqual(["c-nombre"]);
    expect(document.activeElement.id).toBe("c-nombre");
  });

  it("el aviso se actualiza al rellenar y desaparece al completar todo", async () => {
    await clickDownload();

    await wrapper.find("#c-titulo").setValue("Presupuesto");
    expect(callout().text()).toContain("Faltan 3 campos");

    await wrapper.find("#c-nombre").setValue("Cliente");
    await wrapper.find("#c-evento").setValue("Evento");
    store.addOffer(0, { id: 1, name: "Pase", units: 1, unitPrice: 10 });
    await nextTick();

    expect(callout().exists()).toBe(false);
  });

  it("todos los enlaces del aviso apuntan a inputs que existen", async () => {
    store.addOffer(0, { id: 1, name: "Pase", units: 0, unitPrice: 0 });
    store.addServicioExtra();
    await nextTick();
    await clickDownload();

    const ids = store.missingFields.map((field) => field.id);
    expect(ids.length).toBeGreaterThan(5);
    ids.forEach((id) => {
      expect(document.getElementById(id), id).not.toBeNull();
    });
  });
});
