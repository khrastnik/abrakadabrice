"use client";

import { useActionState, useState } from "react";
import type { World, Character } from "@/modules/worlds/types";
import { WORLD_LIMITS } from "@/modules/worlds/types";
import { saveWorld, type WorldFormState } from "./actions";

export function WorldForm({ world, coverUrl }: { world: World; coverUrl: string | null }) {
  const [state, action, pending] = useActionState<WorldFormState, FormData>(
    saveWorld.bind(null, world.id),
    {},
  );
  const [chars, setChars] = useState<Character[]>(world.characters);
  const [name, setName] = useState(world.name);
  const [desc, setDesc] = useState(world.description);
  const upd = (i: number, k: keyof Character, v: string) =>
    setChars((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  return (
    <form action={action} className="grid2" style={{ gridTemplateColumns: "1fr 320px" }}>
      <div className="card card-pad">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="field" style={{ flex: 1 }}>
            <label className="lbl" htmlFor="name">
              Ime v WhatsAppu (≤ 24)
            </label>
            <input
              id="name"
              name="name"
              className="in"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="hint">
              {name.length} / {WORLD_LIMITS.name}
            </div>
          </div>
          <div className="field" style={{ width: 180 }}>
            <label className="lbl" htmlFor="status">
              Stanje
            </label>
            <select id="status" name="status" className="sel" defaultValue={world.status}>
              <option value="draft">v pripravi</option>
              <option value="onboarding">v onboardingu</option>
              <option value="archived">arhiviran</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label className="lbl" htmlFor="description">
            Opis v seznamu (≤ 72)
          </label>
          <input
            id="description"
            name="description"
            className="in"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
          <div className="hint">
            {desc.length} / {WORLD_LIMITS.description}
          </div>
        </div>
        <div className="field">
          <label className="lbl" htmlFor="aiRules">
            Pravila sveta za AI
          </label>
          <textarea id="aiRules" name="aiRules" className="ta" defaultValue={world.aiRules} />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="setting">
            Okolje
          </label>
          <textarea id="setting" name="setting" className="ta" defaultValue={world.setting} />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="ritual">
            Ritual na koncu
          </label>
          <textarea id="ritual" name="ritual" className="ta" defaultValue={world.ritual} />
        </div>
        <div className="lbl">Junak</div>
        <div className="row" style={{ marginBottom: 14 }}>
          <input
            aria-label="Ime junaka"
            name="heroName"
            className="in"
            style={{ flex: 1 }}
            defaultValue={world.hero.name}
          />
          <input
            aria-label="Vrsta junaka"
            name="heroKind"
            className="in"
            style={{ flex: 1 }}
            defaultValue={world.hero.kind}
          />
          <input
            aria-label="Lastnost junaka"
            name="heroTrait"
            className="in"
            style={{ flex: 2 }}
            defaultValue={world.hero.trait}
          />
          <input
            aria-label="Slabost, ki jo premaguje"
            name="heroFlaw"
            className="in"
            style={{ flex: 2 }}
            defaultValue={world.hero.flaw ?? ""}
            placeholder="slabost, ki jo premaguje"
          />
        </div>
        <div className="lbl">Liki</div>
        <table className="tbl" style={{ marginBottom: 8 }}>
          <thead>
            <tr>
              <th>Lik</th>
              <th>Vrsta</th>
              <th>Lastnost</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {chars.map((c, i) => (
              <tr key={i}>
                <td>
                  <input
                    aria-label={`Ime lika ${i + 1}`}
                    className="in"
                    value={c.name}
                    onChange={(e) => upd(i, "name", e.target.value)}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Vrsta lika ${i + 1}`}
                    className="in"
                    value={c.kind}
                    onChange={(e) => upd(i, "kind", e.target.value)}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Lastnost lika ${i + 1}`}
                    className="in"
                    value={c.trait}
                    onChange={(e) => upd(i, "trait", e.target.value)}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Odstrani lik ${i + 1}`}
                    onClick={() => setChars((cs) => cs.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          type="button"
          className="btn"
          onClick={() => setChars((cs) => [...cs, { name: "", kind: "", trait: "" }])}
        >
          Dodaj lik
        </button>
        <input type="hidden" name="characters" value={JSON.stringify(chars)} />
        <div className="field" style={{ marginTop: 14 }}>
          <label className="lbl" htmlFor="places">
            Kraji (ločeni z vejico)
          </label>
          <input id="places" name="places" className="in" defaultValue={world.places.join(", ")} />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="forbidden">
            Prepovedani elementi sveta (ločeni z vejico)
          </label>
          <input
            id="forbidden"
            name="forbidden"
            className="in"
            defaultValue={world.forbidden.join(", ")}
          />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="card card-pad">
          <div className="lbl">Naslovnica</div>
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt={`Naslovnica: ${world.name}`}
              style={{ width: "100%", borderRadius: 12, marginBottom: 8 }}
            />
          ) : (
            <p className="hint">Še ni naslovnice.</p>
          )}
          <input
            aria-label="Naloži naslovnico"
            type="file"
            name="cover"
            accept="image/png,image/jpeg,image/webp"
          />
        </div>
        <div className="card card-pad">
          <label className="lbl" htmlFor="narrators">
            Pripovedovalci sveta
          </label>
          <input
            id="narrators"
            name="narrators"
            className="in"
            defaultValue={world.narrators.join(", ")}
          />
          <div className="hint">Ločeni z vejico; prazno = vsi iz Nastavitev.</div>
        </div>
        <div className="card card-pad">
          <div className="lbl">Večerno sporočilo</div>
          <p className="hint" style={{ margin: 0 }}>
            Lahko noč, {"{{1}}"}! 🌙 Nocošnja pravljica se imenuje »{"{{2}}"}«. {"{{3}}"} Udobno se
            namestita in pritisnita spodnji gumb. Ime otroka je samo v sporočilu, nikoli v posnetku.
          </p>
        </div>
        {state.error ? (
          <p className="err" role="alert">
            {state.error}
          </p>
        ) : null}
        {state.ok ? (
          <p className="ok" role="status">
            Shranjeno.
          </p>
        ) : null}
        <button
          className="btnp"
          type="submit"
          disabled={pending}
          style={{ justifyContent: "center" }}
        >
          Shrani
        </button>
      </div>
    </form>
  );
}
