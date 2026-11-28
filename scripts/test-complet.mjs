// Demarre outils/serveur.mjs sur la construction, lance tous les tests, arrete le serveur par son PID.
import { spawn, spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
const port = process.env.ISSRA_PORT || "4391";
const srv = spawn("node", ["outils/serveur.mjs", port], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1000));
const r = spawnSync("node", ["--test", ...readdirSync("tests").filter((f) => f.endsWith(".test.mjs")).map((f) => "tests/" + f)], { stdio: "inherit", env: { ...process.env, ISSRA_URL: `http://localhost:${port}` } });
srv.kill();
process.exit(r.status ?? 1);
