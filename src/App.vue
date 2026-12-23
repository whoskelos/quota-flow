<script setup>
import { nextTick, onBeforeUnmount, onMounted, watch } from "vue";
import { START_LOCATION, useRoute, useRouter } from "vue-router";
import AppTabs from "@/components/layout/AppTabs.vue";
import { DISCARD_CHANGES_MESSAGE } from "@/constants/messages";
import { useAuthStore } from "@/stores/useAuthStore";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

const router = useRouter();
const route = useRoute();
const budgetStore = useBudgetStore();
const auth = useAuthStore();
const budgetsStore = useBudgetsStore();

// La sincronización con la nube solo funciona con la sesión iniciada.
watch(
  () => auth.isSignedIn,
  (signedIn) => (signedIn ? budgetsStore.startSync() : budgetsStore.stopSync()),
  { immediate: true },
);

// Si la nube dice que la sesión ya no vale, se vuelve a pedir el login (lo pendiente sigue en local).
watch(
  () => budgetsStore.authExpired,
  (expired) => expired && auth.signOut(),
);

// Si la sesión termina (caducada o cerrada en otra pestaña), se vuelve al login.
watch(
  () => auth.isSignedIn,
  (signedIn) => {
    if (!signedIn && auth.initialized && route.name !== "login") {
      router.replace({ name: "login", query: { redirect: route.fullPath } });
    }
  },
);

async function handleSignOut() {
  if (budgetStore.isDirty && !window.confirm(DISCARD_CHANGES_MESSAGE)) {
    return;
  }
  // El formulario vive en memoria: no debe quedar a la vista de la siguiente sesión.
  budgetStore.resetBudget();
  await auth.signOut();
}

// Tras navegar, el foco pasa al contenido para lectores de pantalla y teclado.
router.afterEach((_to, from) => {
  if (from === START_LOCATION) {
    return;
  }
  nextTick(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
});

// Recargar o cerrar la pestaña pierde el formulario en curso.
const warnBeforeUnload = (event) => {
  if (budgetStore.isDirty) {
    event.preventDefault();
  }
};
onMounted(() => window.addEventListener("beforeunload", warnBeforeUnload));
onBeforeUnmount(() => window.removeEventListener("beforeunload", warnBeforeUnload));
</script>

<template>
  <div
    class="mx-auto max-w-[1180px] min-w-0 overflow-x-clip px-4 pb-[max(4rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-6"
  >
    <header
      class="relative flex flex-col gap-1.5 pb-6 pt-6 sm:pb-10 sm:pt-10 md:pt-14"
    >
      <svg
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="17"
          cy="17"
          r="15"
          class="stroke-gold"
          stroke-width="1.5"
        />
        <path
          d="M7 21 C 11 11, 23 11, 27 21"
          class="stroke-wine"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
      <div
        v-if="auth.isSignedIn"
        class="absolute right-0 top-2 flex max-w-[60%] items-center gap-3 text-[.8rem] text-dim sm:top-4"
      >
        <span class="hidden truncate sm:inline" data-test="user-email">{{ auth.email }}</span>
        <button
          type="button"
          class="min-h-11 rounded-[3px] border border-line-strong px-3 py-2 text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-gold sm:min-h-0 sm:py-1.5"
          @click="handleSignOut"
        >
          Cerrar sesión
        </button>
      </div>
      <h1
        class="mt-2.5 text-[clamp(2rem,5vw,3.1rem)] font-semibold tracking-tight"
      >
        Aeria&nbsp;Trois
      </h1>
      <p class="max-w-[46ch] text-base text-dim">
        Generador de presupuestos para actuaciones aéreas. Rellena cada apartado
        y el total se calcula solo.
      </p>
      <svg
        class="pointer-events-none absolute right-0 top-6 hidden h-[100px] w-[150px] opacity-40 md:top-8 md:block md:h-[120px] md:w-[180px] md:opacity-50"
        viewBox="0 0 180 120"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2 4 H178"
          class="stroke-chalk"
          stroke-width="1"
          stroke-opacity="0.5"
        />
        <path d="M60 4 V96" class="stroke-gold" stroke-width="1" />
        <path d="M120 4 V70" class="stroke-gold" stroke-width="1" />
        <path
          d="M60 96 Q 90 118, 120 70"
          class="stroke-wine"
          stroke-width="1.5"
        />
        <circle cx="60" cy="96" r="2.5" class="fill-gold" />
        <circle cx="120" cy="70" r="2.5" class="fill-gold" />
      </svg>
    </header>

    <AppTabs v-if="auth.isSignedIn" />

    <main id="main-content" tabindex="-1" class="outline-none">
      <RouterView />
    </main>
  </div>
</template>
