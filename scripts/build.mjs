import { spawn } from "node:child_process";
import { spawnSync } from "node:child_process";

function runSync(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: false });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

runSync("docker", ["compose", "up", "-d", "postgres", "redis"]);

const build = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { stdio: "inherit", shell: false });
build.on("exit", (code) => process.exit(code ?? 0));
