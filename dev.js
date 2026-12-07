const { spawn } = require("child_process");
const path = require("path");

const children = [
  spawn(process.execPath, ["server.js"], { stdio: "inherit" }),
  spawn(process.execPath, [path.join(__dirname, "node_modules", "vite", "bin", "vite.js")], { stdio: "inherit" })
];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill();
  }
  process.exitCode = code;
}

for (const child of children) {
  child.on("error", error => {
    console.error(error);
    stop(1);
  });
  child.on("exit", code => stop(code || 0));
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
