import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";
import { calculateBudgetTotals } from "@/utils/budgetTotals";
import { cloneData } from "@/utils/cloneData";
import { getMissingFields } from "@/utils/missingFields";

export const useBudgetStore = defineStore("budget", () => {
  const createOption = () => ({
    id: crypto.randomUUID(),
    lineas: [],
    descuentoPct: 0,
    totalManual: null,
  });

  const initialState = () => ({
    cliente: {
      nombre: "",
      evento: "",
      fechaEmision: new Date().toISOString().slice(0, 10),
      fechasEvento: "",
      titulo: "",
    },
    opciones: [createOption()],
    dietas: { activo: false, personas: 0, precio: 0, dias: 1 },
    transporte: { activo: false, km: 0, precio: 0, idaVuelta: false },
    alojamiento: { activo: false, unidades: 0, precio: 0 },
    serviciosExtras: [],
    iva: "+ IVA",
  });

  const formBudget = reactive(initialState());

  // Registro (borrador o generado) del que viene el formulario; null si es nuevo.
  const currentBudgetId = ref(null);
  // Estado del formulario en el último guardado; sirve para saber si hay cambios.
  const savedSnapshot = ref(JSON.stringify(formBudget));
  const isDirty = computed(() => JSON.stringify(formBudget) !== savedSnapshot.value);

  const loadBudget = (data, id) => {
    Object.assign(formBudget, { ...initialState(), ...cloneData(data) });
    currentBudgetId.value = id;
    savedSnapshot.value = JSON.stringify(formBudget);
    submitAttempted.value = false;
  };

  const resetBudget = () => {
    Object.assign(formBudget, initialState());
    currentBudgetId.value = null;
    savedSnapshot.value = JSON.stringify(formBudget);
    submitAttempted.value = false;
  };

  // El formulario queda guardado en el registro `id`.
  const markSaved = (id) => {
    currentBudgetId.value = id;
    savedSnapshot.value = JSON.stringify(formBudget);
  };

  // El registro abierto se ha borrado: el contenido pasa a ser un presupuesto sin guardar.
  const detachBudget = () => {
    currentBudgetId.value = null;
    savedSnapshot.value = "";
  };

  const addOption = () => {
    formBudget.opciones.push(createOption());
  };

  const removeOption = (optionIndex) => {
    if (formBudget.opciones.length <= 1) {
      return;
    }
    formBudget.opciones.splice(optionIndex, 1);
  };

  const addOffer = (optionIndex, offer) => {
    formBudget.opciones[optionIndex].lineas.push(offer);
  };

  const removeOfferAt = (optionIndex, lineIndex) => {
    formBudget.opciones[optionIndex].lineas.splice(lineIndex, 1);
  };

  const addServicioExtra = () => {
    formBudget.serviciosExtras.push({
      id: crypto.randomUUID(),
      descripcion: "",
      horas: 0,
      precioHora: 0,
    });
  };

  const removeServicioExtra = (servicioId) => {
    const index = formBudget.serviciosExtras.findIndex(
      (servicio) => servicio.id === servicioId,
    );
    if (index === -1) {
      return;
    }
    formBudget.serviciosExtras.splice(index, 1);
  };

  const totals = computed(() => calculateBudgetTotals(formBudget));
  const dietasTotal = computed(() => totals.value.dietasTotal);
  const transporteTotal = computed(() => totals.value.transporteTotal);
  const alojamientoTotal = computed(() => totals.value.alojamientoTotal);
  const serviciosExtrasTotal = computed(() => totals.value.serviciosExtrasTotal);
  const extrasTotal = computed(() => totals.value.extrasTotal);
  const optionTotals = computed(() => totals.value.options);

  const missingFields = computed(() => getMissingFields(formBudget));

  const canDownload = computed(() => missingFields.value.length === 0);

  // Se activa al intentar guardar; mientras es true se muestra el aviso con
  // los campos pendientes (que se va vaciando a medida que se rellenan).
  const submitAttempted = ref(false);

  return {
    formBudget,
    addOption,
    removeOption,
    addOffer,
    removeOfferAt,
    addServicioExtra,
    removeServicioExtra,
    dietasTotal,
    transporteTotal,
    alojamientoTotal,
    serviciosExtrasTotal,
    extrasTotal,
    optionTotals,
    missingFields,
    canDownload,
    submitAttempted,
    currentBudgetId,
    isDirty,
    loadBudget,
    resetBudget,
    markSaved,
    detachBudget,
  };
});
