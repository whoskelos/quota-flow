import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory } from "vue-router";
import App from "@/App.vue";
import { createAppRouter } from "@/router";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

// Monta la app completa (router, stores y vistas) en la ruta indicada y
// devuelve las utilidades para manejarla como lo haría una persona.
export async function mountApp(path = "/") {
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createAppRouter(createMemoryHistory());
  router.push(path);
  await router.isReady();
  const wrapper = mount(App, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  });
  await flushPromises();
  const budgetStore = useBudgetStore();
  const budgetsStore = useBudgetsStore();

  const go = async (to) => {
    await router.push(to);
    await flushPromises();
  };
  const button = (text) =>
    wrapper.findAll("button").find((b) => b.text() === text);
  const click = async (text) => {
    await button(text).trigger("click");
    await flushPromises();
  };
  const tab = (name) =>
    wrapper.findAll("nav a").find((a) => a.text().startsWith(name));
  // Rellena lo mínimo para que se pueda generar el PDF.
  const fillValid = () => {
    Object.assign(budgetStore.formBudget.cliente, {
      titulo: "Gala",
      nombre: "Ayuntamiento",
      evento: "Navidad",
    });
    budgetStore.addOffer(0, { id: 1, name: "Pase", units: 1, unitPrice: 100 });
  };

  return {
    wrapper,
    router,
    budgetStore,
    budgetsStore,
    go,
    button,
    click,
    tab,
    fillValid,
  };
}
