#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { cp, lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile, } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProbe, probeBase } from "../core/probe.js";
const [, , command, project, ...extra] = process.argv;
if (command !== "probe" || extra.length) {
    throw new Error("Usage: silicon-jam probe /demo/");
}
const base = probeBase(project);
const input = "probe.json";
const stat = await lstat(input);
if (!stat.isFile() || stat.size > 8192) {
    throw new Error("Expected a regular probe.json file up to 8 KiB");
}
const bytes = await readFile(input);
const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
let data;
try {
    data = JSON.parse(raw);
}
catch {
    throw new Error("Invalid JSON in probe.json");
}
const pages = parseProbe(data);
// Framework Mode needs an app root outside node_modules. Resolve only the
// installed Kit's dependencies, even with pnpm's isolated dependency layout.
const work = await mkdtemp(join(tmpdir(), "silicon-jam-"));
try {
    await cp(new URL("../web/", import.meta.url), work, { recursive: true });
    await writeFile(join(work, "package.json"), JSON.stringify({ private: true, type: "module" }));
    await writeFile(join(work, input), JSON.stringify({ base, pages }));
    await mkdir(join(work, "node_modules", "@react-router"), { recursive: true });
    for (const name of [
        "@react-router/dev",
        "react",
        "react-dom",
        "react-router",
        "vite",
    ]) {
        const manifest = import.meta.resolve(`${name}/package.json`);
        await symlink(dirname(fileURLToPath(manifest)), join(work, "node_modules", name), "junction");
    }
    const router = new URL("bin.cjs", import.meta.resolve("@react-router/dev/package.json"));
    execFileSync(process.execPath, [fileURLToPath(router), "build"], {
        cwd: work,
        env: { NODE_ENV: "production", SystemRoot: process.env.SystemRoot },
        stdio: "inherit",
        timeout: 120_000,
    });
    // Refuse to follow links or overwrite an existing output directory.
    await mkdir("probe-site");
    // Router puts documents under the basename and Vite puts assets alongside it.
    // Publish only the requested documents and assets, omitting the SPA fallback.
    const client = join(work, "build/client");
    for (const path of ["/", ...pages.map((page) => page.path)]) {
        await cp(join(client, base, path, "index.html"), join("probe-site", path, "index.html"), { force: false, errorOnExist: true });
    }
    await cp(join(client, "assets"), "probe-site/assets", {
        recursive: true,
        force: false,
        errorOnExist: true,
    });
}
finally {
    await rm(work, { recursive: true, force: true });
}
