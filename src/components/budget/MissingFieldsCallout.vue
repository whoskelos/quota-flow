<script setup>
import { computed } from "vue";
import { useBudgetStore } from "@/stores/useBudgetStore";
import { scrollToField } from "@/utils/scrollToField";

const budgetStore = useBudgetStore();

const visible = computed(
  () => budgetStore.submitAttempted && budgetStore.missingFields.length > 0,
);
</script>

<template>
  <div
    v-if="visible"
    id="missing-fields-callout"
    role="alert"
    tabindex="-1"
    class="mb-8 rounded border border-gold/60 bg-panel p-4 sm:p-5"
  >
    <h2 class="text-[1rem] font-medium text-gold">
      {{
        budgetStore.missingFields.length === 1
          ? "Falta 1 campo obligatorio"
          : `Faltan ${budgetStore.missingFields.length} campos obligatorios`
      }}
    </h2>
    <p class="mb-3 mt-1 text-[.85rem] text-dim">
      Pulsa en un campo para ir directamente a él.
    </p>
    <ul class="grid gap-1.5">
      <li v-for="field in budgetStore.missingFields" :key="field.id">
        <a
          :href="`#${field.id}`"
          class="text-[.9rem] text-chalk underline decoration-gold underline-offset-4 hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          @click.prevent="scrollToField(field.id)"
        >
          {{ field.label }}
        </a>
      </li>
    </ul>
  </div>
</template>
