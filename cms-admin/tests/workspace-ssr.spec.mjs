import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import test from "node:test";

const cmsDirectory = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const fixtureCookie = "portfolio_ssr_fixture=authorized";
const project = {
  id: "local-test-project", title: "Safe SSR fixture", slug: "safe-ssr-fixture",
  type: "CASE_STUDY", status: "DRAFT", updatedAt: "2026-01-01T00:00:00.000Z",
  excerpt: null, description: null, client: null, industry: null, year: null,
  role: null, duration: null, platform: null, services: [], tools: [],
  featured: false, nda: false, visibility: "PRIVATE", blocks: [],
};

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

test("protected CMS project routes render with a local read-only API fixture", { timeout: 30000 }, async (t) => {
  await access(new URL("../.next/BUILD_ID", import.meta.url)).catch(() => {
    throw new Error("Build the CMS first: pnpm --filter @portfoliov2/cms-admin build");
  });

  const requests = [];
  const fixture = createServer((request, response) => {
    requests.push({ method: request.method, path: request.url });
    response.setHeader("Content-Type", "application/json");
    if (request.method !== "GET") {
      response.writeHead(405).end(JSON.stringify({ success: false }));
    } else if (request.headers.cookie !== fixtureCookie) {
      response.writeHead(401).end(JSON.stringify({ success: false }));
    } else if (request.url === "/api/v1/auth/me") {
      response.end(JSON.stringify({ success: true, data: { user: {
        id: "local-test-user", name: "Local Test User", email: "test@example.invalid", role: "SUPER_ADMIN",
      } } }));
    } else if (request.url === "/api/v1/admin/projects?limit=100") {
      response.end(JSON.stringify({ success: true, data: [project] }));
    } else if (request.url === `/api/v1/admin/projects/${project.id}`) {
      response.end(JSON.stringify({ success: true, data: project }));
    } else {
      response.writeHead(404).end(JSON.stringify({ success: false }));
    }
  });
  let cms;
  let logs = "";

  try {
    const apiPort = await listen(fixture);
    const reservation = createServer();
    const cmsPort = await listen(reservation);
    await new Promise((resolve) => reservation.close(resolve));
    const cmsUrl = `http://127.0.0.1:${cmsPort}`;
    cms = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(cmsPort)], {
      cwd: cmsDirectory,
      env: {
        ...process.env,
        API_INTERNAL_URL: `http://127.0.0.1:${apiPort}`,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    cms.stdout.on("data", (data) => { logs += data; });
    cms.stderr.on("data", (data) => { logs += data; });

    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (cms.exitCode !== null) throw new Error(`Local CMS exited before startup.\n${logs}`);
      try {
        ready = (await fetch(`${cmsUrl}/login`)).status === 200;
      } catch {}
      if (ready) break;
      await setTimeout(100);
    }
    assert.ok(ready, `Local CMS did not start.\n${logs}`);

    const unauthorized = await fetch(`${cmsUrl}/projects`, { redirect: "manual" });
    assert.equal(unauthorized.status, 307);
    assert.equal(unauthorized.headers.get("location"), "/login");

    for (const [path, marker] of [
      ["/projects", project.title],
      [`/projects/${project.id}`, "Edit Project"],
      ["/projects/new", "New Project"],
    ]) {
      const response = await fetch(`${cmsUrl}${path}`, { headers: { Cookie: fixtureCookie }, redirect: "manual" });
      const html = await response.text();
      assert.equal(response.status, 200, `${path}\n${logs}`);
      assert.ok(html.includes(marker), `${path} did not render ${marker}`);
      assert.ok(!html.includes("Application error"), `${path} rendered an error page`);
      t.diagnostic(`${path}: HTTP ${response.status}, expected content rendered`);
    }

    assert.ok(requests.some(({ path }) => path === "/api/v1/admin/projects?limit=100"));
    assert.ok(requests.some(({ path }) => path === `/api/v1/admin/projects/${project.id}`));
    assert.ok(requests.every(({ method }) => method === "GET"), "Fixture received a write request");
    assert.ok(!logs.includes("Event handlers cannot be passed"), logs);
    t.diagnostic(`Unauthenticated /projects: HTTP 307 → /login; ${requests.length} local fixture GETs; no writes`);
  } finally {
    if (cms && cms.exitCode === null) {
      const exited = once(cms, "exit");
      cms.kill("SIGTERM");
      await exited;
    }
    fixture.closeAllConnections();
    await new Promise((resolve) => fixture.close(resolve));
  }
});
