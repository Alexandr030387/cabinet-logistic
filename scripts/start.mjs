import { spawn } from "node:child_process";

const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "dev"], { stdio: "inherit", shell: false });
vite.on("exit", (code) => process.exit(code ?? 0));
