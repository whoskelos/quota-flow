<script setup>
defineProps({
  title: { type: String, required: true },
  description: { type: String, required: true },
});
</script>

<template>
  <div
    class="mt-8 flex flex-col items-center gap-3 rounded border border-dashed border-line-strong px-6 py-12 text-center"
    data-test="empty-state"
  >
    <svg width="44" height="44" viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <circle cx="17" cy="17" r="15" class="stroke-gold" stroke-width="1.5" />
      <path
        d="M7 21 C 11 11, 23 11, 27 21"
        class="stroke-wine"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
    <h3 class="text-[1.1rem] font-medium">{{ title }}</h3>
    <p class="max-w-[40ch] text-[.9rem] text-dim">{{ description }}</p>
    <RouterLink
      :to="{ name: 'budget-new' }"
      class="mt-2 inline-flex min-h-11 items-center rounded-[3px] bg-gold px-4 py-2.5 text-sm font-medium text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      Ir al presupuesto
    </RouterLink>
  </div>
</template>
