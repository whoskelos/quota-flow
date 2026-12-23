import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { BUDGETS_STORAGE_KEY, useBudgetsStore } from "@/stores/useBudgetsStore";
import { MAX_ATTEMPTS } from "@/utils/retry";
import {
  cloud,
  cloudFails,
  fakeSupabase,
  networkDown,
} from "@/__tests__/helpers/fakeSupabase";

const sampleData = (nombre = "Ayuntamiento") => ({
  cliente: { titulo: "Gala", nombre, evento: "Navidad", fechaEmision: "2026-12-01" },
  opciones: [],
});

const freshStore = () => {
  setActivePinia(createPinia());
  return useBudgetsStore();
};

const cloudRow = (overrides = {}) => ({
  id: "remoto",
  status: "draft",
  data: sampleData("Remoto"),
  generated_at: null,
  created_at: "2026-12-10T10:00:00+00:00",
  updated_at: "2026-12-10T10:00:00+00:00",
  deleted_at: null,
  ...overrides,
});

const stored = () => JSON.parse(localStorage.getItem(BUDGETS_STORAGE_KEY)).items;

describe("sincronización con la nube", () => {
  let store;

  beforeEach(async () => {
    store = freshStore();
    await store.startSync();
  });

  afterEach(() => {
    store.stopSync();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("guarda en este navegador y sube a la nube", async () => {
    const id = store.saveDraft(sampleData());

    await vi.waitFor(() => expect(store.getBudget(id).sync).toBe("synced"));
    expect(cloud.rows.get(id).data.cliente.nombre).toBe("Ayuntamiento");
    expect(stored()[0].sync).toBe("synced");
  });

  it("sin sesión (sin sincronización) solo guarda en local y queda pendiente", async () => {
    store.stopSync();

    const id = store.saveDraft(sampleData());
    // Se da tiempo a que una subida indebida llegara a producirse.
    await flushPromises();

    expect(store.getBudget(id).sync).toBe("pending");
    expect(cloud.pushes).toHaveLength(0);
    expect(stored()).toHaveLength(1);
  });

  describe("cuando falla la red", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(Math, "random").mockReturnValue(1);
      networkDown();
    });

    it("no pierde el presupuesto y lo marca pendiente", async () => {
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(0);

      expect(store.getBudget(id).sync).toBe("pending");
      expect(stored()[0].data.cliente.nombre).toBe("Ayuntamiento");
      expect(store.notInCloudCount).toBe(1);
    });

    it("reintenta solo con espera creciente y sube al volver la conexión", async () => {
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(0);
      expect(cloud.pushes).toHaveLength(0);

      cloud.fail = null;
      await vi.advanceTimersByTimeAsync(4000);

      expect(store.getBudget(id).sync).toBe("synced");
      expect(cloud.rows.has(id)).toBe(true);
    });

    it("tras agotar los intentos deja de insistir hasta que se pulsa Reintentar", async () => {
      const callsBefore = fakeSupabase.from.mock.calls.length;
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);

      expect(fakeSupabase.from.mock.calls.length - callsBefore).toBe(MAX_ATTEMPTS);
      expect(store.getBudget(id).sync).toBe("pending");

      cloud.fail = null;
      await store.retrySync();
      expect(store.getBudget(id).sync).toBe("synced");
    });

    it("al recuperar la conexión (evento online) sube lo pendiente", async () => {
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
      expect(store.getBudget(id).sync).toBe("pending");

      cloud.fail = null;
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);

      expect(store.getBudget(id).sync).toBe("synced");
    });
  });

  describe("errores que reintentar no arregla", () => {
    it("un rechazo de permisos queda como error y no se reintenta", async () => {
      vi.useFakeTimers();
      cloudFails(403, "42501");

      const callsBefore = fakeSupabase.from.mock.calls.length;
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);

      expect(store.getBudget(id).sync).toBe("error");
      expect(store.getBudget(id).data.cliente.nombre).toBe("Ayuntamiento");
      // Un único intento: no se insiste con algo que la nube va a seguir rechazando.
      expect(fakeSupabase.from.mock.calls.length - callsBefore).toBe(1);

      cloud.fail = null;
      await store.retrySync();
      expect(store.getBudget(id).sync).toBe("synced");
    });

    it("una sesión no válida (401) avisa para volver a entrar y conserva lo pendiente", async () => {
      cloudFails(401);

      const id = store.saveDraft(sampleData());
      await vi.waitFor(() => expect(store.authExpired).toBe(true));

      expect(store.getBudget(id).sync).toBe("pending");
    });
  });

  describe("peticiones en vuelo", () => {
    it("al parar la sincronización (cerrar sesión) no entra nada de la nube en el dispositivo", async () => {
      store.stopSync();
      cloud.rows.set("remoto", cloudRow());
      cloud.hang = true;
      store = freshStore();
      const started = store.startSync();

      store.stopSync();
      cloud.hang = false;
      await started;
      await flushPromises();

      expect(store.items).toEqual([]);
      expect(stored()).toEqual([]);
    });

    it("cancelar no cuenta como fallo: no marca nada ni programa reintentos", async () => {
      vi.useFakeTimers();
      cloud.hang = true;
      const id = store.saveDraft(sampleData());
      await vi.advanceTimersByTimeAsync(0);
      const callsBefore = fakeSupabase.from.mock.calls.length;

      store.stopSync();
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);

      expect(fakeSupabase.from.mock.calls.length).toBe(callsBefore);
      expect(store.getBudget(id).syncFailed).toBe(false);
    });

    it("una petición colgada se corta por tiempo y se avisa de que no está en la nube", async () => {
      const abortAfterShortWait = () => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), 20);
        return controller.signal;
      };
      vi.spyOn(AbortSignal, "timeout").mockImplementation(abortAfterShortWait);
      cloud.hang = true;

      const id = store.saveDraft(sampleData());

      await vi.waitFor(() => expect(store.getBudget(id).syncFailed).toBe(true));
      expect(store.getBudget(id).sync).toBe("pending");
    });

    it("dos descargas a la vez comparten una sola petición", async () => {
      const callsBefore = fakeSupabase.from.mock.calls.length;

      await Promise.all([store.syncAll(), store.syncAll()]);

      expect(fakeSupabase.from.mock.calls.length - callsBefore).toBe(1);
    });
  });

  it("si se edita mientras sube, acaba en la nube la última versión", async () => {
    const id = store.saveDraft(sampleData("Primera"));
    store.saveDraft(sampleData("Segunda"), id);

    await vi.waitFor(() => expect(store.getBudget(id).sync).toBe("synced"));
    expect(cloud.rows.get(id).data.cliente.nombre).toBe("Segunda");
  });

  describe("borrar", () => {
    it("sin conexión desaparece de las listas y se borra de la nube al volver", async () => {
      const id = store.saveDraft(sampleData());
      await vi.waitFor(() => expect(store.getBudget(id).sync).toBe("synced"));

      networkDown();
      store.deleteBudget(id);
      await vi.waitFor(() => expect(store.getBudget(id)).toBeUndefined());
      expect(store.items).toEqual([]);
      expect(stored()).toHaveLength(1);

      cloud.fail = null;
      await store.syncAll();

      expect(cloud.rows.get(id).deleted_at).toBeTruthy();
      expect(stored()).toHaveLength(0);
    });

    it("de lo borrado no queda el contenido, ni en el dispositivo ni en la nube", async () => {
      const id = store.saveDraft(sampleData("Cliente confidencial"));
      await vi.waitFor(() => expect(store.getBudget(id).sync).toBe("synced"));
      expect(JSON.stringify([...cloud.rows.values()])).toContain("Cliente confidencial");

      networkDown();
      store.deleteBudget(id);
      await flushPromises();
      // Aunque aún no se haya podido avisar a la nube, el dispositivo ya no lo conserva.
      expect(localStorage.getItem(BUDGETS_STORAGE_KEY)).not.toContain("Cliente confidencial");

      cloud.fail = null;
      await store.syncAll();

      expect(cloud.rows.get(id).deleted_at).toBeTruthy();
      expect(JSON.stringify([...cloud.rows.values()])).not.toContain("Cliente confidencial");
    });

    it("un presupuesto borrado en otro dispositivo desaparece al sincronizar", async () => {
      const id = store.saveDraft(sampleData());
      await vi.waitFor(() => expect(store.getBudget(id).sync).toBe("synced"));

      cloud.rows.set(id, {
        ...cloud.rows.get(id),
        updated_at: new Date(Date.now() + 60000).toISOString(),
        deleted_at: new Date(Date.now() + 60000).toISOString(),
      });
      await store.syncAll();

      expect(store.getBudget(id)).toBeUndefined();
    });
  });

  describe("fusión con lo que hay en la nube", () => {
    it("trae los presupuestos de otros dispositivos", async () => {
      cloud.rows.set("remoto", cloudRow());

      await store.syncAll();

      expect(store.getBudget("remoto").data.cliente.nombre).toBe("Remoto");
      expect(store.getBudget("remoto").sync).toBe("synced");
    });

    it("si la nube tiene una versión más reciente, gana frente a una pendiente", async () => {
      networkDown();
      const id = store.saveDraft(sampleData("Local"));
      const localVersion = store.getBudget(id).updatedAt;
      cloud.fail = null;
      cloud.rows.set(
        id,
        cloudRow({
          id,
          data: sampleData("Nube"),
          created_at: localVersion,
          updated_at: new Date(Date.parse(localVersion) + 60000).toISOString(),
        }),
      );

      await store.syncAll();

      expect(store.getBudget(id).data.cliente.nombre).toBe("Nube");
      expect(store.getBudget(id).sync).toBe("synced");
    });

    it("si al subir resulta que la nube ya tenía algo más reciente, no se pisa y se descarga", async () => {
      cloud.rows.set("remoto", cloudRow());
      await store.syncAll();
      // Otro dispositivo guarda una versión más nueva sin que este se entere.
      cloud.rows.set(
        "remoto",
        cloudRow({
          data: sampleData("Del otro dispositivo"),
          updated_at: new Date(Date.now() + 60000).toISOString(),
        }),
      );

      store.saveDraft(sampleData("Editado aquí con datos viejos"), "remoto");

      await vi.waitFor(() =>
        expect(store.getBudget("remoto").data.cliente.nombre).toBe("Del otro dispositivo"),
      );
      expect(cloud.rows.get("remoto").data.cliente.nombre).toBe("Del otro dispositivo");
      expect(store.getBudget("remoto").sync).toBe("synced");
    });

    it("si lo local es más reciente, se sube y la nube no lo pisa", async () => {
      cloud.rows.set(
        "remoto",
        cloudRow({ updated_at: "2020-01-01T00:00:00+00:00", created_at: "2020-01-01T00:00:00+00:00" }),
      );
      await store.syncAll();
      store.saveDraft(sampleData("Editado aquí"), "remoto");

      await vi.waitFor(() => expect(store.getBudget("remoto").sync).toBe("synced"));
      expect(cloud.rows.get("remoto").data.cliente.nombre).toBe("Editado aquí");
    });
  });

  it("sube lo que estaba guardado antes de existir la nube", async () => {
    store.stopSync();
    localStorage.setItem(
      BUDGETS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        items: [
          {
            id: "viejo",
            status: "draft",
            createdAt: "2026-12-01T10:00:00.000Z",
            updatedAt: "2026-12-01T10:00:00.000Z",
            generatedAt: null,
            data: sampleData("Antiguo"),
          },
        ],
      }),
    );
    store = freshStore();

    await store.startSync();

    expect(cloud.rows.get("viejo").data.cliente.nombre).toBe("Antiguo");
    expect(store.getBudget("viejo").sync).toBe("synced");
  });
});
