<script setup>
import { computed } from "vue";
import { useRouter } from "vue-router";
import BudgetForm from "@/components/budget/BudgetForm.vue";
import { DISCARD_CHANGES_MESSAGE } from "@/constants/messages";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { useBudgetsStore } from "@/stores/useBudgetsStore";

const router = useRouter();
const budgetStore = useBudgetStore();
const budgetsStore = useBudgetsStore();

const statusLabel = computed(() => {
  const budget = budgetsStore.getBudget(budgetStore.currentBudgetId);
  if (!budget) {
    return "Presupuesto nuevo";
  }
  return budget.status === "generated" ? "Presupuesto generado" : "Borrador";
});

const handleNewBudget = () => {
  if (budgetStore.isDirty && !window.confirm(DISCARD_CHANGES_MESSAGE)) {
    return;
  }
  budgetStore.resetBudget();
  router.push({ name: "budget-new" });
};
</script>

<template>
  <div class="mt-6 flex flex-wrap items-center justify-between gap-3 sm:mt-8">
    <p class="text-[.88rem] text-dim" data-test="budget-status">
      {{ statusLabel }}
    </p>
    <button
      type="button"
      class="min-h-11 rounded-[3px] border border-line-strong px-4 py-2 text-sm text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      @click="handleNewBudget"
    >
      Nuevo presupuesto
    </button>
  </div>

  <BudgetForm />
</template>
