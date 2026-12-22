import assert from "node:assert/strict";
import { test } from "node:test";
import { operationSafety } from "./safety.mjs";

test("operations are read-only, mutating or destructive by HTTP method", () => {
  const safetyByMethod = ["get", "post", "put", "patch", "delete"].map((method) => operationSafety(method, "some-operation"));

  assert.deepEqual(safetyByMethod, ["R", "M", "M", "M", "D"]);
});

test("a destructive override wins over the HTTP method", () => {
  const overriddenSafety = [operationSafety("get", "stop-charge"), operationSafety("post", "reboot-charge-point")];

  assert.deepEqual(overriddenSafety, ["D", "D"]);
});

test("token exchange operations are read-only", () => {
  const tokenExchangeSafety = [
    operationSafety("post", "get-access-token-with-client-credentials"),
    operationSafety("post", "get-access-token-with-refresh-token"),
  ];

  assert.deepEqual(tokenExchangeSafety, ["R", "R"]);
});

test("starting a charge is mutating", () => {
  assert.equal(operationSafety("post", "start-charge"), "M");
});

test("resets, transfers, blocks, refunds, power caps and outreach sends are destructive whatever their method", () => {
  const safety = [
    operationSafety("post", "reset-charge-point"),
    operationSafety("patch", "transfer-team-ownership"),
    operationSafety("post", "transfer-charge-key-to-user"),
    operationSafety("post", "block-user"),
    operationSafety("post", "post-shop-order-fail"),
    operationSafety("post", "create-tax-refund"),
    operationSafety("post", "send-outreach"),
    operationSafety("post", "post-payter-terminal-force-idle-screen"),
    operationSafety("patch", "set-team-home-charge-power-override"),
  ];

  assert.deepEqual(safety, ["D", "D", "D", "D", "D", "D", "D", "D", "D"]);
});
