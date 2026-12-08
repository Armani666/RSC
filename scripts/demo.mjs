import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const envFile = new URL("../.env", import.meta.url);
const databasePort = "55432";
const databaseUrl = `postgresql://suerte_local:suerte_local@127.0.0.1:${databasePort}/suerte_clara?schema=public`;
const compose = ["compose", "-p", "suerte-clara-demo"];

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", env });
  if (result.error) throw new Error(`No se pudo iniciar ${command}: ${result.error.message}`);
  if (result.signal === "SIGINT" || result.status === 130) process.exit(130);
  if (result.status !== 0) throw new Error(`Falló ${command} ${args.join(" ")}`);
}

function npm(args, env) {
  if (process.platform === "win32") run("cmd.exe", ["/d", "/c", "npm", ...args], env);
  else run("npm", args, env);
}

function dependenciesReady() {
  const commandSuffix = process.platform === "win32" ? ".cmd" : "";
  return [
    "node_modules/next/dist/bin/next",
    `node_modules/.bin/tsx${commandSuffix}`,
    `node_modules/.bin/prisma${commandSuffix}`,
    "node_modules/.prisma/client/index.js",
  ].every((path) => existsSync(new URL("../" + path, import.meta.url)));
}

function nativeSwcReady() {
  if (process.platform !== "win32" || process.arch !== "x64") return true;
  const packagePath = new URL("../node_modules/@next/swc-win32-x64-msvc/next-swc.win32-x64-msvc.node", import.meta.url);
  if (!existsSync(packagePath)) return false;
  const check = spawnSync(process.execPath, ["-e", `require(${JSON.stringify(fileURLToPath(packagePath))})`], {
    cwd: root,
    stdio: "ignore",
  });
  return check.status === 0;
}

function wasmSwcReady() {
  return existsSync(new URL("../node_modules/@next/swc-wasm-nodejs/wasm.js", import.meta.url));
}

function configure(origin) {
  const newSecret = () => randomBytes(32).toString("hex");
  if (!existsSync(envFile)) {
    writeFileSync(envFile, [
      `DATABASE_URL="${databaseUrl}"`,
      `ACCESS_KEYS='{"v1":"${newSecret()}"}'`,
      'ACCESS_KEY_ID="v1"',
      `TICKET_KEYS='{"v1":"${newSecret()}"}'`,
      'TICKET_KEY_ID="v1"',
      `RATE_LIMIT_KEY="${newSecret()}"`,
      `PUBLIC_ORIGIN="${origin}"`,
      'NEXT_PUBLIC_WHATSAPP_NUMBER="524771300881"',
      "",
    ].join("\n"), { flag: "wx", mode: 0o600 });
  }
  const settings = parseEnv(readFileSync(envFile, "utf8"));
  if (settings.DATABASE_URL !== databaseUrl) {
    throw new Error("Esta carpeta ya tiene una base configurada en .env. Usa una copia recién descomprimida para la demostración.");
  }
  return {
    ...process.env,
    ...settings,
    PUBLIC_ORIGIN: origin,
    SUERTE_POSTGRES_PORT: databasePort,
    // Next's SWC fallback spawns `npm` directly; Windows only provides npm.cmd.
    // Supplying the registry avoids that subprocess when the native binary is unavailable.
    npm_config_registry: process.env.npm_config_registry ?? "https://registry.npmjs.org/",
  };
}

function main() {
  const { values } = parseArgs({ options: { port: { type: "string", default: "3000" } } });
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || port < 1024 || port > 65535) {
    throw new Error("Elige un puerto local entre 1024 y 65535.");
  }
  const origin = `http://localhost:${port}`;
  run("docker", ["info", "--format", "{{.ServerVersion}}"]);
  const env = configure(origin);
  run("docker", [...compose, "up", "-d", "--wait", "postgres"], env);
  if (!dependenciesReady()) npm(["install", "--no-fund"], env);
  if (!nativeSwcReady()) {
    const nextPackage = JSON.parse(readFileSync(new URL("../node_modules/next/package.json", import.meta.url), "utf8"));
    console.log("El binario SWC de Windows no carga; instalando el compilador WASM de Next.js.");
    if (!wasmSwcReady()) {
      npm(["install", "--force", "--no-save", "--package-lock=false", `@next/swc-wasm-nodejs@${nextPackage.version}`], env);
    }
    if (!wasmSwcReady()) throw new Error("No se pudo instalar el compilador WASM de Next.js.");
    env.NEXT_TEST_WASM = "1";
    env.NEXT_TEST_WASM_DIR = fileURLToPath(new URL("../node_modules/@next/swc-wasm-nodejs", import.meta.url));
  }
  npm(["run", "db:migrate"], env);
  npm(["run", "db:seed"], env);
  console.log(`\nAbre ${origin} para probar Suerte Clara.\n`);
  run(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], env);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
