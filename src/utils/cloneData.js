// Copia profunda de datos serializables. Funciona también con proxies reactivos
// (structuredClone lanzaría DataCloneError con ellos).
export const cloneData = (value) => JSON.parse(JSON.stringify(value));
