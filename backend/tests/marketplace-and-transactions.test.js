// Automated verification tests for Marketplace and Transactions persistence & RBAC
const assert = require("assert");
const http = require("http");
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { app } = require("../server");
const { initDb, getDb, seedUsers } = require("../config/db");
const { hashPassword } = require("../middleware/auth");

let server;
let baseUrl;

function request(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = http.request(
      url,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(JSON.stringify(body && (body.projectId && body.quantityTCO2e!==undefined) ? {idempotencyKey:require("crypto").randomUUID(),...body} : body));
    req.end();
  });
}

async function runTests() {
  console.log("=== Starting EcoTrack Marketplace & Transactions Verification Tests ===");
  await initDb();
  const seedPassword = process.env.SEED_PASSWORD || "EcoTrackDemo!2026";
  await seedUsers([
    { id: "usr-admin-david", email: "admin@ecotrack.test", passwordHash: hashPassword(seedPassword), role: "ADMIN", companyId: null },
    { id: "usr-company-a", email: "companya@ecotrack.test", passwordHash: hashPassword(seedPassword), role: "COMPANY_USER", companyId: "company-a" },
    { id: "usr-company-b", email: "companyb@ecotrack.test", passwordHash: hashPassword(seedPassword), role: "COMPANY_USER", companyId: "company-b" },
  ]);

  const testPort = 59000 + Math.floor(Math.random() * 900);
  server = app.listen(testPort);
  baseUrl = `http://localhost:${testPort}`;
  console.log(`Test server running on ${baseUrl}`);

  let passed = 0;
  let failed = 0;
  let compAToken;
  let compBToken;
  let adminToken;
  let startingTxCount;
  let startingInventory;
  const createdTransactionIds = [];
  const testProjectId='market-test-'+Date.now();
  const dbFixture=await getDb();
  const beforePortfolio=(await dbFixture.query(`SELECT COALESCE(sum(r.quantity),0)::float8 AS retired FROM credit_retirements r JOIN transactions t ON t.id=r.transaction_id WHERE t.company_id='company-a'`)).rows[0].retired;
  await dbFixture.query(`INSERT INTO offset_projects(id,name,location,country,type,standard,description,price_per_tonne,available_tco2e,vintage,registry_ref,lifecycle_status,registry_url,certification_evidence,certification_reviewed_at) VALUES($1,'Marketplace test project','PH','PH','Renewable Energy','Gold Standard','Test-owned project',14.5,1000,'2024','TEST-REG','Active','https://registry.example/test','Isolated test evidence',now())`,[testProjectId]);

  try {
    // Authenticate Admin and Company Users
    const adminRes = await request("POST", "/api/auth/login", {}, { email: "admin@ecotrack.test", password: seedPassword });
    adminToken = adminRes.body.data.token;

    const compARes = await request("POST", "/api/auth/login", {}, { email: "companya@ecotrack.test", password: seedPassword });
    compAToken = compARes.body.data.token;

    const compBRes = await request("POST", "/api/auth/login", {}, { email: "companyb@ecotrack.test", password: seedPassword });
    compBToken = compBRes.body.data.token;

    // Record baseline transaction count & inventory before purchase test
    const txInitRes = await request("GET", "/api/transactions", { Authorization: `Bearer ${compAToken}` });
    startingTxCount = txInitRes.body.data.transactions.length;

    const projInitRes = await request("GET", `/api/marketplace/projects/${testProjectId}`);
    startingInventory = projInitRes.body.data.availableTCO2e;

    // Test 1: GET /api/marketplace/projects returns 6 demo projects
    {
      const res = await request("GET", "/api/marketplace/projects");
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.projects.length, (await dbFixture.query("SELECT count(*)::int AS count FROM offset_projects")).rows[0].count);
      assert.strictEqual(res.body.data.stats.verifiedProjectsCount, res.body.data.projects.length);
      assert(res.body.data.stats.availableCreditsTCO2e > 0);
      console.log(`[PASS] 1: Catalog returns PostgreSQL-backed projects (Count: ${res.body.data.projects.length}, Stats count: ${res.body.data.stats.verifiedProjectsCount})`);
      passed++;
    }

    // Test 2: Category filter
    {
      const res = await request("GET", "/api/marketplace/projects?category=Renewable%20Energy");
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.projects.length,(await dbFixture.query("SELECT count(*)::int AS count FROM offset_projects WHERE type='Renewable Energy'")).rows[0].count);
      assert(res.body.data.projects.some(p=>p.id===testProjectId));
      console.log("[PASS] 2: Category filtering works correctly");
      passed++;
    }

    // Test 3: Standard filter
    {
      const res = await request("GET", "/api/marketplace/projects?standard=Gold%20Standard");
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.projects.length,(await dbFixture.query("SELECT count(*)::int AS count FROM offset_projects WHERE standard='Gold Standard'")).rows[0].count);
      console.log("[PASS] 3: Certification standard filtering works correctly");
      passed++;
    }

    // Test 4: Single project details
    {
      const res = await request("GET", `/api/marketplace/projects/${testProjectId}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.data.name, "Marketplace test project");
      assert.strictEqual(res.body.data.vintage, "2024");
      assert.strictEqual(res.body.data.registryRef, "TEST-REG");
      console.log("[PASS] 4: Single project detail returns vintage and registryRef");
      passed++;
    }

    // Test 5: ADMIN MUST NOT PURCHASE (403 Forbidden)
    {
      const res = await request(
        "POST",
        "/api/marketplace/purchase",
        { Authorization: `Bearer ${adminToken}` },
        { projectId: testProjectId, quantityTCO2e: 100 }
      );
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.success, false);
      assert(res.body.error.includes("Admins are not permitted to purchase"));
      console.log(`[PASS] 5: Admin cannot purchase credits (Status: 403, Error: ${res.body.error})`);
      passed++;
    }

    // Test 6: Validation: Non-positive quantity rejected (422)
    {
      const res = await request(
        "POST",
        "/api/marketplace/purchase",
        { Authorization: `Bearer ${compAToken}` },
        { projectId: testProjectId, quantityTCO2e: 0 }
      );
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
      console.log("[PASS] 6: Zero quantity rejected with 422");
      passed++;
    }

    // Test 7: Company A purchases credits successfully
    let initialInventory;
    let purchasedTxId;
    {
      const projBefore = await request("GET", `/api/marketplace/projects/${testProjectId}`);
      initialInventory = projBefore.body.data.availableTCO2e;

      const res = await request(
        "POST",
        "/api/marketplace/purchase",
        { Authorization: `Bearer ${compAToken}` },
        { projectId: testProjectId, quantityTCO2e: 50 }
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.order.quantityTCO2e, 50);
      assert.strictEqual(res.body.data.order.pricePerTonne, 14.5);
      assert.strictEqual(res.body.data.order.subtotal, 725);
      assert.strictEqual(res.body.data.order.serviceFee, 14.5);
      assert.strictEqual(res.body.data.order.total, 739.5);
      purchasedTxId = res.body.data?.transaction?.id || res.body.data?.order?.id;
      assert(purchasedTxId, "Expected a transaction ID from purchase response");
      if (!createdTransactionIds.includes(purchasedTxId)) {
        createdTransactionIds.push(purchasedTxId);
      }

      // Verify PostgreSQL decremented inventory
      const projAfter = await request("GET", `/api/marketplace/projects/${testProjectId}`);
      assert.strictEqual(projAfter.body.data.availableTCO2e, initialInventory - 50);
      console.log(`[PASS] 7: Company A purchased credits; inventory decremented from ${initialInventory} to ${projAfter.body.data.availableTCO2e}`);
      passed++;
    }

    // Test 8: Exceeding available inventory rejected (422)
    {
      const res = await request(
        "POST",
        "/api/marketplace/purchase",
        { Authorization: `Bearer ${compAToken}` },
        { projectId: testProjectId, quantityTCO2e: initialInventory + 1000 }
      );
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
      assert(res.body.error.includes("exceeds available inventory"));
      console.log("[PASS] 8: Over-purchase correctly rejected with 422");
      passed++;
    }

    // Test 9: Transactions tenant isolation
    {
      // Company A sees their purchase (never collect pre-existing company transactions for cleanup)
      const resA = await request("GET", "/api/transactions", { Authorization: `Bearer ${compAToken}` });
      assert.strictEqual(resA.status, 200);
      assert(resA.body.data.transactions.length >= 1);
      const hasPurchasedTxn = resA.body.data.transactions.some((t) => t.id === purchasedTxId && t.project === "Marketplace test project");
      assert(hasPurchasedTxn);

      // Company B does NOT see Company A's transaction
      const resB = await request("GET", "/api/transactions", { Authorization: `Bearer ${compBToken}` });
      assert.strictEqual(resB.status, 200);
      const bHasPurchasedTxn = resB.body.data.transactions.some((t) => t.id === purchasedTxId);
      assert.strictEqual(bHasPurchasedTxn, false);

      // Company A cannot request company-b transactions (403)
      const resCross = await request("GET", "/api/transactions?companyId=company-b", { Authorization: `Bearer ${compAToken}` });
      assert.strictEqual(resCross.status, 403);

      // Company B cannot request company-a transactions (403)
      const resCrossB = await request("GET", "/api/transactions?companyId=company-a", { Authorization: `Bearer ${compBToken}` });
      assert.strictEqual(resCrossB.status, 403);

      // Admin CAN view Company A transactions
      const resAdmin = await request("GET", "/api/transactions?companyId=company-a", { Authorization: `Bearer ${adminToken}` });
      assert.strictEqual(resAdmin.status, 200);
      assert(resAdmin.body.data.transactions.some((t) => t.id === purchasedTxId));

      console.log("[PASS] 9: Transactions tenant isolation and Admin company viewing verified");
      passed++;
    }

    // Test 10: Portfolio endpoint & tenant isolation
    {
      const res = await request("GET", "/api/marketplace/portfolio", { Authorization: `Bearer ${compAToken}` });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert(res.body.data.totalCreditsPurchased >= 50);
      assert.strictEqual(res.body.data.totalCreditsRetired,beforePortfolio);
      assert(res.body.data.totalInvested >= 739.5);
      assert(res.body.data.transactionCount >= 1);
      assert(res.body.data.projectsSupportedCount >= 1);

      // Cross-tenant portfolio access denied (403)
      const crossPortA = await request("GET", "/api/marketplace/portfolio?companyId=company-b", { Authorization: `Bearer ${compAToken}` });
      assert.strictEqual(crossPortA.status, 403);
      const crossPortB = await request("GET", "/api/marketplace/portfolio?companyId=company-a", { Authorization: `Bearer ${compBToken}` });
      assert.strictEqual(crossPortB.status, 403);

      // Admin portfolio requires companyId (400 without, 200 with)
      const adminPortMissing = await request("GET", "/api/marketplace/portfolio", { Authorization: `Bearer ${adminToken}` });
      assert.strictEqual(adminPortMissing.status, 400);
      const adminPortValid = await request("GET", "/api/marketplace/portfolio?companyId=company-a", { Authorization: `Bearer ${adminToken}` });
      assert.strictEqual(adminPortValid.status, 200);

      console.log(`[PASS] 10: Portfolio returns real aggregates and enforces tenant isolation (Credits: ${res.body.data.totalCreditsRetired}, Invested: $${res.body.data.totalInvested})`);
      passed++;
    }

    // Test 11: Marketplace missing projectId and unknown project validation
    {
      const missingProjRes = await request(
        "POST",
        "/api/marketplace/purchase",
        { Authorization: `Bearer ${compAToken}` },
        { quantityTCO2e: 10 }
      );
      assert.strictEqual(missingProjRes.status, 400);

      const unknownProjDetail = await request("GET", "/api/marketplace/projects/proj-nonexistent-999");
      assert.strictEqual(unknownProjDetail.status, 404);

      console.log("[PASS] 11: Missing projectId (400) and unknown project detail (404) validated");
      passed++;
    }

  } catch (err) {
    console.error("Test error:", err);
    failed++;
  } finally {
    // ==========================================
    // TEARDOWN & ANTI-POLLUTION ASSERTIONS
    // ==========================================
    try {
      const db = await getDb();
      if (createdTransactionIds.length > 0) {
        await db.query("DELETE FROM transactions WHERE id = ANY($1)", [createdTransactionIds]);
      }
      if (startingInventory !== undefined) {
        await db.query("UPDATE offset_projects SET available_tco2e = $1 WHERE id = $2", [startingInventory,testProjectId]);
      }

      // Assert transaction count returned to starting baseline
      if (compAToken && startingTxCount !== undefined) {
        const finalTxRes = await request("GET", "/api/transactions", { Authorization: `Bearer ${compAToken}` });
        const finalTxCount = finalTxRes.body.data.transactions.length;
        assert.strictEqual(
          finalTxCount,
          startingTxCount,
          `Pollution failure: transaction count was ${startingTxCount}, but remained ${finalTxCount} after cleanup`
        );
      }

      // Assert project inventory returned exactly to starting baseline
      if (startingInventory !== undefined) {
        const projFinal = await request("GET", `/api/marketplace/projects/${testProjectId}`);
        assert.strictEqual(
          projFinal.body.data.availableTCO2e,
          startingInventory,
          `Pollution failure: inventory was ${startingInventory}, but remained ${projFinal.body.data.availableTCO2e} after cleanup`
        );
      }
      await dbFixture.query("DELETE FROM offset_projects WHERE id=$1",[testProjectId]);
      console.log("[CLEANUP] Marketplace & transactions test state cleanly restored (zero pollution verified).");
    } catch (cleanupErr) {
      console.error("[CLEANUP FAILURE] Anti-pollution assertion failed:", cleanupErr.message);
      failed++;
    }

    if (server) server.close();
    console.log(`\n=== Marketplace Test Summary: ${passed} passed, ${failed} failed ===`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
