import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { cloneData } from "@/utils/cloneData";

export const BUDGETS_STORAGE_KEY = "quota-flow:budgets";
const STORAGE_VERSION = 1;
const STATUSES = ["draft", "generated"];

const isValidBudget = (item) =>
  item &&
  typeof item.id === "string" &&
  STATUSES.includes(item.status) &&
  item.data &&
  typeof item.data === "object";

function readStorage() {
  let raw = null;
  try {
    raw = localStorage.getItem(BUDGETS_STORAGE_KEY);
    if (!raw) {
      return { items: [], error: null };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      throw new Error("Formato no reconocido");
    }
    return { items: parsed.items.filter(isValidBudget), error: null };
  } catch {
    // Si hay datos ilegibles se conserva una copia antes de que se sobrescriban.
    try {
      if (raw) {
        localStorage.setItem(`${BUDGETS_STORAGE_KEY}:corrupt`, raw);
      }
    } catch {
      // sin espacio o sin acceso: no hay nada más que hacer
    }
    return {
      items: [],
      error: "No se pudieron leer los presupuestos guardados en este navegador.",
    };
  }
}

// Un registro es un borrador ("draft") hasta que se descarga su PDF; entonces
// pasa a "generated" y ya no vuelve a ser borrador.
export const useBudgetsStore = defineStore("budgets", () => {
  const initial = readStorage();
  const items = ref(initial.items);
  const storageError = ref(initial.error);
  const notice = ref("");

  const persist = () => {
    try {
      localStorage.setItem(
        BUDGETS_STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, items: items.value }),
      );
      storageError.value = null;
    } catch {
      storageError.value =
        "No se pudo guardar en este navegador. Los cambios se perderán al recargar.";
    }
  };

  const nowISO = () => new Date().toISOString();

  // Más recientes primero; a igualdad de fecha, el último creado.
  const sortedBy = (status) =>
    items.value
      .filter((item) => item.status === status)
      .reverse()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const drafts = computed(() => sortedBy("draft"));
  const generated = computed(() => sortedBy("generated"));

  const getBudget = (id) => items.value.find((item) => item.id === id);

  const create = (data, status) => {
    const now = nowISO();
    const budget = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      status,
      generatedAt: status === "generated" ? now : null,
      data: cloneData(data),
    };
    items.value.push(budget);
    return budget;
  };

  // Guarda sin validar. Sobre un registro ya generado solo actualiza los datos:
  // nunca lo devuelve a borrador.
  const saveDraft = (data, id = null) => {
    const existing = id ? getBudget(id) : null;
    if (!existing) {
      const budget = create(data, "draft");
      persist();
      return budget.id;
    }
    existing.data = cloneData(data);
    existing.updatedAt = nowISO();
    persist();
    return existing.id;
  };

  const markGenerated = (data, id = null) => {
    const existing = id ? getBudget(id) : null;
    if (!existing) {
      const budget = create(data, "generated");
      persist();
      return budget.id;
    }
    const now = nowISO();
    existing.data = cloneData(data);
    existing.status = "generated";
    existing.generatedAt = now;
    existing.updatedAt = now;
    persist();
    return existing.id;
  };

  const duplicateBudget = (id) => {
    const source = getBudget(id);
    if (!source) {
      return null;
    }
    const data = cloneData(source.data);
    if (data.cliente) {
      data.cliente.fechaEmision = nowISO().slice(0, 10);
    }
    const budget = create(data, "draft");
    persist();
    return budget.id;
  };

  const deleteBudget = (id) => {
    const index = items.value.findIndex((item) => item.id === id);
    if (index === -1) {
      return false;
    }
    items.value.splice(index, 1);
    persist();
    return true;
  };

  const setNotice = (message) => {
    notice.value = message;
  };
  const clearNotice = () => {
    notice.value = "";
  };

  return {
    items,
    storageError,
    notice,
    drafts,
    generated,
    getBudget,
    saveDraft,
    markGenerated,
    duplicateBudget,
    deleteBudget,
    setNotice,
    clearNotice,
  };
});
