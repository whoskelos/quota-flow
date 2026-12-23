<script setup>
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/useAuthStore";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const email = ref("");
const password = ref("");
const error = ref("");
const isSubmitting = ref(false);

// Solo se vuelve a rutas internas de la app: nunca a una dirección externa.
const redirectTarget = () => {
  const target = route.query.redirect;
  if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//")) {
    return { name: "budget-new" };
  }
  const resolved = router.resolve(target);
  return resolved.name && resolved.name !== "login" ? target : { name: "budget-new" };
};

async function handleSubmit() {
  if (isSubmitting.value) {
    return;
  }
  error.value = "";
  isSubmitting.value = true;
  try {
    error.value = (await auth.signIn(email.value, password.value)) ?? "";
    if (!error.value) {
      await router.replace(redirectTarget());
    }
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <section class="mx-auto mt-6 max-w-sm sm:mt-12" aria-labelledby="login-title">
    <h2 id="login-title" class="card-h2">
      <span class="card-dot"></span>Iniciar sesión
    </h2>
    <p class="hint">Accede con tu cuenta para crear y consultar presupuestos.</p>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="handleSubmit">
      <div>
        <label class="lbl" for="login-email">Email</label>
        <input
          id="login-email"
          v-model="email"
          type="email"
          class="inp"
          autocomplete="username"
          required
        />
      </div>
      <div>
        <label class="lbl" for="login-password">Contraseña</label>
        <input
          id="login-password"
          v-model="password"
          type="password"
          class="inp"
          autocomplete="current-password"
          required
        />
      </div>

      <p
        v-if="error"
        class="text-[.85rem] text-gold"
        role="alert"
        data-test="login-error"
      >
        {{ error }}
      </p>

      <button
        type="submit"
        class="min-h-11 w-full rounded-[3px] bg-gold px-4 py-2.5 text-sm font-medium text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="isSubmitting || !email || !password"
      >
        {{ isSubmitting ? "Entrando..." : "Entrar" }}
      </button>
    </form>
  </section>
</template>
