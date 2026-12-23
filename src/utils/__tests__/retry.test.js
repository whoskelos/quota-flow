import { describe, expect, it } from "vitest";
import { backoffDelay, classifyError } from "@/utils/retry";

describe("backoffDelay", () => {
  it("crece con cada intento y nunca pasa de un minuto", () => {
    const max = (attempt) => backoffDelay(attempt, () => 1);

    expect(max(1)).toBeLessThan(max(2));
    expect(max(2)).toBeLessThan(max(3));
    expect(max(20)).toBe(60000);
  });
});

// De esta clasificación depende si se insiste o se avisa de un error permanente.
describe("classifyError", () => {
  it.each([
    [0, "network"],
    [429, "network"],
    [503, "network"],
    [401, "auth"],
    [403, "permanent"],
  ])("estado %s se trata como %s", (status, expected) => {
    expect(classifyError({ message: "x" }, status)).toBe(expected);
  });

  it("un JWT caducado es de sesión aunque el estado no lo diga", () => {
    expect(classifyError({ message: "JWT expired", code: "PGRST301" }, 400)).toBe("auth");
  });
});
