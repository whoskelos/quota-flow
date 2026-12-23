<script setup>
import { computed, onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import BudgetCard from "@/components/budgets/BudgetCard.vue";
import BudgetsEmptyState from "@/components/budgets/BudgetsEmptyState.vue";
import { DISCARD_CHANGES_MESSAGE } from "@/constants/messages";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

const props = defineProps({
  status: {
    type: String,
    required: true,
    validator: (value) => ["draft", "generated"].includes(value),
  },
});

const router = useRouter();
const budgetStore = useBudgetStore();
const budgetsStore = useBudgetsStore();

const COPY = {
  draft: {
    title: "Borradores",
    hint: "Presupuestos guardados sin generar el PDF. Puedes retomarlos cuando quieras.",
    emptyTitle: "Aún no tienes borradores",
    emptyDescription:
      "Guarda un presupuesto sin terminar y aparecerá aquí.",
  },
  generated: {
    title: "Generados",
    hint: "Presupuestos cuyo PDF ya has descargado. Puedes reabrirlos, editarlos y volver a descargarlos.",
    emptyTitle: "Aún no has generado ningún presupuesto",
    emptyDescription: "Los PDF que descargues aparecerán aquí.",
  },
};

onBeforeUnmount(budgetsStore.clearNotice);

const isRetrying = ref(false);
async function handleRetrySync() {
  isRetrying.value = true;
  try {
    await budgetsStore.retrySync();
  } finally {
    isRetrying.value = false;
  }
}

const copy = computed(() => COPY[props.status]);
const budgets = computed(() =>
  props.status === "draft" ? budgetsStore.drafts : budgetsStore.generated,
);

const handleDuplicate = (id) => {
  // Se pregunta antes de duplicar: si se cancela no debe quedar la copia.
  if (budgetStore.isDirty && !window.confirm(DISCARD_CHANGES_MESSAGE)) {
    return;
  }
  const newId = budgetsStore.duplicateBudget(id);
  if (newId) {
    // Cambios ya descartados: así la guarda del router no vuelve a preguntar.
    budgetStore.resetBudget();
    router.push({ name: "budget", params: { id: newId } });
  }
};

const handleDelete = (id) => {
  if (!window.confirm("¿Eliminar este presupuesto? No se puede deshacer.")) {
    return;
  }
  budgetsStore.deleteBudget(id);
  if (budgetStore.currentBudgetId === id) {
    budgetStore.detachBudget();
  }
};
</script>

<template>
  <section class="mt-6 sm:mt-8">
    <h2 class="card-h2"><span class="card-dot"></span>{{ copy.title }}</h2>
    <p class="hint">{{ copy.hint }}</p>

    <p
      v-if="budgetsStore.notice"
      role="status"
      class="mb-4 flex items-center justify-between gap-3 rounded border border-gold/60 bg-panel px-4 py-3 text-[.88rem]"
      data-test="notice"
    >
      {{ budgetsStore.notice }}
      <button
        type="button"
        class="text-dim underline underline-offset-4 hover:text-chalk"
        @click="budgetsStore.clearNotice"
      >
        Cerrar
      </button>
    </p>

    <p
      v-if="budgetsStore.storageError"
      role="alert"
      class="mb-4 rounded border border-wine bg-panel px-4 py-3 text-[.88rem]"
      data-test="storage-error"
    >
      {{ budgetsStore.storageError }}
    </p>

    <p
      v-if="budgetsStore.notInCloudCount > 0"
      role="status"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-line-strong bg-panel px-4 py-3 text-[.88rem]"
      data-test="not-in-cloud"
    >
      <span>
        {{
          budgetsStore.notInCloudCount === 1
            ? "1 presupuesto está solo en este dispositivo."
            : `${budgetsStore.notInCloudCount} presupuestos están solo en este dispositivo.`
        }}
      </span>
      <button
        type="button"
        class="min-h-11 rounded-[3px] border border-line-strong px-3 py-2 text-[.82rem] text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50 sm:min-h-0 sm:py-1.5"
        :disabled="isRetrying"
        @click="handleRetrySync"
      >
        {{ isRetrying ? "Reintentando..." : "Reintentar" }}
      </button>
    </p>

    <BudgetsEmptyState
      v-if="budgets.length === 0"
      :title="copy.emptyTitle"
      :description="copy.emptyDescription"
    />

    <ul v-else class="grid gap-3">
      <BudgetCard
        v-for="budget in budgets"
        :key="budget.id"
        :budget="budget"
        @duplicate="handleDuplicate"
        @delete="handleDelete"
      />
    </ul>
  </section>
</template>
