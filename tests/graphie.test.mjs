// Graphie du nom (O76, ~/supervision/IDENTITE/issra/REFERENCE.md : « Issra », ordre Billal 28/11) :
// aucun « ISSRA » en mot entier dans les textes servis (sources src/ et public/, pages construites echantillon).
// Les identifiants techniques (ISSRA_PALIER, ISSRA_URL, LICENCES-ISSRA.csv) ne sont pas des mots entiers ou ne sont pas servis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const MAJ = /(?<![\w-])ISSRA(?![A-Z0-9_])/;

const fichiers = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? fichiers(p) : [p]; });

test("graphie : motif detecte « ISSRA », ignore Issra et les identifiants", () => {
  for (const s of ["| ISSRA", "تطبيق ISSRA.", "ISSRA est", ">ISSRA<", "\"ISSRA\"", "ISSRA-web", "ISSRAs", "ISSRA."]) assert.ok(MAJ.test(s), s);
  for (const s of ["| Issra", "ISSRA_PALIER", "LICENCES-ISSRA.csv", "issra", "/issra/"]) assert.ok(!MAJ.test(s), s);
});

test("graphie : aucun « ISSRA » dans src/, public/ et data/ (textes servis)", () => {
  const fautifs = [...fichiers("src"), ...fichiers("public"), ...fichiers("data").filter((f) => !f.includes("/coran/"))].filter((f) => /\.(astro|mjs|js|css|json|html|webmanifest|txt)$/.test(f))
    .flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l]).filter(([, , l]) => MAJ.test(l)).map(([f, n]) => `${f}:${n}`));
  assert.deepEqual(fautifs, []);
});

test("graphie : pages construites (Coran, horaires FR/AR/EN, manifeste) sans « ISSRA »", () => {
  const pages = ["dist/issra/fr/coran/index.html", "dist/issra/en/quran/index.html", "dist/issra/fr/horaires-priere/maroc/casablanca/index.html",
    "dist/issra/ar/mawaqit-al-salat/index.html", "dist/issra/en/prayer-times/index.html"];
  const presentes = pages.filter(existsSync);
  if (presentes.length === 0) return assert.fail("construction absente : npm run build");
  for (const f of presentes) assert.ok(!MAJ.test(readFileSync(f, "utf8")), f);
  for (const f of fichiers("dist/issra").filter((f) => f.endsWith(".webmanifest"))) assert.ok(!MAJ.test(readFileSync(f, "utf8")), f);
});
