import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountApp } from "./helpers/mountApp";
import {
  emitAuthEvent,
  fakeSession,
  fakeSupabase,
  noSession,
} from "./helpers/fakeSupabase";

const invalidCredentials = {
  data: { session: null },
  error: { name: "AuthApiError", status: 400, code: "invalid_credentials" },
};

async function logIn(app, email = "aeria.trois@gmail.com", password = "secreta") {
  await app.wrapper.find("#login-email").setValue(email);
  await app.wrapper.find("#login-password").setValue(password);
  await app.click("Entrar");
}

describe("login", () => {
  beforeEach(() => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  describe("sin sesión", () => {
    beforeEach(noSession);

    it("cualquier ruta lleva al login y no muestra la app", async () => {
      const app = await mountApp("/borradores");

      expect(app.router.currentRoute.value.name).toBe("login");
      expect(app.router.currentRoute.value.query.redirect).toBe("/borradores");
      expect(app.tab("Borradores")).toBeUndefined();
      expect(app.button("Cerrar sesión")).toBeUndefined();
    });

    it("al entrar vuelve a la página que se pidió", async () => {
      fakeSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: fakeSession },
        error: null,
      });
      const app = await mountApp("/borradores");

      await logIn(app);

      // La vista de destino se carga bajo demanda: se espera a que termine la navegación.
      await vi.waitFor(() => expect(app.router.currentRoute.value.name).toBe("drafts"));
      expect(fakeSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: "aeria.trois@gmail.com",
        password: "secreta",
      });
    });

    it("con credenciales incorrectas avisa sin decir qué falla", async () => {
      fakeSupabase.auth.signInWithPassword.mockResolvedValue(invalidCredentials);
      const app = await mountApp("/");

      await logIn(app, "otra@correo.com", "mala");

      expect(app.wrapper.find("[data-test=login-error]").text()).toMatch(
        /email o la contraseña no son correctos/,
      );
      expect(app.router.currentRoute.value.name).toBe("login");
    });

    it("una cuenta que no es miembro no entra y se cierra su sesión", async () => {
      fakeSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: fakeSession },
        error: null,
      });
      fakeSupabase.rpc.mockResolvedValue({ data: false, error: null });
      const app = await mountApp("/");

      await logIn(app);

      expect(app.wrapper.find("[data-test=login-error]").text()).toMatch(/no tiene acceso/);
      expect(fakeSupabase.auth.signOut).toHaveBeenCalled();
      expect(app.router.currentRoute.value.name).toBe("login");
    });

    it("solo vuelve a rutas de la app, nunca a una dirección externa", async () => {
      fakeSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { session: fakeSession },
        error: null,
      });
      const app = await mountApp("/entrar?redirect=//evil.example");

      await logIn(app);

      await vi.waitFor(() => expect(app.router.currentRoute.value.name).toBe("budget-new"));
    });
  });

  describe("con sesión guardada", () => {
    it("entra directamente y /entrar lleva al formulario", async () => {
      const app = await mountApp("/entrar");

      expect(app.router.currentRoute.value.name).toBe("budget-new");
      expect(app.wrapper.find("[data-test=user-email]").text()).toBe(fakeSession.user.email);
    });

    it("sin conexión entra si esa cuenta ya se había comprobado antes", async () => {
      localStorage.setItem(`quota-flow:member:${fakeSession.user.id}`, "1");
      fakeSupabase.rpc.mockResolvedValue({ data: null, error: { message: "network" } });

      const app = await mountApp("/borradores");

      expect(app.router.currentRoute.value.name).toBe("drafts");
    });

    it("sin conexión y sin comprobación previa no entra", async () => {
      fakeSupabase.rpc.mockResolvedValue({ data: null, error: { message: "network" } });

      const app = await mountApp("/borradores");

      expect(app.router.currentRoute.value.name).toBe("login");
    });

    it("cerrar sesión vuelve al login y vacía el formulario", async () => {
      const app = await mountApp("/presupuesto/nuevo");
      app.budgetStore.formBudget.cliente.nombre = "Cliente privado";

      await app.click("Cerrar sesión");

      expect(window.confirm).toHaveBeenCalledOnce();
      expect(fakeSupabase.auth.signOut).toHaveBeenCalled();
      expect(app.router.currentRoute.value.name).toBe("login");
      expect(app.budgetStore.formBudget.cliente.nombre).toBe("");
    });

    it("si la sesión caduca, la app se bloquea y pide entrar de nuevo", async () => {
      const app = await mountApp("/generados");

      emitAuthEvent("SIGNED_OUT");
      await flushPromises();

      expect(app.router.currentRoute.value.name).toBe("login");
      expect(app.router.currentRoute.value.query.redirect).toBe("/generados");
    });
  });
});
