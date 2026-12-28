import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { parseEnv } from "@/config/env";
import { norm } from "@/modules/families/engine";
import { SEED_WORLDS } from "@/modules/worlds/seed-data";
import { GREETING, startText, whatsappLink } from "@/modules/whatsapp/link";
import { qrModules } from "@/ui/qr-modules";

/** Prebere kodo kot kamera telefona: 6 px na modul, 4 moduli belega roba. */
function scan(value: string) {
  const modules = qrModules(value);
  const px = 6;
  const size = (modules.length + 8) * px;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < px; dy++)
        for (let dx = 0; dx < px; dx++) {
          const i = (((y + 4) * px + dy) * size + (x + 4) * px + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }),
  );
  return jsQR(data, size, size)?.data;
}

describe("povezava do WhatsAppa", () => {
  it("pozdrav in svet sta pripravljena v besedilu", () => {
    const url = new URL(whatsappLink("38640123456"));
    expect(url.origin + url.pathname).toBe("https://wa.me/38640123456");
    expect(url.searchParams.get("text")).toBe(GREETING);
    expect(norm(GREETING)).toBe("ZIVJO ABRAKADABRICA");
    expect(new URL(whatsappLink("38640123456", "Šepetajoči gozd")).searchParams.get("text")).toBe(
      "Začni: Šepetajoči gozd",
    );
    expect(startText(null)).toBe(GREETING);
  });

  it("QR koda vsebuje natanko isto povezavo", () => {
    for (const world of [null, ...SEED_WORLDS.map((w) => w.name)]) {
      const link = whatsappLink("38640123456", world);
      expect(scan(link)).toBe(link);
    }
  });

  it("številka je na enem mestu in sprejme običajen zapis", () => {
    expect(parseEnv({ WHATSAPP_PUBLIC_NUMBER: "040 123 456" }).whatsappNumber).toBe("38640123456");
    expect(parseEnv({ WHATSAPP_PUBLIC_NUMBER: "+386 40 123 456" }).whatsappNumber).toBe(
      "38640123456",
    );
    // Spletna stran vodi v WhatsApp šele z veljavno javno številko.
    expect(parseEnv({ WHATSAPP_PUBLIC_NUMBER: "040 123 456" }).whatsappOpen).toBe(true);
    expect(parseEnv({}).whatsappOpen).toBe(false);
    expect(parseEnv({ WHATSAPP_PUBLIC_NUMBER: "abc" }).whatsappOpen).toBe(false);
    // Brez nastavitve ali z napačnim vnosom velja Metina testna številka.
    expect(parseEnv({}).whatsappNumber).toBe("15556760316");
    expect(parseEnv({ WHATSAPP_PUBLIC_NUMBER: "abc" }).whatsappNumber).toBe("15556760316");
  });
});
