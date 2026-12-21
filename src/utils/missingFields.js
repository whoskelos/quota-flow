import { calculateBudgetTotals } from "./budgetTotals";
import { num } from "./parseNumber";

// Campos obligatorios sin rellenar. Cada entrada apunta (por `id`) al input del
// DOM. Lo usan el store del formulario y las tarjetas de borradores.
export function getMissingFields(data) {
  const { cliente, opciones, serviciosExtras } = data;
  const missing = [];
  const totals = calculateBudgetTotals(data).options;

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

    const isManual = totals[optionIndex].isManual;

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
}
