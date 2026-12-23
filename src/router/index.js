import { createRouter, createWebHistory } from "vue-router";
import { DISCARD_CHANGES_MESSAGE } from "@/constants/messages";
import { useAuthStore } from "@/stores/useAuthStore";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

export const routes = [
  { path: "/", redirect: { name: "budget-new" } },
  {
    path: "/entrar",
    name: "login",
    component: () => import("@/views/LoginView.vue"),
    meta: { public: true },
  },
  {
    path: "/presupuesto/nuevo",
    name: "budget-new",
    component: () => import("@/views/FormBudgetView.vue"),
  },
  {
    path: "/presupuesto/:id",
    name: "budget",
    component: () => import("@/views/FormBudgetView.vue"),
  },
  {
    path: "/borradores",
    name: "drafts",
    component: () => import("@/views/BudgetListView.vue"),
    props: { status: "draft" },
  },
  {
    path: "/generados",
    name: "generated",
    component: () => import("@/views/BudgetListView.vue"),
    props: { status: "generated" },
  },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

// El formulario es único (vive en el store): esta guarda decide qué registro
// está cargado en él al entrar en una ruta de presupuesto.
export function installGuards(router) {
  // Sin sesión de una cuenta autorizada solo se puede ver la pantalla de login.
  router.beforeEach(async (to) => {
    const auth = useAuthStore();
    await auth.init();
    if (to.meta.public) {
      return auth.isSignedIn ? { name: "budget-new" } : true;
    }
    if (!auth.isSignedIn) {
      return { name: "login", query: { redirect: to.fullPath } };
    }
    return true;
  });

  router.beforeEach((to) => {
    if (to.name === "budget-new") {
      const { currentBudgetId } = useBudgetStore();
      // Con un registro abierto, "nuevo" sería una URL que no describe lo que se ve.
      return currentBudgetId
        ? { name: "budget", params: { id: currentBudgetId } }
        : true;
    }

    if (to.name === "budget") {
      const budgetStore = useBudgetStore();
      const budgetsStore = useBudgetsStore();
      const id = to.params.id;

      if (id === budgetStore.currentBudgetId) {
        return true;
      }

      const budget = budgetsStore.getBudget(id);
      if (!budget) {
        budgetsStore.setNotice("Ese presupuesto ya no existe.");
        return { name: "drafts" };
      }

      // Cargar otro registro sobrescribe el formulario actual.
      if (budgetStore.isDirty && !window.confirm(DISCARD_CHANGES_MESSAGE)) {
        return false;
      }
      budgetStore.loadBudget(budget.data, id);
    }

    return true;
  });
  return router;
}

export function createAppRouter(history = createWebHistory()) {
  return installGuards(createRouter({ history, routes }));
}

export default createAppRouter();
