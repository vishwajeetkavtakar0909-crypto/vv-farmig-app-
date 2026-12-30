import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Database from "better-sqlite3";
import { io as ioClient } from "socket.io-client";

const BASE = process.env.TEST_BASE_URL || "http://localhost:3000";
const ADMIN_SECRET = process.env.ADMIN_SECRET || "";

async function jsonReq(urlPath: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

function makePhone(suffix: string) {
  return `90000${suffix}`;
}

async function registerUser(name: string, suffix: string) {
  const phone = makePhone(suffix);
  const { res, body } = await jsonReq("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name,
      phone,
      password: "TestPassword!123",
      role: "Farmer",
      district: "Pune",
      sub_district: "Haveli",
    }),
  });
  assert.equal(res.status, 201, `register ${name} failed: ${JSON.stringify(body)}`);
  return { user: body.user, token: body.token as string };
}

async function waitForChatError(socket: any, timeoutMs = 3000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for chat_error")), timeoutMs);
    socket.once("chat_error", (err: any) => {
      clearTimeout(timer);
      resolve(err);
    });
  });
}

async function waitForEvent(socket: any, event: string, timeoutMs = 3000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data: any) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function main() {
  const db = new Database("farmlink.db");
  const stamp = String(Date.now()).slice(-5);
  let userA: any, userB: any, userC: any;

  try {
    console.log("Running VV Farming security test suite against", BASE);

    // 4. .gitignore check
    const gitignore = fs.readFileSync(".gitignore", "utf8");
    for (const f of ["farmlink.db", "farmlink.db-wal", "farmlink.db-shm"]) {
      assert.ok(gitignore.includes(f), `.gitignore missing ${f}`);
    }
    console.log("[PASS] 4. .gitignore ignores farmlink.db, -wal, and -shm");

    // 5. Production fail-fast check without SESSION_SECRET / DATA_ENCRYPTION_KEY when REQUIRE_EXPLICIT_SECRETS=true
    const prodCheck = spawnSync("npx", ["tsx", "server.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "production",
        REQUIRE_EXPLICIT_SECRETS: "true",
        SESSION_SECRET: "",
        DATA_ENCRYPTION_KEY: "",
      },
      encoding: "utf8",
      timeout: 8000,
    });
    assert.notEqual(prodCheck.status, 0, "Expected server to exit non-zero in production strict mode without secrets");
    assert.match(
      `${prodCheck.stderr}${prodCheck.stdout}`,
      /SESSION_SECRET|DATA_ENCRYPTION_KEY/,
      "Expected fatal secret error message"
    );
    console.log("[PASS] 5. Production strict mode stops when SESSION_SECRET or DATA_ENCRYPTION_KEY is missing");

    // 6a. Content-Security-Policy header check
    const cfgRes = await fetch(`${BASE}/api/config`);
    const csp = cfgRes.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("default-src 'self'"), `Missing CSP header: ${csp}`);
    assert.ok(csp.includes("object-src 'none'"), `Weak CSP header: ${csp}`);
    console.log("[PASS] 6a. Content-Security-Policy header is present");

    // Register 3 isolated test users
    userA = await registerUser("SecSellerA", stamp);
    userB = await registerUser("SecBuyerB", String((Number(stamp) + 1) % 100000).padStart(5, "0"));
    userC = await registerUser("SecIntruderC", String((Number(stamp) + 2) % 100000).padStart(5, "0"));

    // 2. Default verified must be 0
    assert.equal(userA.user.is_verified, 0, "New user must not default to verified");
    const mktInitial = await jsonReq("/api/marketplace");
    for (const it of mktInitial.body) {
      if (!it.owner_id) {
        assert.equal(Number(it.is_verified), 0, `Unowned listing ${it.id} must not default to verified`);
      }
    }
    const appSrc = fs.readFileSync("src/App.tsx", "utf8");
    assert.ok(!appSrc.includes("is_verified ?? 1"), "Frontend must not default is_verified to 1");
    console.log("[PASS] 2. No default Verified badges on backend or frontend");

    // 1. /api/profile/:id/verify rejects Aadhaar, sets Pending, requires admin approval
    const aadhaarType = await jsonReq(
      `/api/profile/${userA.user.id}/verify`,
      { method: "POST", body: JSON.stringify({ doc_type: "Aadhaar Card", doc_number: "123456789012" }) },
      userA.token
    );
    assert.equal(aadhaarType.res.status, 400, "Aadhaar must be rejected");

    const twelveDigits = await jsonReq(
      `/api/profile/${userA.user.id}/verify`,
      { method: "POST", body: JSON.stringify({ doc_type: "7/12 Land Record", doc_number: "999988887777" }) },
      userA.token
    );
    assert.equal(twelveDigits.res.status, 400, "12-digit Aadhaar-like number must be rejected");

    const verifyReq = await jsonReq(
      `/api/profile/${userA.user.id}/verify`,
      { method: "POST", body: JSON.stringify({ doc_type: "7/12 Land Record", doc_number: "GAT-142/B" }) },
      userA.token
    );
    assert.equal(verifyReq.res.status, 200);
    assert.equal(verifyReq.body.status, "pending");
    assert.equal(verifyReq.body.user.is_verified, 0, "Submitting text must NOT auto-verify user");

    // Non-admin cannot approve
    const nonAdminApprove = await jsonReq(
      `/api/admin/verifications/${userA.user.id}`,
      { method: "POST", body: JSON.stringify({ decision: "approve" }) },
      userA.token
    );
    assert.equal(nonAdminApprove.res.status, 403, "Regular user must not approve verifications");

    // Promote userB temporarily to admin directly in DB (or use ADMIN_SECRET if provided) to test admin approval
    db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(userB.user.id);
    const adminApprove = await jsonReq(
      `/api/admin/verifications/${userA.user.id}`,
      { method: "POST", body: JSON.stringify({ decision: "approve" }) },
      userB.token
    );
    assert.equal(adminApprove.res.status, 200);
    assert.equal(adminApprove.body.user.is_verified, 1, "Admin approval must verify user");
    db.prepare("UPDATE users SET is_admin = 0 WHERE id = ?").run(userB.user.id);
    console.log("[PASS] 1. Verification rejects Aadhaar, sets Pending, and requires Admin approval");

    // 6b. Input validation + Ownership checks on every write
    const badImg = await jsonReq(
      "/api/marketplace",
      { method: "POST", body: JSON.stringify({ name: "Bad", price: "100", quantity: "1", img: "javascript:alert(1)" }) },
      userA.token
    );
    assert.equal(badImg.res.status, 400, "javascript: image URL must be rejected");

    const listingRes = await jsonReq(
      "/api/marketplace",
      { method: "POST", body: JSON.stringify({ name: "SecTest Wheat", price: "₹2000", quantity: "10 q" }) },
      userA.token
    );
    assert.equal(listingRes.res.status, 201);
    const listingId = listingRes.body.id;

    const hijackEdit = await jsonReq(
      `/api/marketplace/${listingId}`,
      { method: "PUT", body: JSON.stringify({ price: "₹1" }) },
      userC.token
    );
    assert.equal(hijackEdit.res.status, 403, "Intruder must not edit another user's listing");

    const hijackDel = await jsonReq(`/api/marketplace/${listingId}`, { method: "DELETE" }, userC.token);
    assert.equal(hijackDel.res.status, 403, "Intruder must not delete another user's listing");

    const machineRes = await jsonReq(
      "/api/machines",
      { method: "POST", body: JSON.stringify({ name: "SecTest Tractor", type: "Tractor" }) },
      userA.token
    );
    assert.equal(machineRes.res.status, 201);
    const machineId = machineRes.body.id;

    const hijackMachineDel = await jsonReq(`/api/machines/${machineId}`, { method: "DELETE" }, userC.token);
    assert.equal(hijackMachineDel.res.status, 403, "Intruder must not delete another user's machine");

    const hijackProfile = await jsonReq(
      `/api/profile/${userA.user.id}`,
      { method: "PUT", body: JSON.stringify({ name: "Hacked" }) },
      userC.token
    );
    assert.equal(hijackProfile.res.status, 403, "Intruder must not edit another user's profile");
    console.log("[PASS] 6b. Input validation & ownership checks enforced on writes");

    // 3. Socket.IO buyer/seller pair-only chat rooms
    const sockB = ioClient(BASE, { auth: { token: userB.token }, transports: ["websocket"] });
    const sockC = ioClient(BASE, { auth: { token: userC.token }, transports: ["websocket"] });
    await Promise.all([waitForEvent(sockB, "connect"), waitForEvent(sockC, "connect")]);

    sockB.emit("join_chat", { itemId: listingId });
    await waitForEvent(sockB, "joined_chat");
    const secretMsg = `PRIVATE-PAIR-${stamp}`;
    sockB.emit("send_message", { itemId: listingId, message: secretMsg });
    await waitForEvent(sockB, "receive_message");

    // Intruder C tries to join B's pair room -> rejected
    const errPromise = waitForChatError(sockC);
    sockC.emit("join_chat", { itemId: listingId, buyerId: userB.user.id });
    await errPromise;

    // Intruder C joins own room -> must NOT see B's message
    const prevPromise = waitForEvent(sockC, "previous_messages");
    sockC.emit("join_chat", { itemId: listingId });
    const cMsgs = await prevPromise;
    assert.equal(cMsgs.filter((m: any) => m.message === secretMsg).length, 0, "Intruder must not read buyer B's chat");

    // Only seller A can list threads
    const intruderThreads = await jsonReq(`/api/chats/${listingId}/threads`, {}, userC.token);
    assert.equal(intruderThreads.res.status, 403, "Intruder must not view seller threads");
    const sellerThreads = await jsonReq(`/api/chats/${listingId}/threads`, {}, userA.token);
    assert.equal(sellerThreads.res.status, 200);
    assert.ok(sellerThreads.body.threads.some((t: any) => t.buyer_id === userB.user.id), "Seller must see Buyer B thread");

    sockB.disconnect();
    sockC.disconnect();
    console.log("[PASS] 3. Socket.IO chat rooms are isolated per buyer/seller pair");

    // 7. Report listing, Block user, and Delete my account
    const reportRes = await jsonReq(
      "/api/reports",
      { method: "POST", body: JSON.stringify({ target_type: "marketplace", target_id: listingId, reason: "Scam or fraud" }) },
      userB.token
    );
    assert.equal(reportRes.res.status, 201);

    const blockRes = await jsonReq(
      "/api/blocks",
      { method: "POST", body: JSON.stringify({ blocked_id: userA.user.id }) },
      userB.token
    );
    assert.equal(blockRes.res.status, 201);

    const marketAfterBlock = await jsonReq("/api/marketplace", {}, userB.token);
    assert.equal(
      marketAfterBlock.body.some((x: any) => x.id === listingId),
      false,
      "Blocked user's listing must be hidden"
    );

    // Delete account requires confirm: 'DELETE'
    const badDelete = await jsonReq(`/api/profile/${userA.user.id}`, { method: "DELETE", body: JSON.stringify({ confirm: "NO" }) }, userA.token);
    assert.equal(badDelete.res.status, 400);

    const delA = await jsonReq(`/api/profile/${userA.user.id}`, { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) }, userA.token);
    assert.equal(delA.res.status, 200);
    const delB = await jsonReq(`/api/profile/${userB.user.id}`, { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) }, userB.token);
    assert.equal(delB.res.status, 200);
    const delC = await jsonReq(`/api/profile/${userC.user.id}`, { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) }, userC.token);
    assert.equal(delC.res.status, 200);

    // Deleted user session must be invalid
    const meAfterDel = await jsonReq("/api/auth/me", {}, userA.token);
    assert.equal(meAfterDel.res.status, 401);
    console.log("[PASS] 7. Report listing, Block user, and Delete my account all verified");

    // 8. Gemini key server-only check
    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else if (/\.(ts|tsx|js|mjs|css|html)$/.test(entry.name)) out.push(full);
      }
      return out;
    };
    for (const file of [...walk("src"), ...walk("dist/assets")]) {
      const content = fs.readFileSync(file, "utf8");
      assert.ok(!content.includes("GEMINI_API_KEY"), `GEMINI_API_KEY leaked into client file ${file}`);
      assert.ok(!content.includes("@google/genai"), `@google/genai leaked into client file ${file}`);
    }
    console.log("[PASS] 8. GEMINI_API_KEY and @google/genai stay strictly on the server");

    console.log("\nALL SECURITY TESTS PASSED!");
  } finally {
    // Cleanup any leftover test users in case of mid-test assertion failure
    for (const u of [userA, userB, userC]) {
      if (!u?.user?.id) continue;
      const uid = u.user.id;
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM marketplace_items WHERE owner_id = ?").run(uid);
      db.prepare("DELETE FROM machines WHERE owner_id = ?").run(uid);
      db.prepare("DELETE FROM blocked_users WHERE blocker_id = ? OR blocked_id = ?").run(uid, uid);
      db.prepare("DELETE FROM reports WHERE reporter_id = ?").run(uid);
      db.prepare("DELETE FROM chat_messages WHERE sender_id = ? OR buyer_id = ? OR seller_id = ?").run(uid, uid, uid);
      db.prepare("DELETE FROM audit_logs WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM users WHERE id = ?").run(uid);
    }
    db.close();
  }
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
