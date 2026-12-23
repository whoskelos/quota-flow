import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory } from "vue-router";
import { createAppRouter } from "@/router";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

describe("rutas", () => {
  let router;
  let budgetStore;
  let budgetsStore;

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    budgetStore = useBudgetStore();
    budgetsStore = useBudgetsStore();
    router = createAppRouter(createMemoryHistory());
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  const go = async (path) => {
    await router.push(path);
    return router.currentRoute.value;
  };

  it("la raíz y las rutas desconocidas llevan a /presupuesto/nuevo", async () => {
    expect((await go("/")).fullPath).toBe("/presupuesto/nuevo");
    await go("/borradores");
    expect((await go("/no/existe")).fullPath).toBe("/presupuesto/nuevo");
  });

  it("un id inexistente redirige a /borradores con un aviso", async () => {
    const route = await go("/presupuesto/no-existe");

    expect(route.name).toBe("drafts");
    expect(budgetsStore.notice).toMatch(/ya no existe/);
  });

  it("abrir un registro sin cambios pendientes carga sus datos sin preguntar", async () => {
    const id = budgetsStore.saveDraft({
      ...JSON.parse(JSON.stringify(budgetStore.formBudget)),
      cliente: { nombre: "Guardado", evento: "", titulo: "", fechaEmision: "" },
    });

    const route = await go(`/presupuesto/${id}`);

    expect(route.name).toBe("budget");
    expect(budgetStore.currentBudgetId).toBe(id);
    expect(budgetStore.formBudget.cliente.nombre).toBe("Guardado");
    expect(budgetStore.isDirty).toBe(false);
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it("con un registro abierto, /presupuesto/nuevo lleva a ese registro", async () => {
    const id = budgetsStore.saveDraft(budgetStore.formBudget);
    await go(`/presupuesto/${id}`);

    expect((await go("/presupuesto/nuevo")).params.id).toBe(id);
  });

  describe("cambios sin guardar", () => {
    let id;

    beforeEach(() => {
      id = budgetsStore.saveDraft(budgetStore.formBudget);
    });

    it("pide confirmación antes de sobrescribir el formulario", async () => {
      budgetStore.formBudget.cliente.nombre = "Sin guardar";
      await go(`/presupuesto/${id}`);

      expect(window.confirm).toHaveBeenCalledOnce();
      expect(budgetStore.currentBudgetId).toBe(id);
      expect(budgetStore.formBudget.cliente.nombre).toBe("");
    });

    it("si se cancela, se queda donde estaba y conserva los cambios", async () => {
      window.confirm.mockReturnValue(false);
      budgetStore.formBudget.cliente.nombre = "Sin guardar";
      await go("/borradores");
      await go(`/presupuesto/${id}`);

      expect(router.currentRoute.value.name).toBe("drafts");
      expect(budgetStore.currentBudgetId).toBeNull();
      expect(budgetStore.formBudget.cliente.nombre).toBe("Sin guardar");
    });

    it("navegar a las listas no pregunta ni pierde el formulario", async () => {
      budgetStore.formBudget.cliente.nombre = "Sin guardar";
      await go("/borradores");
      await go("/generados");
      await go("/presupuesto/nuevo");

      expect(window.confirm).not.toHaveBeenCalled();
      expect(budgetStore.formBudget.cliente.nombre).toBe("Sin guardar");
    });
  });
});
