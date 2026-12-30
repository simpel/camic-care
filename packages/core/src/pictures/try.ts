// Draws things or places with the real AI, to see what comes out before anyone else does. The drawings are only saved as
// files here. The database, when there is one, only counts the calls.
//   OPENAI_API_KEY=... node packages/core/src/pictures/try.ts thing guitar "house keys"
//   OPENAI_API_KEY=... node packages/core/src/pictures/try.ts scene "a bus stop in the rain, a bench and a school bag"
import { writeFile } from "node:fs/promises";
import type { Kind } from "./drawn.ts";
import { canBeDrawn, makeUnchecked } from "./make.ts";

const [kind, ...names] = process.argv.slice(2);
if ((kind !== "thing" && kind !== "scene") || !names.length) throw new Error('Say "thing" or "scene", and then what to draw.');

await Promise.all(
  names.map(async (name) => {
    if (!canBeDrawn(kind satisfies Kind, name)) return console.log(`${name}: we never draw this`);
    const file = `${name.replaceAll(/[ ,]+/g, "-").slice(0, 60)}.webp`;
    await writeFile(file, await makeUnchecked(kind, name));
    console.log(file);
  }),
);
