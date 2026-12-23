import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountApp } from "./helpers/mountApp";
import { cloud, cloudFails, networkDown } from "./helpers/fakeSupabase";

// Un presupuesto completo, como lo guarda la propia app.
const cloudDraft = (overrides = {}) => ({
  id: "de-la-nube",
  status: "draft",
  data: {
    cliente: {
      titulo: "Gala de otro dispositivo",
      nombre: "Cliente remoto",
      evento: "",
      fechaEmision: "2026-12-01",
      fechasEvento: "",
    },
    opciones: [{ id: "o1", lineas: [], descuentoPct: 0, totalManual: null }],
    dietas: { activo: false, personas: 0, precio: 0, dias: 1 },
    transporte: { activo: false, km: 0, precio: 0, idaVuelta: false },
    alojamiento: { activo: false, unidades: 0, precio: 0 },
    serviciosExtras: [],
    iva: "+ IVA",
  },
  generated_at: null,
  created_at: "2026-12-10T10:00:00+00:00",
  updated_at: "2026-12-10T10:00:00+00:00",
  deleted_at: null,
  ...overrides,
});

describe("presupuestos en la nube", () => {
  let app;

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    app.wrapper.unmount();
    vi.restoreAllMocks();
  });

  const saveDraft = async () => {
    await app.button("Guardar borrador").trigger("click");
    await flushPromises();
  };

  it("al entrar aparecen en Borradores los guardados desde otro dispositivo", async () => {
    cloud.rows.set("de-la-nube", cloudDraft());

    app = await mountApp("/borradores");
    await vi.waitFor(() =>
      expect(app.wrapper.text()).toContain("Gala de otro dispositivo"),
    );
    expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe("En la nube");
    // Lo que ya está en la nube no necesita explicación ni aviso.
    expect(app.wrapper.find("[data-test=sync-hint]").exists()).toBe(false);
    expect(app.wrapper.find("[data-test=not-in-cloud]").exists()).toBe(false);
  });

  it("con conexión el borrador acaba en la nube y se indica", async () => {
    app = await mountApp();

    await saveDraft();

    await vi.waitFor(() =>
      expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe("En la nube"),
    );
    expect(cloud.rows.size).toBe(1);
  });

  it("sin conexión, el borrador se guarda y se avisa de que no está en la nube", async () => {
    networkDown();
    app = await mountApp();

    await saveDraft();

    await vi.waitFor(() =>
      expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe("No está en la nube"),
    );
    expect(app.wrapper.find("[data-test=save-message]").text()).toBe("Borrador guardado.");

    await app.go("/borradores");
    expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe("No está en la nube");
    expect(app.wrapper.find("[data-test=sync-hint]").text()).toMatch(/solo en este dispositivo/);
    expect(app.wrapper.find("[data-test=not-in-cloud]").text()).toMatch(/1 presupuesto/);
  });

  it("al pulsar Reintentar con la conexión recuperada se sube y pasa a En la nube", async () => {
    networkDown();
    app = await mountApp("/presupuesto/nuevo");
    await saveDraft();
    await app.go("/borradores");

    cloud.fail = null;
    await app.click("Reintentar");

    await vi.waitFor(() =>
      expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe("En la nube"),
    );
    expect(cloud.rows.size).toBe(1);
    expect(app.wrapper.find("[data-test=not-in-cloud]").exists()).toBe(false);
  });

  it("si la nube lo rechaza, el aviso es distinto y el borrador sigue en el dispositivo", async () => {
    cloudFails(403, "42501");
    app = await mountApp();

    await saveDraft();

    await vi.waitFor(() =>
      expect(app.wrapper.find("[data-test=sync-badge]").text()).toBe(
        "No se pudo guardar en la nube",
      ),
    );
    expect(app.budgetsStore.drafts).toHaveLength(1);
  });

  it("si la sesión deja de valer mientras se sincroniza, se pide entrar de nuevo", async () => {
    app = await mountApp();
    // La sesión caduca después de entrar, justo al guardar.
    cloudFails(401);

    await saveDraft();

    await vi.waitFor(() => expect(app.router.currentRoute.value.name).toBe("login"));
    expect(app.budgetsStore.items).toHaveLength(1);
  });
});
