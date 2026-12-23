import { Buffer } from "node:buffer";
import console from "node:console";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { TextDecoder } from "node:util";

const env = process.env;
const entry = "entry/001/blue";
const work = "work/001/blue/01";
const directory = "jams/001/entries/blue";
const input = directory + "/probe.json";

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function sha(value) {
  requireThat(
    typeof value === "string" && /^[0-9a-f]{40}$/.test(value),
    "Invalid SHA",
  );
  return value;
}

async function api(path, body) {
  const res = await globalThis.fetch(
    "https://api.github.com/repos/" + env.GITHUB_REPOSITORY + path,
    {
      method: body ? "POST" : "GET",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + env.GH_TOKEN,
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2026-03-10",
      },
      body: JSON.stringify(body),
      signal: globalThis.AbortSignal.timeout(15000),
    },
  );
  requireThat(
    res.status === (body ? 201 : 200),
    "GitHub API error " + res.status,
  );
  return res.json();
}

async function currentMain() {
  const main = await api("/git/ref/heads/main");
  requireThat(
    env.GITHUB_REF === "refs/heads/main" &&
      env.WORKFLOW_SHA === sha(env.GITHUB_SHA) &&
      main.object.sha === env.GITHUB_SHA,
    "Stale or unexpected main",
  );
}

function sameRepository(pr) {
  return (
    pr.base.repo.full_name === env.GITHUB_REPOSITORY &&
    pr.head.repo?.full_name === env.GITHUB_REPOSITORY
  );
}

async function currentPull() {
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
  const original = event.pull_request;
  const n = event.number;
  requireThat(
    Number.isSafeInteger(n) && n > 0 && sameRepository(original),
    "Unexpected PR",
  );
  const pr = await api("/pulls/" + n);
  const submission = pr.base.ref === entry && pr.head.ref === work;
  requireThat(
    pr.number === n &&
      pr.state === "open" &&
      sameRepository(pr) &&
      (submission ||
        (pr.base.ref === "main" &&
          ["ops/probe", "ops/parallel"].includes(pr.head.ref))) &&
      ["head", "base"].every(
        (side) =>
          pr[side].sha === sha(original[side].sha) &&
          pr[side].ref === original[side].ref,
      ),
    "Stale or unsupported PR",
  );
  const [base, head] = await Promise.all([
    api("/git/ref/heads/" + pr.base.ref),
    api("/git/ref/heads/" + pr.head.ref),
    currentMain(),
  ]);
  requireThat(
    base.object.sha === pr.base.sha && head.object.sha === pr.head.sha,
    "Stale PR refs",
  );
  console.log(
    "PR",
    n,
    "base",
    pr.base.sha,
    "head",
    pr.head.sha,
    "main",
    env.GITHUB_SHA,
  );
  return { pr, submission };
}

async function report(state) {
  const { pr, submission } = await currentPull();
  if (state === "success")
    requireThat(pr.mergeable === true && pr.draft === false, "PR not ready");
  await api("/statuses/" + pr.head.sha, {
    context: submission ? "lab/submission" : "lab/main",
    state,
    description:
      "PR #" +
      pr.number +
      " main " +
      env.GITHUB_SHA.slice(0, 10) +
      " base " +
      pr.base.sha.slice(0, 10),
    target_url:
      env.GITHUB_SERVER_URL +
      "/" +
      env.GITHUB_REPOSITORY +
      "/actions/runs/" +
      env.GITHUB_RUN_ID +
      "/attempts/" +
      env.GITHUB_RUN_ATTEMPT,
  });
}

async function tree(commit) {
  const result = await api(
    "/git/trees/" + sha(commit.tree.sha) + "?recursive=1",
  );
  requireThat(
    result.truncated === false && result.tree.length <= 100,
    "Incomplete or oversized tree",
  );
  return new Map(
    result.tree
      .filter((item) => item.type !== "tree")
      .map((item) => [item.path, item]),
  );
}

async function validate() {
  const { pr, submission } = await currentPull();
  const base = pr.base.sha;
  if (submission) requireThat(base === accepted(), "Entry moved");
  // Bound the disposable experiment to eight linear commits.
  let cursor = pr.head.sha;
  const head = await api("/git/commits/" + cursor);
  for (let i = 0; i < 8 && cursor !== base; i++) {
    const commit = i === 0 ? head : await api("/git/commits/" + cursor);
    requireThat(commit.parents.length === 1, "Expected a linear fixture");
    cursor = sha(commit.parents[0].sha);
  }
  requireThat(cursor === base && pr.head.sha !== base, "Wrong ancestry");
  const before = await tree(await api("/git/commits/" + base));
  const after = await tree(head);
  const allowed = submission
    ? [input, directory + "/index.js", directory + "/package.json"]
    : ["note.txt"];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const old = before.get(path);
    const file = after.get(path);
    if (old && file && old.sha === file.sha && old.mode === file.mode) continue;
    requireThat(
      allowed.includes(path) && file?.type === "blob" && file.mode === "100644",
      "Unexpected change",
    );
  }
  if (!submission) {
    requireThat(
      after.get("note.txt")?.sha !== before.get("note.txt")?.sha,
      "Missing note change",
    );
    return;
  }
  const file = after.get(input);
  requireThat(
    file?.mode === "100644" && file.size > 0 && file.size <= 8192,
    "Missing or oversized input",
  );
  const blob = await api("/git/blobs/" + sha(file.sha));
  requireThat(
    blob.encoding === "base64" && blob.sha === file.sha,
    "Unexpected blob",
  );
  const bytes = Buffer.from(blob.content, "base64");
  requireThat(bytes.length === file.size, "Unexpected input length");
  const { parseProbe } =
    await import("@cludewn/silicon-jam-kit/dist/core/probe.js");
  try {
    parseProbe(
      JSON.parse(
        new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          bytes,
        ),
      ),
    );
  } catch {
    throw new Error("Invalid probe input");
  }
}

function accepted() {
  return sha(readFileSync("base.txt", "utf8").trim());
}

async function snapshot() {
  const pulls = await api(
    "/pulls?state=all&base=entry%2F001%2Fblue&per_page=100",
  );
  requireThat(
    Array.isArray(pulls) && pulls.length < 100,
    "Cannot establish complete PR list",
  );
  const records = pulls
    .filter(
      (pr) =>
        sameRepository(pr) && pr.base.ref === entry && pr.head.ref === work,
    )
    .map((pr) => {
      requireThat(
        Number.isSafeInteger(pr.number) &&
          pr.number > 0 &&
          ["open", "closed"].includes(pr.state) &&
          (pr.merged_at === null || typeof pr.merged_at === "string"),
        "Invalid PR metadata",
      );
      return [pr.number, sha(pr.head.sha), pr.merged_at ? "merged" : pr.state];
    })
    .sort((a, b) => a[0] - b[0]);
  await currentMain();
  return { main: env.GITHUB_SHA, base: accepted(), records };
}

function digest(data) {
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

async function run(command) {
  if (command === "pending") return report("pending");
  if (command === "validate") return validate();
  if (command === "finish") {
    if (env.RESULT !== "success") return report("failure");
    return report("success");
  }
  const data = await snapshot();
  if (command === "guard") {
    requireThat(digest(data) === env.EXPECTED, "Pages snapshot changed");
    return;
  }
  requireThat(command === "build", "Unexpected operation");
  const open = data.records.filter((row) => row[2] === "open").length;
  writeFileSync(
    "probe.json",
    JSON.stringify([["jams", "001", "Open submissions: " + open]]),
    { flag: "wx" },
  );
  writeFileSync(
    "state.json",
    JSON.stringify({ ...data, generated: new Date().toISOString() }),
    { flag: "wx" },
  );
  appendFileSync(env.GITHUB_OUTPUT, "snapshot=" + digest(data) + "\n");
}

export { run };
if (import.meta.main) await run(process.argv[2]);
