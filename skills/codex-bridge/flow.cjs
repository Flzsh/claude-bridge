// The program behind flow.sh, which finds the folders and calls it. It stands in a file of its own
// because Windows allows 32,767 letters on a command line in all: given there, it would leave no
// room for a long note.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { setTimeout: sleep } = require("node:timers/promises");

const [directory, registryDirectory, scriptDir, workflowFile, command, ...args] = process.argv.slice(2);
const workdir = unlinked(path.isAbsolute(directory) ? directory : path.resolve(directory));
const registry = path.resolve(registryDirectory);
const bridge = path.join(workdir, ".bridge");
const control = path.join(bridge, "control");
const eventFile = path.join(bridge, "flow.jsonl");
const currentFile = path.join(bridge, "flow-current");
// What the owner says (an answer, a note, a pause) counts only from the workflow's own folder, whose
// name is made here and cannot be guessed: files that came with a project from somebody else must
// not speak as the owner.
const controlDir = flow => path.join(control, flow);
const pauseFile = dir => path.join(dir, "pause.json");
const gateFile = (dir, id) => path.join(dir, `gate-${id}.json`);
const now = () => Date.now() / 1000;
// The Claude Code chat this command runs in: the pane beside a chat shows that chat its own workflow.
const chat = (process.env.CLAUDE_CODE_SESSION_ID ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || null;
const lanes = ["you", "claude", "gemini", "codex"];
const states = ["running", "done", "failed", "waiting"];
const answers = ["approve", "decline", "steer"];
const stepOptions = ["--summary", "--after", "--phase"];
const defaultWait = 30;
const defaultMax = 540;
const defaultDoneTitle = "approved the plan";
const isTerminal = state => state === "done" || state === "failed";

class UsageError extends Error {}

// A project folder that is a link itself goes by its real place: the app writes no answers through links. Any other
// keeps the name it was given, since a network drive's letter would turn into its long name.
function unlinked(dir) {
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink() || !fs.existsSync(dir)) return dir;
  return fs.realpathSync.native(dir).split(path.sep).join("/");
}

function choose(value, choices, label) {
  if (!choices.includes(value)) throw new UsageError(`${label} must be one of ${choices.join(", ")}`);
  return value;
}

const isId = value => /^[\w.-]{1,80}$/.test(value) && !value.startsWith(".");

function safeId(value) {
  if (value === undefined || !isId(value)) {
    throw new UsageError("id must be 1–80 letters, digits, underscores, dashes or dots and cannot start with a dot");
  }
  return value;
}

function number(value, label, minimum = -Infinity) {
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n) || n < minimum) {
    throw new UsageError(`${label} must be a ${minimum === 0 ? "nonnegative " : ""}finite number`);
  }
  return n;
}

function options(rest, allowed) {
  const parsed = {};
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (!allowed.includes(flag) || Object.hasOwn(parsed, flag)) throw new UsageError(`invalid option: ${flag}`);
    const value = flag === "--no-auto" ? true : rest[++i];
    if (value === undefined) throw new UsageError(`${flag} requires a value`);
    parsed[flag] = value;
  }
  return parsed;
}

function eventDetails(opts) {
  const after = opts["--after"];
  const phase = opts["--phase"];
  return {
    summary: opts["--summary"],
    after: after === "" ? [] : after?.split(",").map(id => safeId(id.trim())),
    phase: phase === undefined ? undefined : number(phase, "phase"),
  };
}

function requireArgs(count, usage, extra = false) {
  if (args.length < count || (!extra && args.length !== count)) throw new UsageError(`usage: flow.sh ${usage}`);
}

function workflowStat(file) {
  const parent = path.dirname(file);
  if (parent !== file) workflowStat(parent);
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink()) throw new Error(`refusing workflow symlink: ${file}`);
  return stat;
}

function readWorkflow(file) {
  const resolved = path.resolve(file);
  if (!workflowStat(resolved).isFile()) throw new Error("workflow must be a regular file");
  const fd = fs.openSync(resolved, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try { return JSON.parse(fs.readFileSync(fd, "utf8")); }
  finally { fs.closeSync(fd); }
}

const leads = ["claude", "codex", "gemini"];
const stepLanes = lead => ({
  ask: ["you"], plan: lanes, merge: lanes, decide: ["you"], build: ["claude", "codex"],
  review: leads, ship: [lead, "you"],
});

function validStep(step, phase, total, lead) {
  if (typeof step?.kind !== "string" || !Object.hasOwn(stepLanes(lead), step.kind)) return false;
  const { kind, label, who, codex, rounds, gate } = step;
  if (typeof label !== "string" || label.trim() !== label || !label || [...label].length > 24 || /[\r\n\u2028\u2029]/.test(label)) return false;
  if (!Array.isArray(who) || !who.length || new Set(who).size !== who.length ||
      !who.every(lane => stepLanes(lead)[kind].includes(lane))) return false;
  if (phase === 0 && kind !== "ask") return false;
  if (phase === total - 1 && kind !== "ship") return false;
  if (kind === "ship" && (who[0] !== lead || who[1] !== "you")) return false;
  if ((kind === "plan" || kind === "merge") && !who.includes(lead)) return false;
  if (codex !== undefined && (kind !== "build" || !who.includes("codex") || !["one", "all"].includes(codex))) return false;
  if (rounds !== undefined && (kind !== "review" || (rounds !== 1 && rounds !== 2))) return false;
  return gate === undefined || (kind !== "decide" && gate === "none") || gate === "timed" || gate === "yes";
}

// The main AI of a workflow file: Claude when it names none.
function leadOf(workflow) {
  return leads.includes(workflow?.lead) ? workflow.lead : "claude";
}

function workflowSteps(workflow, size) {
  const steps = workflow?.sizes?.[size];
  const lead = leadOf(workflow);
  if (workflow?.lead !== undefined && workflow.lead !== lead) throw new Error("the main AI must be claude, codex or gemini");
  if (workflow?.v !== 1 || !Array.isArray(steps) || steps.length < 2 || steps.length > 9 ||
      !steps.every((step, phase) => validStep(step, phase, steps.length, lead))) {
    throw new Error(`invalid ${size} workflow`);
  }
  return steps;
}

// Who does the steps once another AI is the main one; as withLead in core/workflow.ts.
function exchange(step, a, b) {
  if (step.kind === "build" && (a === "gemini" || b === "gemini")) return step;
  const who = step.who.map(one => one === a ? b : one === b ? a : one);
  const { codex, ...rest } = step;
  return { ...rest, who, ...(step.kind === "build" && who.includes("codex") ? { codex: codex ?? (who.length === 1 ? "all" : "one") } : {}) };
}

function stepsWithLead(steps, was, lead) {
  if (was === lead) return steps;
  return steps.map(step => {
    const plain = was === "claude" ? step : exchange(step, was, "claude");
    return lead === "claude" ? plain : exchange(plain, "claude", lead);
  });
}

function buildShare({ kind, who, codex }, lead) {
  if (kind !== "build" || !who.includes("codex")) return "";
  const claude = who.includes("claude");
  if (lead === "codex" && !claude) return "";
  if (lead === "codex" && codex !== "all") return "codex builds, claude one bounded block";
  return codex === "all" ? `codex builds every backend block${claude ? ", claude the UI" : ""}` : "codex builds one bounded block";
}

// Keep the lines in sync with core/workflow.ts.
function describeStep(step, phase, lead) {
  const { kind, label, who, rounds } = step;
  const details = [];
  const share = buildShare(step, lead);
  if (share) details.push(share);
  if (kind === "review") details.push(rounds === 2 ? "2 review rounds" : "1 review round");
  const gate = step.gate ?? (kind === "decide" ? "timed" : "none");
  if (gate === "timed") details.push("you review after it: carries on after the wait");
  if (gate === "yes") details.push("you review after it: needs your yes");
  const names = who.map(lane => lane[0].toUpperCase() + lane.slice(1)).join(", ");
  return `${phase} ${kind} | ${label} | ${names} | ${details.join("; ") || "-"}`;
}

function showWorkflow() {
  requireArgs(1, "steps <small|medium|large> [--lead <claude|codex|gemini>] [--json]", true);
  const asJson = args.includes("--json");
  const asked = options(args.slice(1).filter(word => word !== "--json"), ["--lead"])["--lead"];
  if (asked !== undefined) choose(asked, leads, "lead");
  const size = choose(args[0], ["small", "medium", "large"], "size");
  const ownerFile = workflowFile || path.join(scriptDir, "..", "..", "workflow.json");
  let workflow;
  let steps;
  let was = "claude";
  try {
    workflow = readWorkflow(ownerFile);
    was = leadOf(workflow);
    steps = workflowSteps(workflow, size);
  } catch (error) {
    if (error.code !== "ENOENT") {
      const reason = error.message.replace(/[\r\n]+/g, " ");
      console.error(`flow.sh: ${reason}; using default ${size} workflow`);
    }
    steps = stepsWithLead(workflowSteps(readWorkflow(path.join(scriptDir, "workflow.default.json")), size), "claude", was);
  }
  const lead = asked ?? was;
  steps = stepsWithLead(steps, was, lead);
  if (asJson) return console.log(JSON.stringify({ lead, steps }));
  console.log(steps.map((step, phase) => describeStep(step, phase, lead)).join("\n"));
}

// A change to the owner’s steps, for the owner to take or leave in Bridge. Nothing changes until they take it.
function suggestWorkflow() {
  requireArgs(1, "suggest <workflow.json> [--why <one sentence>] [--who <claude|codex|gemini>]", true);
  const [file, ...rest] = args;
  const opts = options(rest, ["--why", "--who"]);
  const raw = readWorkflow(file);
  const given = raw?.workflow ?? raw;
  const own = workflowFile || path.join(scriptDir, "..", "..", "workflow.json");
  let current;
  try { current = readWorkflow(own); } catch {}
  const lead = leadOf(given?.lead === undefined ? current : given);
  const sizes = {};
  for (const size of ["small", "medium", "large"]) if (given?.sizes?.[size] !== undefined) {
    try { sizes[size] = workflowSteps({ v: 1, lead, sizes: given.sizes }, size); }
    catch { throw new Error(`${size} is not a workflow: 2 to 9 steps, the first ask (you), the last ship (${lead}, you), each {"kind": "plan|merge|decide|build|review", "label": "up to 24 letters", "who": ["claude"]}; a build with codex says "codex": "one" or "all", a review "rounds": 1 or 2, a decide (you) "gate": "timed" or "yes"`); }
  }
  if (!Object.keys(sizes).length) throw new Error("the file holds no steps: {\"v\": 1, \"sizes\": {\"medium\": [...]}}");
  for (const size of ["small", "medium", "large"]) if (!sizes[size]) {
    try { sizes[size] = stepsWithLead(workflowSteps(current, size), leadOf(current), lead); }
    catch { sizes[size] = stepsWithLead(workflowSteps(readWorkflow(path.join(scriptDir, "workflow.default.json")), size), "claude", lead); }
  }
  const target = path.join(path.dirname(registry), "suggested-workflow.json");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  refuseLink(target);
  const temp = `${target}.${randomBytes(6).toString("hex")}`;
  const why = (opts["--why"] ?? raw?.why ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  fs.writeFileSync(temp, JSON.stringify({ who: choose(opts["--who"] ?? "claude", ["claude", "codex", "gemini"], "who"), why, t: now(), workflow: { v: 1, ...(lead === "claude" ? {} : { lead }), sizes } }), { flag: "wx" });
  fs.renameSync(temp, target);
  console.log("SUGGESTED=yes");
}

function parseEvent() {
  switch (command) {
    case "start": {
      requireArgs(1, "start <title> [--size <size>] [--lead <claude|codex|gemini>]", true);
      const [title, ...rest] = args;
      const { "--size": size, "--lead": lead } = options(rest, ["--size", "--lead"]);
      if (size !== undefined) choose(size, ["small", "medium", "large"], "size");
      if (lead !== undefined) choose(lead, leads, "lead");
      return { kind: "flow", title, size, lead: lead === "claude" ? undefined : lead };
    }
    case "size": {
      requireArgs(1, "size <small|medium|large>");
      return { kind: "flow", size: choose(args[0], ["small", "medium", "large"], "size") };
    }
    case "end":
      return { kind: "flow", state: "done", summary: options(args, ["--summary"])["--summary"] };
    case "step": {
      requireArgs(4, "step <id> <lane> <state> <title> [options]", true);
      const [id, lane, state, title, ...rest] = args;
      const opts = options(rest, [...stepOptions, "--progress", "--run"]);
      return {
        id: safeId(id), lane: choose(lane, lanes, "lane"), state: choose(state, states, "state"),
        kind: "step", title, ...eventDetails(opts), progress: opts["--progress"], run: opts["--run"],
      };
    }
    case "say": {
      requireArgs(3, "say <id> <mark> <text>");
      const [id, mark, text] = args;
      // > brief, ● action, ⎿ result, ✻ thinking, ✓ done; for the plan in a review: # a point (text|C G), h a heading, ? a choice (A|question), … a quiet line
      return { id: safeId(id), log: [choose(mark, [">", "●", "⎿", "✻", "✓", "#", "h", "?", "…"], "mark"), text] };
    }
    case "meter": {
      requireArgs(4, "meter <id> <n> <total-or-dash> <unit>");
      const [id, n, total, unit] = args;
      return { id: safeId(id), meter: [number(n, "n"), total === "-" ? null : number(total, "total"), unit] };
    }
    case "steer": {
      requireArgs(2, "steer <claude|gemini|codex> <text>");
      const [to, text] = args;
      choose(to, lanes.slice(1), "recipient");
      return { id: `steer-${nonce()}`, lane: "you", state: "done", kind: "steer", to, title: `steered ${to}`, summary: text };
    }
    case "gate": {
      requireArgs(2, "gate <id> <title> [options]", true);
      const [id, title, ...rest] = args;
      const opts = options(rest, [...stepOptions, "--wait", "--no-auto", "--max", "--done-title"]);
      return {
        id: safeId(id), title, lane: "you", kind: "gate", state: "waiting", ...eventDetails(opts),
        wait: number(opts["--wait"] ?? String(defaultWait), "wait", 0),
        noAuto: opts["--no-auto"] === true,
        max: number(opts["--max"] ?? String(defaultMax), "max", 0),
        doneTitle: opts["--done-title"],
      };
    }
    case "wait":
      requireArgs(1, "wait <id>");
      return { id: safeId(args[0]) };
    case "check":
      requireArgs(0, "check");
      return {};
    case "answer": {
      const [answer, ...rest] = args;
      choose(answer, [...answers, "pause", "resume"], "answer");
      const opts = options(rest, ["--gate", "--text"]);
      const gate = opts["--gate"];
      return { answer, gate: gate === undefined && !answers.includes(answer) ? undefined : safeId(gate), text: opts["--text"] };
    }
    default:
      throw new UsageError("usage: flow.sh <steps|suggest|start|size|end|step|say|meter|steer|check|gate|wait|answer> [args]");
  }
}

function nonce() {
  return Date.now().toString(36) + "-" + randomBytes(6).toString("hex");
}

function readText(file) {
  try { return fs.readFileSync(file, "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}

function parseJson(text) {
  try { return JSON.parse(text); }
  catch (error) { if (!(error instanceof SyntaxError)) throw error; }
}

// A link planted in a cloned project must not redirect writes outside it.
function refuseLink(file) {
  const info = fs.lstatSync(file, { throwIfNoEntry: false });
  if (info?.isSymbolicLink()) throw new Error(`${file} is a link; flow.sh does not write through links`);
}

function append(flow, event, t = now()) {
  refuseLink(bridge);
  refuseLink(eventFile);
  const entry = { t, flow, ...event };
  fs.appendFileSync(eventFile, JSON.stringify(entry) + "\n", "utf8");
  if (flow) {
    try { updateRegistry(flow, entry); }
    catch (error) { console.error(`flow.sh: warning: could not update registry for ${flow}: ${error.message.replace(/[\r\n]+/g, " ")}`); }
  }
}

function readEvents() {
  return (readText(eventFile) ?? "").split("\n").map(parseJson).filter(event => Number.isFinite(event?.t));
}

// Not rmSync: Node.js 23.0 to 24.13.0 on Windows leaves the file and says nothing when its path has a letter outside
// ASCII (nodejs/node#61067), and a pause there could never be lifted.
function remove(file) {
  try { fs.unlinkSync(file); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}

function writeAtomic(file, temporary, text) {
  refuseLink(file);
  const fd = fs.openSync(temporary, "wx");
  try {
    try { fs.writeFileSync(fd, text, "utf8"); }
    finally { fs.closeSync(fd); }
    refuseLink(file);
    fs.renameSync(temporary, file);
  } finally {
    remove(temporary);
  }
}

function readRegistry(file, flow) {
  let record;
  try { record = parseJson(readText(file)); }
  catch { return; }
  if (record?.v === 1 && record.flow === flow && Number.isFinite(record.t)) return record;
}

function applyRegistryEvent(record, event) {
  record.t = event.t;
  if (event.kind === "flow" && event.size) record.size = event.size;
  if (event.kind === "flow" && event.state === "done") {
    record.state = "done";
    record.gate = null;
  } else if (event.kind === "gate" && event.state === "waiting" && record.state === "live") {
    record.gate = { id: event.id, title: event.title, until: event.until ?? null, noAuto: event.noAuto === true };
  } else if (record.gate && record.gate.id === event.id && event.kind !== "step") {
    if (isTerminal(event.state)) record.gate = null;
    else if (event.state === "waiting" && typeof event.paused === "boolean") record.gate.until = event.until ?? null;
  }
  if (event.gate && answers.includes(event.answer) && record.gate?.id === event.gate) record.gate = null;
  if (event.answer === "pause" || event.answer === "resume") record.paused = event.answer === "pause";
}

// Over because its last work failed (a limit, a stop) or because you stopped it: over, but not finished, and no tab ticks it. The work that ended
// last decides, and the end of the workflow settles it (core/flow.ts, fold and fell: the same rule for the window).
function lastFailed(events) {
  const steps = new Map(); // the one whose state changed last stands last
  let failed = false;
  for (const event of [...events].sort((a, b) => a.t - b.t)) {
    if (event.kind === "flow" && event.state === "done") {
      failed = [...steps.values()].filter(step => isTerminal(step.state) && step.kind !== "gate" && step.kind !== "steer" && step.lane !== "you").at(-1)?.state === "failed"
        || /^stopped by you\b/i.test(event.summary ?? "");
    }
    if (!event.id) continue;
    const step = steps.get(event.id) ?? {};
    if (event.state && event.state !== step.state) steps.delete(event.id);
    for (const key of ["kind", "lane", "state"]) if (event[key]) step[key] = event[key];
    steps.set(event.id, step);
  }
  return failed;
}

// Where this computer began a workflow: its record says it, or, once that was swept away, the list beside the records
// ("" where that is not known: older versions listed the workflow alone). Undefined: it was not begun here.
function begunIn(flow) {
  const record = readRegistry(path.join(registry, `${flow}.json`), flow);
  if (record) return typeof record.workdir === "string" ? record.workdir : "";
  let past = "";
  try { past = readText(`${registry}-past.txt`) ?? ""; } catch {}
  const line = past.split("\n").findLast(one => one.split("\t")[0] === flow);
  return line === undefined ? undefined : line.split("\t")[1] ?? "";
}

function place(dir) {
  let real = path.resolve(dir);
  try { real = fs.realpathSync.native(dir); } catch {}
  return process.platform === "win32" || process.platform === "darwin" ? real.toLowerCase() : real;
}

// The folder it was begun in, or the one that was moved or renamed to: the first has it no more. A copy of the project
// beside the first is neither: it takes none of its notes and answers, and writes nothing into its record.
const isHere = (from, flow) => !from || place(from) === place(workdir) || !fs.existsSync(path.join(from, ".bridge", "control", flow));

function updateRegistry(flow, entry) {
  const from = begunIn(flow);
  if (from !== undefined && !isHere(from, flow)) return;
  refuseLink(registry);
  fs.mkdirSync(registry, { recursive: true });
  const file = path.join(registry, `${flow}.json`);
  for (let attempt = 0; attempt < 5; attempt++) {
    refuseLink(registry);
    refuseLink(file);
    const previous = readRegistry(file, flow);
    const before = fs.statSync(eventFile, { throwIfNoEntry: false });
    const events = readEvents().filter(event => event.flow === flow);
    if (!events.length) events.push(entry);
    const start = previous ? undefined : events.find(event => event.kind === "flow" && event.state === undefined);
    const record = previous ?? {
      v: 1, flow, workdir, title: start?.title ?? null, size: ["small", "medium", "large"].includes(start?.size) ? start.size : null,
      ...(leads.includes(start?.lead) ? { lead: start.lead } : {}), t0: start?.t ?? null, t: entry.t, state: "live", gate: null, paused: false, chat,
    };
    record.workdir = workdir;
    // Replay from the first matching timestamp because concurrent events can share it.
    const from = Math.max(0, events.findIndex(event => event.t === previous?.t));
    for (const event of events.slice(from)) applyRegistryEvent(record, event);
    if (record.state === "done" && lastFailed(events)) record.fell = true;
    else delete record.fell;

    refuseLink(registry);
    writeAtomic(file, `${file}.tmp-${nonce()}`, JSON.stringify(record));
    // If another process appended while we published, catch up even if it already wrote a newer record.
    const after = fs.statSync(eventFile, { throwIfNoEntry: false });
    if (before?.ino === after?.ino && before?.size === after?.size && before?.mtimeMs === after?.mtimeMs) return;
  }
  throw new Error("event log kept changing during registry updates");
}

function prepareControl(dir) {
  refuseLink(bridge);
  refuseLink(control);
  refuseLink(dir);
  fs.mkdirSync(dir, { recursive: true });
}

function writeExclusive(file, data) {
  prepareControl(path.dirname(file));
  refuseLink(file);
  try { fs.writeFileSync(file, JSON.stringify(data), { flag: "wx" }); }
  catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  }
  return true;
}

function start(event) {
  const flow = `f${nonce()}`;
  refuseLink(currentFile);
  prepareControl(controlDir(flow));
  // A long-lived project keeps the live file small: past flows move to flow-<time>.jsonl.
  const size = fs.statSync(eventFile, { throwIfNoEntry: false })?.size ?? 0;
  if (size > 2 * 1024 * 1024) {
    refuseLink(eventFile);
    const archived = path.join(bridge, `flow-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
    refuseLink(archived);
    fs.renameSync(eventFile, archived);
  }
  append(flow, event);
  refuseLink(bridge);
  writeAtomic(currentFile, `${currentFile}.${flow}.tmp`, `${flow}\n`);
  console.log(`FLOW=${flow}`);
}

function isPaused(flow) {
  return fs.statSync(pauseFile(controlDir(flow)), { throwIfNoEntry: false }) !== undefined;
}

// The main AI of a workflow: the one a note from the owner is for.
function leadOfFlow(flow) {
  return leadOf(readEvents().find(event => (event.flow || undefined) === flow && event.kind === "flow" && event.state === undefined));
}

function newestRunning(flow, lead) {
  const steps = new Map();
  const events = readEvents().filter(event => (event.flow || undefined) === flow && event.id);
  events.sort((a, b) => a.t - b.t);
  for (const event of events) {
    let step = steps.get(event.id);
    if (!step) {
      step = { id: event.id };
      steps.set(event.id, step);
    }
    if (event.lane !== undefined) step.lane = event.lane;
    if (event.kind !== undefined) step.kind = event.kind;
    if (event.state !== undefined && event.state !== step.state) {
      step.state = event.state;
      step.since = event.t;
    }
  }
  let newest;
  for (const step of steps.values()) {
    if (step.lane === lead && step.state === "running" && (step.kind === "step" || !step.kind) &&
        (!newest || step.since >= newest.since)) newest = step;
  }
  return newest?.id;
}

async function check(flow, takeSteers = true) {
  if (!flow) return true;
  if (isPaused(flow)) {
    console.log("PAUSED=1");
    const until = now() + defaultMax;
    while (isPaused(flow)) {
      if (now() >= until) {
        console.log("PAUSED=still");
        return false;
      }
      await sleep(1000);
    }
  }

  // Steers are for the main AI: a step of another waits out a pause but leaves them where they are.
  if (!takeSteers) return true;
  // The desktop and CLI put the creation timestamp in the filename.
  const dir = controlDir(flow);
  const steers = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(name => /^steer-.+\.json$/.test(name));
  steers.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  let step;
  let haveRecipient = false;
  for (const name of steers) {
    const file = path.join(dir, name);
    const steer = parseJson(readText(file));
    if (steer === undefined) continue; // Another check took it, or the writer has not finished.
    if (typeof steer?.text !== "string") throw new Error(`invalid steer in ${file}`);
    if (!haveRecipient) {
      step = newestRunning(flow, leadOfFlow(flow));
      haveRecipient = true;
    }
    const taken = `${file}.taken`;
    prepareControl(dir);
    refuseLink(file);
    refuseLink(taken);
    // Making the file is the claim: of two checks at once one makes it. (A rename is none on
    // Windows: both can hold the file open and both succeed.)
    let isMine = true;
    try { fs.writeFileSync(taken, JSON.stringify(steer), { flag: "wx" }); }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      isMine = false;
    }
    remove(file);
    if (!isMine) continue;
    if (step) append(flow, { id: step, log: ["✓", "steer received"] });
    console.log(`STEER=${steer.text}`);
  }
  return true;
}

function loadGate(flow, id) {
  const events = readEvents();
  const definition = events.find(event => (event.flow || undefined) === flow &&
    event.id === id && event.kind === "gate" && event.state === "waiting");
  if (!definition) return;
  const gate = { wait: defaultWait, max: defaultMax, paused: false, ...definition };
  // A timed gate always has a deadline: recover it from when it opened if the record has none.
  if (!gate.noAuto && !gate.paused && gate.until === undefined) gate.until = (definition.t ?? now()) + gate.wait;
  for (const event of events) {
    if ((event.flow || undefined) !== flow) continue;
    if (event.gate === id && event.answer === "approve" && event.auto === true) gate.autoAnswer = true;
    if (event.id !== id) continue;
    if (isTerminal(event.state)) {
      // A review answered with a change is closed as "asked for changes" (answer: steer), so it stops waiting in the view.
      gate.result = event.state === "failed" ? "decline" : event.answer === "steer" ? "steer" : event.auto ? "auto" : "approve";
      if (gate.result === "steer") gate.steerText = event.summary ?? "";
    }
    if (typeof event.paused === "boolean") {
      gate.paused = event.paused;
      gate.until = event.until;
    }
  }
  return gate;
}

function openGate(flow, event) {
  const at = now();
  const paused = isPaused(flow);
  const gate = { ...event, paused, until: paused || event.noAuto ? undefined : at + event.wait };
  append(flow, gate, at);
  return gate;
}

function readAnswer(file) {
  const result = parseJson(readText(file));
  // A writer using wx can leave an empty or partial file visible during its write.
  if (result === undefined) return;
  if (!answers.includes(result?.answer) || (result.text != null && typeof result.text !== "string")) {
    throw new Error(`invalid gate answer in ${file}`);
  }
  return result;
}

/** The title a review takes once approved: "review the build" becomes "approved the build". */
function approvedTitle(title) {
  const rest = typeof title === "string" ? /^review\s+(.+)/i.exec(title.trim())?.[1] : undefined;
  return rest ? `approved ${rest}` : defaultDoneTitle;
}

/** Answering a review is the go-ahead: a pause put on while it waited ends with the answer. */
function liftPause(flow) {
  if (!removePause(flow)) return;
  append(flow, { answer: "resume", by: "you" });
}

function removePause(flow) {
  const file = pauseFile(controlDir(flow));
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return false;
  prepareControl(controlDir(flow));
  refuseLink(file);
  remove(file);
  return true;
}

function settleGate(flow, gate, result) {
  const { id, wait, doneTitle = approvedTitle(gate.title) } = gate;
  const { answer, auto, text } = result;
  const current = loadGate(flow, id);
  if (auto !== true && !current.result) liftPause(flow);
  if (answer === "steer") {
    if (!current.result) append(flow, { id, state: "done", title: "asked for changes", answer: "steer", summary: text ?? "" });
    console.log(`GATE=steer\nTEXT=${text ?? ""}`);
    return;
  }
  if (current.result) {
    console.log(`GATE=${current.result}`);
    return;
  }
  if (answer === "decline") {
    append(flow, { id, state: "failed", summary: text ?? "declined by you" });
    console.log("GATE=decline");
  } else if (auto === true) {
    // A retry can finish writing the events if the process stopped after claiming wx.
    if (!current.autoAnswer) append(flow, { answer: "approve", gate: id, auto: true });
    append(flow, { id, state: "done", title: doneTitle, auto: true, summary: `nobody answered in ${wait} s, so it carried on` });
    console.log("GATE=auto");
  } else {
    append(flow, { id, state: "done", title: doneTitle, summary: "approved by you" });
    console.log("GATE=approve");
  }
}

async function waitForGate(flow, gate) {
  if (gate.result) {
    console.log(gate.result === "steer" ? `GATE=steer\nTEXT=${gate.steerText ?? ""}` : `GATE=${gate.result}`);
    return;
  }
  const file = gateFile(controlDir(flow), gate.id);
  const started = now();
  let sliceUntil = started + gate.max;
  let pausedAt = gate.paused ? started : undefined;
  for (;;) {
    const at = now();
    const paused = isPaused(flow);
    if (paused !== gate.paused) {
      if (paused) pausedAt = at;
      else sliceUntil += at - pausedAt;
      gate.paused = paused;
      gate.until = paused || gate.noAuto ? undefined : at + gate.wait;
      append(flow, { id: gate.id, state: "waiting", paused, until: gate.until }, at);
    }

    const answered = fs.existsSync(file);
    let result = answered ? readAnswer(file) : undefined;
    if (!answered && !paused && !gate.noAuto && gate.until <= at && gate.until <= sliceUntil) {
      if (isPaused(flow) || fs.existsSync(file)) continue;
      const auto = { answer: "approve", auto: true };
      result = writeExclusive(file, auto) ? auto : readAnswer(file);
    }
    if (result) return settleGate(flow, gate, result);
    if (!paused && at >= sliceUntil) {
      console.log(`GATE=waiting\nRESUME=flow.sh wait ${gate.id}`);
      return;
    }
    await sleep(250);
  }
}

// What the agents searched for and ran is for this computer: out of the next commit, unless the owner has rules of their own.
function keepPrivate() {
  try { fs.writeFileSync(path.join(bridge, ".gitignore"), "flow.jsonl\nflow-*\ncontrol/\n.gitignore\n", { flag: "wx" }); } catch {}
}

// The folder's current workflow, if it was begun in it on this computer. A folder from somebody else
// can bring a flow-current of its own, with the answers to its reviews beside it.
function currentFlow() {
  const id = readText(currentFile)?.trim();
  if (!id || !isId(id)) return;
  const from = begunIn(id);
  return from !== undefined && isHere(from, id) ? id : undefined;
}

async function main() {
  if (command === "steps") return showWorkflow();
  if (command === "suggest") return suggestWorkflow();
  // for project.sh: the workflow a job joins by itself. What is asked once it is over is no part of it.
  if (command === "current") {
    const id = currentFlow();
    if (id && !readEvents().some(event => event.flow === id && event.kind === "flow" && event.state === "done")) console.log(id);
    return;
  }
  const event = parseEvent();
  prepareControl(control);
  keepPrivate();
  if (command === "start") return start(event);

  // set but empty: no flow (a run that started before any flow stays out of later ones); unset: the current flow
  const id = process.env.BRIDGE_FLOW_ID !== undefined ? process.env.BRIDGE_FLOW_ID : currentFlow();
  const flow = id ? safeId(id) : undefined;
  if (!flow && ["steer", "gate", "wait", "answer"].includes(command)) {
    throw new UsageError("no workflow of this computer runs in this folder: begin one with flow.sh start (or name yours in BRIDGE_FLOW_ID)");
  }
  const dir = flow && controlDir(flow);
  switch (command) {
    case "check":
      await check(flow);
      return;
    case "step": {
      const skipCheck = isTerminal(event.state) && process.env.BRIDGE_FLOW_SKIP_CHECK === "1";
      // a run started for the main AI (pyr.sh, agy.sh, claude.sh) would swallow a note nobody reads
      const takes = process.env.BRIDGE_FLOW_LEAVE_STEERS !== "1" && (event.lane === undefined || event.lane === "claude" || event.lane === leadOfFlow(flow));
      if (skipCheck || await check(flow, takes)) append(flow, event);
      return;
    }
    case "steer":
      if (event.to === leadOfFlow(flow)) {
        const file = path.join(dir, `steer-${Date.now()}-${randomBytes(6).toString("hex")}.json`);
        if (!writeExclusive(file, { text: event.summary, by: "you", t: now() })) throw new Error(`steer already exists: ${file}`);
      }
      break;
    case "gate":
    case "wait": {
      const gate = loadGate(flow, event.id);
      if (!gate && command === "wait") throw new UsageError(`unknown gate: ${event.id}`);
      return waitForGate(flow, gate ?? openGate(flow, event));
    }
    case "answer": {
      if (event.answer === "pause") {
        const file = pauseFile(dir);
        prepareControl(dir);
        refuseLink(file);
        fs.writeFileSync(file, JSON.stringify({ t: now() }));
      } else if (event.answer === "resume") {
        removePause(flow);
      } else if (!writeExclusive(gateFile(dir, event.gate), { answer: event.answer, text: event.text })) {
        console.log("ANSWER=taken");
        return;
      }
      break;
    }
  }
  append(flow, event);
}

main().catch(error => {
  console.error(`flow.sh: ${error.message}`);
  process.exitCode = error instanceof UsageError ? 2 : 1;
});
