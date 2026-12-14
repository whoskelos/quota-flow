// Desplaza la página hasta el elemento con ese id y le da el foco.
export function scrollToField(id, { block = "center" } = {}) {
  const element = document.getElementById(id);
  if (!element) {
    return false;
  }

  element.scrollIntoView({ behavior: "smooth", block });
  element.focus({ preventScroll: true });
  return true;
}
