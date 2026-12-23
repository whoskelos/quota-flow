import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { fetchBudgets, pushBudget } from "@/lib/budgetsApi";
import { cloneData } from "@/utils/cloneData";
import { MAX_ATTEMPTS, backoffDelay } from "@/utils/retry";
import { needsAttention } from "@/utils/syncStatus";

export const BUDGETS_STORAGE_KEY = "quota-flow:budgets";
// 1: sin estado de sincronización. 2: cada registro lleva `sync` y `deletedAt`.
const STORAGE_VERSION = 2;
const STATUSES = ["draft", "generated"];

const isValidBudget = (item) =>
  item &&
  typeof item.id === "string" &&
  STATUSES.includes(item.status) &&
  item.data &&
  typeof item.data === "object";

// Lo guardado con la versión 1 no se ha subido nunca: pasa a pendiente.
const normalize = (item) => {
  const sync = item.sync ?? "pending";
  return {
    deletedAt: null,
    syncError: null,
    rev: 0,
    ...item,
    sync,
    // Lo que se cerró sin subir figura como "no está en la nube" hasta que se suba.
    syncFailed: item.syncFailed ?? sync !== "synced",
  };
};

function readStorage() {
  let raw = null;
  try {
    raw = localStorage.getItem(BUDGETS_STORAGE_KEY);
    if (!raw) {
      return { records: [], error: null };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      throw new Error("Formato no reconocido");
    }
    return { records: parsed.items.filter(isValidBudget).map(normalize), error: null };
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
      records: [],
      error: "No se pudieron leer los presupuestos guardados en este navegador.",
    };
  }
}

const isNewer = (a, b) => Date.parse(a) > Date.parse(b);

// Un registro es un borrador ("draft") hasta que se descarga su PDF; entonces
// pasa a "generated" y ya no vuelve a ser borrador.
//
// Cada registro se guarda siempre en este navegador y, con sesión iniciada, también
// en la nube. `sync` indica en qué punto está:
//   "synced"   la nube tiene esta versión
//   "pending"  falta subirla (se reintenta sola)
//   "error"    la nube la ha rechazado y reintentar no lo arregla
// `syncFailed` distingue "pendiente" de "ya se intentó y no se pudo": solo en el
// segundo caso se avisa (mientras se sube no hay que alarmar).
// `rev` cuenta los cambios locales: sirve para saber si se editó mientras se subía
// (la fecha no basta, dos cambios pueden caer en el mismo milisegundo).
// Un registro borrado se conserva con `deletedAt` hasta que la nube lo confirma.
export const useBudgetsStore = defineStore("budgets", () => {
  const initial = readStorage();
  const records = ref(initial.records);
  const storageError = ref(initial.error);
  const notice = ref("");
  // La sesión ha dejado de ser válida durante la sincronización: hay que volver a entrar.
  const authExpired = ref(false);

  // Lo que ve la interfaz: sin los borrados pendientes de confirmar.
  const items = computed(() => records.value.filter((item) => !item.deletedAt));

  const persist = () => {
    try {
      localStorage.setItem(
        BUDGETS_STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, items: records.value }),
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
  const findRecord = (id) => records.value.find((item) => item.id === id);

  // ---------------------------------------------------------------------------
  // Sincronización con la nube
  // ---------------------------------------------------------------------------
  let started = false;
  // Se cancela al parar la sincronización (cerrar sesión): aborta lo que esté en vuelo.
  let session = null;
  let pulling = null;
  const attempts = new Map();
  const timers = new Map();
  const inFlight = new Set();
  const editedWhileUploading = new Set();

  const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

  const clearTimer = (id) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
  };

  const dropRecord = (id) => {
    const index = records.value.findIndex((item) => item.id === id);
    if (index !== -1) {
      records.value.splice(index, 1);
    }
  };

  const markSynced = (record) => {
    record.sync = "synced";
    record.syncError = null;
    record.syncFailed = false;
  };

  // La subida no se ha podido hacer: se avisa de que solo está en este dispositivo.
  const markUnreachable = (record) => {
    if (record.sync === "pending" && !record.syncFailed) {
      record.syncFailed = true;
      persist();
    }
  };

  function handleFailure(id, error) {
    const record = findRecord(id);
    // Cancelada a propósito (cierre de sesión): no es un fallo ni hay que reintentar.
    if (!record || error.kind === "aborted") {
      return;
    }
    if (error.kind === "auth") {
      authExpired.value = true;
      markUnreachable(record);
      return;
    }
    if (error.kind === "permanent") {
      record.sync = "error";
      record.syncError = error.message;
      persist();
      return;
    }
    markUnreachable(record);
    // Sin conexión o fallo del servidor: nuevo intento con espera creciente. Al agotarlos
    // queda pendiente hasta que vuelva la red, se abra la app o se pulse "Reintentar".
    const attempt = (attempts.get(id) ?? 0) + 1;
    attempts.set(id, attempt);
    if (attempt >= MAX_ATTEMPTS) {
      return;
    }
    clearTimer(id);
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id);
        void syncOne(id);
      }, backoffDelay(attempt)),
    );
  }

  // Sube un registro. Solo hay una subida a la vez por registro: si se edita
  // mientras sube, al terminar se envía la última versión.
  async function syncOne(id) {
    if (inFlight.has(id)) {
      editedWhileUploading.add(id);
      return;
    }
    const record = findRecord(id);
    if (!started || !online() || !record || record.sync !== "pending") {
      return;
    }
    inFlight.add(id);
    const snapshot = cloneData(record);
    try {
      const { applied } = await pushBudget(snapshot, session?.signal);
      attempts.delete(id);
      const current = findRecord(id);
      if (!current) {
        return;
      }
      if (!applied) {
        // La nube tiene algo más reciente: gana esa versión.
        await pullAll();
      } else if (current.rev !== snapshot.rev) {
        editedWhileUploading.add(id);
      } else if (current.deletedAt) {
        dropRecord(id);
        persist();
      } else {
        markSynced(current);
        persist();
      }
    } catch (error) {
      handleFailure(id, error);
    } finally {
      inFlight.delete(id);
      if (editedWhileUploading.delete(id)) {
        await syncOne(id);
      }
    }
  }

  const queueSync = (id) => {
    if (!started || !online()) {
      const record = findRecord(id);
      if (record) {
        markUnreachable(record);
      }
      return;
    }
    clearTimer(id);
    attempts.delete(id);
    void syncOne(id);
  };

  // Descarga lo de la nube y lo fusiona: a igualdad de registro, gana la fecha más reciente.
  // Si ya hay una descarga en curso se reutiliza (arranque y vuelta de la red a la vez).
  const pullAll = () => {
    pulling ??= downloadAndMerge().finally(() => {
      pulling = null;
    });
    return pulling;
  };

  async function downloadAndMerge() {
    const remote = await fetchBudgets(session?.signal);
    const remoteIds = new Set();
    for (const row of remote) {
      remoteIds.add(row.id);
      const local = findRecord(row.id);
      if (!local) {
        if (!row.deletedAt) {
          records.value.push({ ...row, sync: "synced", syncError: null });
        }
      } else if (isNewer(row.updatedAt, local.updatedAt)) {
        if (row.deletedAt) {
          dropRecord(row.id);
        } else {
          Object.assign(local, row);
          markSynced(local);
        }
      } else if (row.updatedAt === local.updatedAt && local.sync !== "synced") {
        // La nube ya tiene exactamente esta versión (p. ej. se perdió la respuesta).
        if (local.deletedAt) {
          dropRecord(row.id);
        } else {
          markSynced(local);
        }
      }
    }
    // Lo que figura como subido y ya no está en la nube se vuelve a subir.
    for (const local of records.value) {
      if (local.sync === "synced" && !remoteIds.has(local.id)) {
        local.sync = "pending";
      }
    }
    persist();
  }

  async function syncAll() {
    if (!started || !online()) {
      records.value.forEach(markUnreachable);
      return;
    }
    try {
      await pullAll();
    } catch (error) {
      if (error.kind === "aborted") {
        return;
      }
      if (error.kind === "auth") {
        authExpired.value = true;
      }
      records.value.forEach(markUnreachable);
      return;
    }
    for (const record of [...records.value]) {
      if (record.sync === "pending") {
        attempts.delete(record.id);
        await syncOne(record.id);
      }
    }
  }

  // Botón "Reintentar": también da otra oportunidad a lo que la nube rechazó.
  async function retrySync() {
    for (const record of records.value) {
      if (record.sync === "error") {
        record.sync = "pending";
        record.syncError = null;
      }
    }
    persist();
    await syncAll();
  }

  const onOnline = () => {
    void syncAll();
  };

  async function startSync() {
    if (started) {
      return;
    }
    started = true;
    session = new AbortController();
    authExpired.value = false;
    window.addEventListener("online", onOnline);
    await syncAll();
  }

  function stopSync() {
    started = false;
    session?.abort();
    session = null;
    window.removeEventListener("online", onOnline);
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    attempts.clear();
    authExpired.value = false;
  }

  const notInCloudCount = computed(
    () => items.value.filter(needsAttention).length,
  );

  // ---------------------------------------------------------------------------
  // Cambios del usuario
  // ---------------------------------------------------------------------------
  const create = (data, status) => {
    const now = nowISO();
    const budget = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      status,
      generatedAt: status === "generated" ? now : null,
      deletedAt: null,
      sync: "pending",
      syncError: null,
      syncFailed: false,
      rev: 1,
      data: cloneData(data),
    };
    records.value.push(budget);
    return budget;
  };

  const touch = (record, now) => {
    record.updatedAt = now;
    record.rev = (record.rev ?? 0) + 1;
    record.sync = "pending";
    record.syncError = null;
    record.syncFailed = false;
  };

  // Guarda sin validar. Sobre un registro ya generado solo actualiza los datos:
  // nunca lo devuelve a borrador.
  const saveDraft = (data, id = null) => {
    const existing = id ? getBudget(id) : null;
    let savedId;
    if (!existing) {
      savedId = create(data, "draft").id;
    } else {
      existing.data = cloneData(data);
      touch(existing, nowISO());
      savedId = existing.id;
    }
    persist();
    queueSync(savedId);
    return savedId;
  };

  const markGenerated = (data, id = null) => {
    const existing = id ? getBudget(id) : null;
    let savedId;
    if (!existing) {
      savedId = create(data, "generated").id;
    } else {
      const now = nowISO();
      existing.data = cloneData(data);
      existing.status = "generated";
      existing.generatedAt = now;
      touch(existing, now);
      savedId = existing.id;
    }
    persist();
    queueSync(savedId);
    return savedId;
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
    queueSync(budget.id);
    return budget.id;
  };

  // El registro se conserva marcado como borrado hasta que la nube lo confirma, para
  // que no reaparezca al descargar. Su contenido se vacía ya: del presupuesto
  // borrado solo queda la marca, no los datos del cliente ni los importes.
  const deleteBudget = (id) => {
    const record = getBudget(id);
    if (!record) {
      return false;
    }
    record.data = {};
    record.deletedAt = nowISO();
    touch(record, record.deletedAt);
    persist();
    queueSync(id);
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
    authExpired,
    notInCloudCount,
    drafts,
    generated,
    getBudget,
    saveDraft,
    markGenerated,
    duplicateBudget,
    deleteBudget,
    setNotice,
    clearNotice,
    startSync,
    stopSync,
    syncAll,
    retrySync,
  };
});
