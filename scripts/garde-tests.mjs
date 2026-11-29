// Garde de npm test : les tests portent sur la construction complete (ISSRA_PALIER=tout), jamais sur un palier publie
// (ex. palier 1 : 94 des 156 URL de tests/echantillon.txt n y existent pas). Message clair au lieu d echecs en cascade.
import { readFileSync, existsSync } from "node:fs";
const f = new URL("../dist/palier.txt", import.meta.url);
const construit = existsSync(f) ? readFileSync(f, "utf8").trim() : null;
const attendu = process.env.ISSRA_PALIER ?? "tout";
if (construit !== "tout" || attendu !== "tout") {
  console.error(`npm test : construction ${construit ? `du palier « ${construit} »` : "absente"}${attendu !== "tout" ? `, ISSRA_PALIER=${attendu}` : ""}.`);
  console.error("Les tests demandent la construction complete : ISSRA_PALIER=tout npm run build, puis ISSRA_PALIER=tout npm test (ou npm run test:complet).");
  process.exit(1);
}
