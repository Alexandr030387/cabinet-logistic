import { spawn } from "node:child_process";

const build = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { stdio: "inherit", shell: false });
build.on("exit", (code) => process.exit(code ?? 0));
