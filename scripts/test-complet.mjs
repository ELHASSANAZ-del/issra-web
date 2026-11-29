// Demarre outils/serveur.mjs sur la construction, lance tous les tests, arrete le serveur par son PID.
import { spawn, spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
process.env.ISSRA_PALIER ??= "tout";
await import("./garde-tests.mjs");
const port = process.env.ISSRA_PORT || "4391";
const srv = spawn(process.execPath, ["outils/serveur.mjs", port], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1000));
const r = spawnSync(process.execPath, ["--test", ...readdirSync("tests").filter((f) => f.endsWith(".test.mjs")).map((f) => "tests/" + f)], { stdio: "inherit", env: { ...process.env, ISSRA_PALIER: process.env.ISSRA_PALIER ?? "tout", ISSRA_URL: `http://localhost:${port}` } });
srv.kill();
process.exit(r.status ?? 1);
