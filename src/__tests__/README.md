# Tests

Cada test vive en una carpeta `__tests__` junto al código que prueba y se llama `*.test.js`.

- `src/<carpeta>/__tests__/`: tests de los archivos de esa carpeta.
- `src/__tests__/` (aquí): flujos de la app completa, un archivo por funcionalidad.
- `src/__tests__/helpers/`: código compartido entre tests (no contiene tests).

`pnpm test` los ejecuta todos y `pnpm test:watch` queda observando.

- Cada test debe responder: si lo borro, ¿qué fallo podría llegar al usuario? Si ninguno, o ya lo detecta otro, sobra.
- Una regla de cálculo o validación se prueba junto a su función o store; en los flujos solo se comprueba que la pantalla la usa.
- No se prueban estilos ni el comportamiento propio de Vue, Pinia o el router.
