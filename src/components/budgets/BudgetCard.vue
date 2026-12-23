<script setup>
import { computed } from "vue";
import { calculateBudgetTotals } from "@/utils/budgetTotals";
import { formatCurrency } from "@/utils/formatCurrency";
import { getMissingFields } from "@/utils/missingFields";
import { SYNC_COPY, needsAttention, syncStatusOf } from "@/utils/syncStatus";

const props = defineProps({
  budget: { type: Object, required: true },
});
const emit = defineEmits(["duplicate", "delete"]);

const dateFormat = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "medium",
  timeStyle: "short",
});

const cliente = computed(() => props.budget.data.cliente ?? {});
const title = computed(() => cliente.value.titulo?.trim() || "Sin título");
const clientName = computed(() => cliente.value.nombre?.trim() || "Sin cliente");
const eventName = computed(() => cliente.value.evento?.trim());
const isGenerated = computed(() => props.budget.status === "generated");
const isIncomplete = computed(
  () => !isGenerated.value && getMissingFields(props.budget.data).length > 0,
);
const syncStatus = computed(() => syncStatusOf(props.budget));
const syncCopy = computed(() => SYNC_COPY[syncStatus.value]);
const syncNeedsAttention = computed(() => needsAttention(props.budget));
const dateLabel = computed(() =>
  isGenerated.value
    ? `Generado el ${dateFormat.format(new Date(props.budget.generatedAt))}`
    : `Modificado el ${dateFormat.format(new Date(props.budget.updatedAt))}`,
);
const optionTotals = computed(
  () => calculateBudgetTotals(props.budget.data).options,
);
</script>

<template>
  <li
    class="grid gap-3 rounded border border-line bg-panel p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:p-5"
    data-test="budget-card"
  >
    <div class="min-w-0">
      <div class="flex items-start gap-2">
        <h3 class="line-clamp-2 min-w-0 break-words text-[1.05rem] font-medium">{{ title }}</h3>
        <span
          v-if="isIncomplete"
          class="shrink-0 rounded-[3px] border border-gold px-1.5 py-0.5 text-[.72rem] text-gold"
          data-test="incomplete-badge"
        >
          Incompleto
        </span>
        <span
          v-if="syncCopy"
          class="shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[.72rem]"
          :class="{
            'border-success/60 text-success': syncStatus === 'cloud',
            'border-line-strong text-dim': syncStatus === 'local',
            'border-wine text-chalk': syncStatus === 'error',
          }"
          :data-sync="syncStatus"
          data-test="sync-badge"
        >
          {{ syncCopy.badge }}
        </span>
      </div>
      <p class="mt-0.5 text-[.88rem] text-dim">
        {{ clientName }}<template v-if="eventName"> · {{ eventName }}</template>
      </p>
      <p class="mt-1 text-[.8rem] text-faint">{{ dateLabel }}</p>
      <p v-if="syncNeedsAttention" class="mt-1 text-[.8rem] text-dim" data-test="sync-hint">
        {{ syncCopy.hint }}
      </p>

      <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[.85rem] tabular-nums">
        <li v-for="(totals, index) in optionTotals" :key="index">
          <span class="text-dim">Opción {{ index + 1 }}:</span>
          <b class="ml-1 font-semibold text-gold">{{ formatCurrency(totals.total) }}</b>
        </li>
      </ul>
    </div>

    <div class="flex flex-wrap gap-2">
      <RouterLink
        :to="{ name: 'budget', params: { id: budget.id } }"
        class="inline-flex min-h-11 items-center rounded-[3px] border border-line-strong px-3 py-2 text-[.82rem] text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-gold sm:min-h-0 sm:py-1.5"
      >
        Abrir
      </RouterLink>
      <button
        type="button"
        class="min-h-11 rounded-[3px] border border-line-strong px-3 py-2 text-[.82rem] text-chalk hover:border-gold focus-visible:outline-2 focus-visible:outline-gold sm:min-h-0 sm:py-1.5"
        @click="emit('duplicate', budget.id)"
      >
        Duplicar
      </button>
      <button
        type="button"
        class="min-h-11 rounded-[3px] border border-line-strong px-3 py-2 text-[.82rem] text-dim hover:border-wine hover:text-wine focus-visible:outline-2 focus-visible:outline-gold sm:min-h-0 sm:py-1.5"
        @click="emit('delete', budget.id)"
      >
        Eliminar
      </button>
    </div>
  </li>
</template>
