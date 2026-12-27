import { encode } from "uqr";

/** Polja QR kode brez belega roba. */
export const qrModules = (value: string): boolean[][] =>
  encode(value, { ecc: "M", border: 0 }).data;
