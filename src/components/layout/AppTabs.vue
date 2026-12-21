<script setup>
import { computed } from "vue";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

const budgetStore = useBudgetStore();
const budgetsStore = useBudgetsStore();

// Volver a "Presupuesto" lleva al registro que se está editando, si lo hay.
const formLocation = computed(() =>
  budgetStore.currentBudgetId
    ? { name: "budget", params: { id: budgetStore.currentBudgetId } }
    : { name: "budget-new" },
);

const tabs = computed(() => [
  { label: "Presupuesto", to: formLocation.value },
  {
    label: "Borradores",
    to: { name: "drafts" },
    count: budgetsStore.drafts.length,
  },
  {
    label: "Generados",
    to: { name: "generated" },
    count: budgetsStore.generated.length,
  },
]);
</script>

<template>
  <nav aria-label="Secciones" class="flex gap-0 border-b border-line min-[360px]:gap-1">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.label"
      :to="tab.to"
      class="tab -mb-px min-h-11 whitespace-nowrap border-b-2 border-transparent px-1 py-2.5 text-[.8rem] min-[360px]:px-2 min-[360px]:text-sm text-dim hover:text-chalk focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gold sm:px-4"
      active-class="!border-gold !text-chalk"
    >
      {{ tab.label }}
      <span v-if="tab.count" class="ml-1 text-gold">({{ tab.count }})</span>
    </RouterLink>
  </nav>
</template>
