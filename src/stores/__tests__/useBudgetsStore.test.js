import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import {
  BUDGETS_STORAGE_KEY,
  useBudgetsStore,
} from "@/stores/useBudgetsStore";

const sampleData = (overrides = {}) => ({
  cliente: {
    titulo: "Gala",
    nombre: "Ayuntamiento",
    evento: "Navidad",
    fechaEmision: "2020-01-01",
    fechasEvento: "",
  },
  opciones: [{ id: "o1", lineas: [], descuentoPct: 0, totalManual: null }],
  dietas: { activo: false },
  transporte: { activo: false },
  alojamiento: { activo: false },
  serviciosExtras: [],
  iva: "+ IVA",
  ...overrides,
});

const freshStore = () => {
  setActivePinia(createPinia());
  return useBudgetsStore();
};

describe("useBudgetsStore", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("guardar de nuevo con el mismo id actualiza sin duplicar", () => {
    const store = freshStore();
    const id = store.saveDraft(sampleData());
    vi.setSystemTime(new Date("2026-03-01T11:00:00Z"));
    const sameId = store.saveDraft(
      sampleData({ iva: "IVA incluido" }),
      id,
    );

    expect(sameId).toBe(id);
    expect(store.items).toHaveLength(1);
    expect(store.getBudget(id).data.iva).toBe("IVA incluido");
    expect(store.getBudget(id).updatedAt).not.toBe(store.getBudget(id).createdAt);
  });

  it("guarda una copia: cambiar el original no altera el registro", () => {
    const store = freshStore();
    const data = sampleData();
    const id = store.saveDraft(data);
    data.cliente.nombre = "Cambiado después";

    expect(store.getBudget(id).data.cliente.nombre).toBe("Ayuntamiento");
  });

  it("markGenerated pasa un borrador a generado y fija generatedAt", () => {
    const store = freshStore();
    const id = store.saveDraft(sampleData());
    vi.setSystemTime(new Date("2026-03-02T09:00:00Z"));
    store.markGenerated(sampleData({ iva: "IVA incluido" }), id);

    const budget = store.getBudget(id);
    expect(budget.status).toBe("generated");
    expect(budget.generatedAt).toBe("2026-03-02T09:00:00.000Z");
    expect(budget.data.iva).toBe("IVA incluido");
    expect(store.drafts).toHaveLength(0);
    expect(store.generated).toHaveLength(1);
  });

  it("markGenerated sin registro previo crea uno ya generado", () => {
    const store = freshStore();
    const id = store.markGenerated(sampleData());

    expect(store.getBudget(id).status).toBe("generated");
    expect(store.items).toHaveLength(1);
  });

  it("regenerar actualiza el mismo registro y refresca generatedAt", () => {
    const store = freshStore();
    const id = store.markGenerated(sampleData());
    vi.setSystemTime(new Date("2026-03-05T09:00:00Z"));
    store.markGenerated(sampleData({ iva: "IVA incluido" }), id);

    expect(store.items).toHaveLength(1);
    expect(store.getBudget(id).generatedAt).toBe("2026-03-05T09:00:00.000Z");
  });

  it("guardar cambios sobre un generado no lo devuelve a borrador", () => {
    const store = freshStore();
    const id = store.markGenerated(sampleData());
    const { generatedAt } = store.getBudget(id);
    vi.setSystemTime(new Date("2026-03-05T09:00:00Z"));
    store.saveDraft(sampleData({ iva: "IVA incluido" }), id);

    const budget = store.getBudget(id);
    expect(budget.status).toBe("generated");
    expect(budget.generatedAt).toBe(generatedAt);
    expect(budget.data.iva).toBe("IVA incluido");
    expect(store.drafts).toHaveLength(0);
  });

  it("ordena por última modificación, el más reciente primero", () => {
    const store = freshStore();
    const first = store.saveDraft(sampleData());
    vi.setSystemTime(new Date("2026-03-01T11:00:00Z"));
    const second = store.saveDraft(sampleData());
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    store.saveDraft(sampleData({ iva: "x" }), first);

    expect(store.drafts.map((b) => b.id)).toEqual([first, second]);
  });

  it("elimina un registro y devuelve false si no existe", () => {
    const store = freshStore();
    const id = store.saveDraft(sampleData());

    expect(store.deleteBudget("no-existe")).toBe(false);
    expect(store.deleteBudget(id)).toBe(true);
    expect(store.items).toEqual([]);
  });

  describe("duplicar", () => {
    it("crea un borrador nuevo e independiente del original", () => {
      const store = freshStore();
      const id = store.markGenerated(sampleData());
      const copyId = store.duplicateBudget(id);

      expect(copyId).not.toBe(id);
      expect(store.getBudget(copyId).status).toBe("draft");
      expect(store.getBudget(copyId).generatedAt).toBeNull();
      expect(store.getBudget(id).status).toBe("generated");

      store.getBudget(copyId).data.cliente.nombre = "Otro";
      expect(store.getBudget(id).data.cliente.nombre).toBe("Ayuntamiento");
    });

    it("pone la fecha de emisión de hoy y conserva el resto", () => {
      const store = freshStore();
      const id = store.saveDraft(sampleData());
      const copy = store.getBudget(store.duplicateBudget(id));

      expect(copy.data.cliente.fechaEmision).toBe("2026-03-01");
      expect(copy.data.cliente.titulo).toBe("Gala");
    });

    it("con un id inexistente no hace nada", () => {
      const store = freshStore();
      expect(store.duplicateBudget("no-existe")).toBeNull();
      expect(store.items).toEqual([]);
    });
  });

  describe("persistencia en localStorage", () => {
    it("se recupera tras recargar (nuevo store)", () => {
      const id = freshStore().saveDraft(sampleData());
      const reloaded = freshStore();

      expect(reloaded.getBudget(id).data.cliente.nombre).toBe("Ayuntamiento");
      expect(JSON.parse(localStorage.getItem(BUDGETS_STORAGE_KEY)).version).toBe(1);
    });

    it("con JSON corrupto arranca vacío, avisa y conserva una copia", () => {
      localStorage.setItem(BUDGETS_STORAGE_KEY, "{no es json");
      const store = freshStore();

      expect(store.items).toEqual([]);
      expect(store.storageError).toBeTruthy();
      expect(localStorage.getItem(`${BUDGETS_STORAGE_KEY}:corrupt`)).toBe(
        "{no es json",
      );
    });

    it("ignora registros con forma inválida", () => {
      localStorage.setItem(
        BUDGETS_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          items: [{ id: 5 }, null, { id: "a", status: "otro", data: {} }],
        }),
      );
      expect(freshStore().items).toEqual([]);
    });

    it("si localStorage falla al escribir, no rompe y avisa", () => {
      const store = freshStore();
      const spy = vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new Error("QuotaExceededError");
        });

      const id = store.saveDraft(sampleData());

      expect(store.getBudget(id)).toBeDefined();
      expect(store.storageError).toBeTruthy();
      spy.mockRestore();
    });
  });
});
