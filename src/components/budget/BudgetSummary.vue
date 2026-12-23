<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";
import { cloneData } from "@/utils/cloneData";
import { formatCurrency } from "@/utils/formatCurrency";
import { scrollToField } from "@/utils/scrollToField";
import { useBudgetPdf } from "@/utils/useBudgetPDF";

const budgetStore = useBudgetStore();
const budgetsStore = useBudgetsStore();
const route = useRoute();
const router = useRouter();
const { exportarPDF } = useBudgetPdf(budgetStore);
const isGeneratingPdf = ref(false);

const statusMessage = ref("");
let messageTimer = null;
const showMessage = (message) => {
  statusMessage.value = message;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    statusMessage.value = "";
  }, 5000);
};
onBeforeUnmount(() => clearTimeout(messageTimer));

const isGeneratedBudget = computed(
  () =>
    budgetsStore.getBudget(budgetStore.currentBudgetId)?.status === "generated",
);

// Deja la URL apuntando al registro en el que se acaba de guardar.
const syncRoute = async (id) => {
  if (route.name === "budget" && route.params.id === id) {
    return;
  }
  await router.replace({ name: "budget", params: { id } });
};

async function showMissingFields() {
  statusMessage.value = "";
  budgetStore.submitAttempted = true;
  await nextTick();
  scrollToField("missing-fields-callout", { block: "start" });
}

async function handleSaveDraft() {
  const wasGenerated = isGeneratedBudget.value;
  // Un borrador puede quedar a medias; un generado tiene que seguir completo.
  if (wasGenerated && !budgetStore.canDownload) {
    await showMissingFields();
    return;
  }
  budgetStore.submitAttempted = false;
  const id = budgetsStore.saveDraft(
    cloneData(budgetStore.formBudget),
    budgetStore.currentBudgetId,
  );
  budgetStore.markSaved(id);
  await syncRoute(id);
  showMessage(wasGenerated ? "Cambios guardados." : "Borrador guardado.");
}

async function handleDownloadPdf() {
  if (isGeneratingPdf.value) {
    return;
  }

  if (!budgetStore.canDownload) {
    await showMissingFields();
    return;
  }

  budgetStore.submitAttempted = false;

  isGeneratingPdf.value = true;
  try {
    await exportarPDF(budgetStore.formBudget);
    // Solo si el PDF se generó bien, el registro pasa (o se actualiza) a generado.
    const id = budgetsStore.markGenerated(
      cloneData(budgetStore.formBudget),
      budgetStore.currentBudgetId,
    );
    budgetStore.markSaved(id);
    await syncRoute(id);
    showMessage("PDF generado. Lo encontrarás en Generados.");
  } catch (error) {
    console.error("Error al generar el PDF:", error);
  } finally {
    isGeneratingPdf.value = false;
  }
}

const rows = computed(() => [
  { label: "Dietas", value: budgetStore.dietasTotal },
  { label: "Transporte", value: budgetStore.transporteTotal },
  { label: "Alojamiento", value: budgetStore.alojamientoTotal },
  { label: "Servicios extras", value: budgetStore.serviciosExtrasTotal },
]);

</script>

<template>
  <aside
    class="min-w-0 rounded border border-line bg-panel p-4 sm:p-6 lg:sticky lg:top-6"
  >
    <h2 class="mb-4 text-[1.05rem] font-medium text-dim">Resumen</h2>

    <div
      v-for="(row, index) in rows"
      :key="row.label"
      class="flex justify-between py-2 text-sm tabular-nums"
      :class="{ 'border-b border-line': index < rows.length - 1 }"
    >
      <span>{{ row.label }}</span>
      <span>{{ formatCurrency(row.value) }}</span>
    </div>

    <div
      v-for="(totals, index) in budgetStore.optionTotals"
      :key="budgetStore.formBudget.opciones[index].id"
      class="mt-4 border-t border-line-strong pt-4"
    >
      <div class="text-[.82rem] text-dim">Opción {{ index + 1 }}</div>
      <div v-if="totals.isManual" class="text-[.75rem] text-gold">
        Precio cerrado
      </div>
      <div
        class="mt-0.5 text-[clamp(1.5rem,7vw,2.1rem)] font-medium tabular-nums text-gold"
      >
        {{ formatCurrency(totals.total) }}
      </div>
    </div>

    <div class="mt-2 text-[.82rem] text-dim">
      {{ budgetStore.formBudget.iva }}
    </div>

    <button
      type="button"
      class="mt-5 min-h-11 w-full rounded-[3px] bg-gold px-4 py-2.5 text-sm font-medium text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="isGeneratingPdf"
      @click="handleDownloadPdf"
    >
      {{ isGeneratingPdf ? "Generando PDF..." : "Descargar PDF" }}
    </button>

    <button
      type="button"
      class="mt-3 min-h-11 w-full rounded-[3px] border border-line-strong px-4 py-2.5 text-sm text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="isGeneratingPdf"
      @click="handleSaveDraft"
    >
      {{ isGeneratedBudget ? "Guardar cambios" : "Guardar borrador" }}
    </button>

    <p
      class="mt-3 min-h-[1.25rem] text-[.82rem] text-gold"
      role="status"
      aria-live="polite"
      data-test="save-message"
    >
      {{ statusMessage }}
    </p>
  </aside>
</template>
