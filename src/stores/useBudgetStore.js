import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";
import { num } from "@/utils/parseNumber";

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

  const dietasTotal = computed(() => {
    const { activo, personas, precio, dias } = formBudget.dietas;
    if (!activo) {
      return 0;
    }
    return num(personas) * num(precio) * num(dias);
  });

  const transporteTotal = computed(() => {
    const { activo, km, precio, idaVuelta } = formBudget.transporte;
    if (!activo) {
      return 0;
    }
    return num(km) * (idaVuelta ? 2 : 1) * num(precio);
  });

  const alojamientoTotal = computed(() => {
    const { activo, unidades, precio } = formBudget.alojamiento;
    if (!activo) {
      return 0;
    }
    return num(unidades) * num(precio);
  });

  const serviciosExtrasTotal = computed(() => {
    return formBudget.serviciosExtras.reduce(
      (acc, servicio) => acc + num(servicio.horas) * num(servicio.precioHora),
      0,
    );
  });

  const extrasTotal = computed(() => {
    return (
      dietasTotal.value +
      transporteTotal.value +
      alojamientoTotal.value +
      serviciosExtrasTotal.value
    );
  });

  const optionTotals = computed(() => {
    return formBudget.opciones.map((opcion) => {
      const subtotal = opcion.lineas.reduce(
        (acc, offer) => acc + num(offer.units) * num(offer.unitPrice),
        0,
      );
      const discount = (subtotal * num(opcion.descuentoPct)) / 100;
      const discounted = subtotal - discount;
      const calculated = discounted + extrasTotal.value;
      const isManual = num(opcion.totalManual) > 0;

      return {
        subtotal,
        discount,
        discounted,
        total: isManual ? num(opcion.totalManual) : calculated,
        isManual,
      };
    });
  });

  // Cada entrada apunta (por `id`) al input del DOM que hay que rellenar.
  const missingFields = computed(() => {
    const { cliente, opciones, serviciosExtras } = formBudget;
    const missing = [];

    [
      ["c-titulo", "Título del presupuesto", cliente.titulo],
      ["c-nombre", "Nombre del cliente", cliente.nombre],
      ["c-evento", "Nombre del evento", cliente.evento],
    ].forEach(([id, label, value]) => {
      if (String(value ?? "").trim() === "") {
        missing.push({ id, label });
      }
    });

    opciones.forEach((opcion, optionIndex) => {
      const optionLabel = `Opción ${optionIndex + 1}`;

      if (opcion.lineas.length === 0) {
        missing.push({
          id: `add-offer-${optionIndex}`,
          label: `${optionLabel}: añade al menos una oferta`,
        });
        return;
      }

      const isManual = optionTotals.value[optionIndex].isManual;

      opcion.lineas.forEach((line, lineIndex) => {
        const lineLabel = `${optionLabel}, ${line.name}`;

        if (num(line.units) <= 0) {
          missing.push({
            id: `o-unidades-${optionIndex}-${lineIndex}`,
            label: `${lineLabel}: unidades`,
          });
        }

        if (!isManual && num(line.unitPrice) <= 0) {
          missing.push({
            id: `o-precio-${optionIndex}-${lineIndex}`,
            label: `${lineLabel}: precio / unidad`,
          });
        }
      });
    });

    serviciosExtras.forEach((servicio, index) => {
      const extraLabel = `Servicio extra ${index + 1}`;

      if (String(servicio.descripcion ?? "").trim() === "") {
        missing.push({
          id: `se-desc-${servicio.id}`,
          label: `${extraLabel}: servicio`,
        });
      }
      if (num(servicio.horas) <= 0) {
        missing.push({
          id: `se-horas-${servicio.id}`,
          label: `${extraLabel}: horas`,
        });
      }
      if (num(servicio.precioHora) <= 0) {
        missing.push({
          id: `se-precio-${servicio.id}`,
          label: `${extraLabel}: € / hora`,
        });
      }
    });

    return missing;
  });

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
  };
});
