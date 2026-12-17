// Builds playground/dist/demo.html: a replay of real CLI runs.
// demo-scenes.json holds the captured output; re-capture it after changing rules or messages.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const scenes = readFileSync("playground/demo-scenes.json", "utf8").replace(/</g, "\\u003c");
const html = readFileSync("playground/demo-template.html", "utf8").replace("__SCENES__", () => scenes);
mkdirSync("playground/dist", { recursive: true });
writeFileSync("playground/dist/demo.html", html);
console.log("playground/dist/demo.html");
