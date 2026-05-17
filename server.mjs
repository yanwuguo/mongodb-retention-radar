import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(root, "public");
const port = Number(process.env.PORT || 4196);

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const accounts = [
  {
    _id: "acct_nova",
    name: "NovaRetail",
    tier: "enterprise",
    renewalDate: "2026-06-30",
    arr: 184000,
    health: 61,
    championActive: false,
    seats: { purchased: 220, active: 139 },
    usage: { queries30d: 782000, queriesDelta: -0.31, failedJobs30d: 87 },
    tickets: [
      { severity: "high", subject: "ETL failures after schema drift", ageDays: 9 },
      { severity: "medium", subject: "slow dashboard load in merchandising", ageDays: 17 },
    ],
  },
  {
    _id: "acct_helios",
    name: "Helios Health",
    tier: "growth",
    renewalDate: "2026-08-15",
    arr: 72000,
    health: 84,
    championActive: true,
    seats: { purchased: 80, active: 73 },
    usage: { queries30d: 540000, queriesDelta: 0.18, failedJobs30d: 8 },
    tickets: [{ severity: "low", subject: "request for FHIR dashboard template", ageDays: 4 }],
  },
  {
    _id: "acct_vector",
    name: "VectorBank",
    tier: "enterprise",
    renewalDate: "2026-07-11",
    arr: 310000,
    health: 67,
    championActive: true,
    seats: { purchased: 420, active: 231 },
    usage: { queries30d: 1100000, queriesDelta: -0.12, failedJobs30d: 34 },
    tickets: [
      { severity: "critical", subject: "SOC2 evidence export blocked", ageDays: 2 },
      { severity: "medium", subject: "RBAC mapping question", ageDays: 6 },
    ],
  },
];

const playbooks = [];

const tools = {
  "mongodb.find_accounts": async () => accounts,
  "mongodb.aggregate_risk": async () =>
    accounts.map((account) => {
      const seatUtilization = account.seats.active / account.seats.purchased;
      const severeTickets = account.tickets.filter((ticket) => ["critical", "high"].includes(ticket.severity)).length;
      const renewalPressure = new Date(account.renewalDate) < new Date("2026-08-01") ? 12 : 4;
      const score =
        100 -
        account.health +
        (account.usage.queriesDelta < 0 ? Math.abs(account.usage.queriesDelta) * 60 : -8) +
        (1 - seatUtilization) * 28 +
        severeTickets * 12 +
        (account.championActive ? 0 : 15) +
        renewalPressure;
      return {
        accountId: account._id,
        name: account.name,
        risk: Math.round(Math.min(100, Math.max(0, score))),
        seatUtilization: Math.round(seatUtilization * 100),
        severeTickets,
      };
    }),
  "mongodb.insert_playbook": async ({ accountId, plan }) => {
    const record = { id: `playbook_${playbooks.length + 1}`, accountId, plan, createdAt: new Date().toISOString() };
    playbooks.push(record);
    return record;
  },
};

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body, null, 2));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("request_too_large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body ? JSON.parse(body) : {}));
    req.on("error", reject);
  });
}

async function tool(name, args = {}) {
  if (!tools[name]) throw new Error(`Unknown MongoDB MCP tool: ${name}`);
  return tools[name](args);
}

function fallbackPlan({ account, risk }) {
  const moves = [];
  if (!account.championActive) moves.push("identify a new executive champion before renewal");
  if (risk.seatUtilization < 70) moves.push("run a seat activation workshop for inactive teams");
  if (account.usage.queriesDelta < 0) moves.push("review adoption drop and build a weekly usage recovery target");
  if (risk.severeTickets) moves.push("escalate severe support tickets into the renewal room");

  const plan = {
    accountId: account._id,
    accountName: account.name,
    renewalDate: account.renewalDate,
    arr: account.arr,
    risk: risk.risk,
    summary: `${account.name} is at ${risk.risk}/100 retention risk because adoption is soft, renewal is near, and unresolved support work can weaken the renewal story.`,
    recommendedPlaybook: moves,
    ownerBrief: [
      `ARR at risk: $${account.arr.toLocaleString()}`,
      `Seat utilization: ${risk.seatUtilization}%`,
      `Usage delta: ${Math.round(account.usage.queriesDelta * 100)}% over 30 days`,
      `Severe tickets: ${risk.severeTickets}`,
    ],
  };
  return plan;
}

async function geminiPlan(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!response.ok) throw new Error(`Gemini request failed: ${response.status}`);
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? JSON.parse(text) : null;
}

async function runAgent(payload) {
  const [accountData, riskData] = await Promise.all([tool("mongodb.find_accounts"), tool("mongodb.aggregate_risk")]);
  const selectedRisk = [...riskData].sort((a, b) => b.risk - a.risk)[0];
  const account = accountData.find((item) => item._id === selectedRisk.accountId);
  const prompt = [
    "You are MongoDB Retention Radar, a Google Cloud Rapid Agent Hackathon agent.",
    "Use MongoDB MCP data to choose the highest-risk account and create a customer-success playbook.",
    "Return JSON with accountId, accountName, renewalDate, arr, risk, summary, recommendedPlaybook, and ownerBrief.",
    JSON.stringify({ accounts: accountData, risk: riskData, focus: payload.focus || "highest renewal risk" }, null, 2),
  ].join("\n\n");

  const gemini = await geminiPlan(prompt).catch((error) => ({ error: error.message }));
  const plan = gemini && !gemini.error ? gemini : fallbackPlan({ account, risk: selectedRisk });
  const write = await tool("mongodb.insert_playbook", { accountId: plan.accountId, plan });
  return {
    ...plan,
    model: gemini && !gemini.error ? "Gemini 2.5 Flash" : "deterministic fallback",
    mcpServer: "MongoDB MCP compatible simulator",
    writeBack: write,
    geminiNote: gemini?.error || (!gemini ? "Set GEMINI_API_KEY to route planning through Gemini." : undefined),
  };
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = normalize(requestPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(publicDir, safePath);
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const file = await readFile(filePath);
    res.writeHead(200, { "content-type": mime[extname(filePath)] || "application/octet-stream" });
    res.end(file);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/agent/run") {
      json(res, 200, await runAgent(await readBody(req)));
      return;
    }
    if (req.method === "GET" && req.url === "/api/mcp/tools") {
      json(res, 200, {
        simulator: Object.keys(tools),
        docs: "https://www.mongodb.com/docs/mcp-server/overview/",
      });
      return;
    }
    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }
    json(res, 405, { error: "method_not_allowed" });
  } catch (error) {
    json(res, 500, { error: error.message });
  }
});

server.listen(port, () => {
  console.log(`MongoDB Retention Radar running at http://localhost:${port}`);
});
