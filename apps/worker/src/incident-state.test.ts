import assert from "node:assert/strict";
import { test } from "node:test";
import type { CheckAction } from "./incident-state";
import { nextSslExpiresAt, nextState, sslAlertDecision } from "./incident-state";

type State = Parameters<typeof nextState>[0];

// Feeds outcomes through the state machine like successive checks, collecting the actions.
function run(start: State, outcomes: ("up" | "down")[]) {
  let state = start;
  const actions: CheckAction[] = [];

  for (const outcome of outcomes) {
    const next = nextState(state, outcome);

    actions.push(next.action);
    state = { ...state, status: next.status, consecutiveFailures: next.consecutiveFailures };
  }

  return { state, actions };
}

const UP: State = { status: "up", consecutiveFailures: 0, retryCount: 2 };

void test("a blip retries and then recovers without an incident (flap)", () => {
  const { state, actions } = run(UP, ["down", "down", "up"]);

  assert.deepEqual(actions, ["retry", "retry", "none"]);
  assert.deepEqual(state, UP);
});

void test("retry_count + 1 failures in a row confirm downtime and open one incident", () => {
  const { state, actions } = run(UP, ["down", "down", "down", "down", "down"]);

  assert.deepEqual(actions, ["retry", "retry", "open_incident", "none", "none"]);
  assert.equal(state.status, "down");
  assert.equal(actions.filter((action) => action === "open_incident").length, 1);
});

void test("the first success after downtime resolves the incident", () => {
  const { state, actions } = run({ ...UP, status: "down", consecutiveFailures: 7 }, ["up", "up"]);

  assert.deepEqual(actions, ["resolve_incident", "none"]);
  assert.deepEqual(state, UP);
});

void test("retry_count 0 opens on the first failure", () => {
  assert.equal(nextState({ ...UP, retryCount: 0 }, "down").action, "open_incident");
});

void test("a new or resumed (pending) monitor confirms too, and its first success resolves any leftover incident", () => {
  const pending: State = { status: "pending", consecutiveFailures: 0, retryCount: 1 };

  assert.deepEqual(run(pending, ["down", "down"]).actions, ["retry", "open_incident"]);
  assert.equal(nextState(pending, "down").status, "pending");
  assert.equal(nextState(pending, "up").action, "resolve_incident");
});

void test("SSL: each threshold warns once per certificate, tightest first", () => {
  const thresholds = [14, 7];
  let lastAlerted: number | null = null;
  const alerts: (number | null)[] = [];

  for (const daysLeft of [30, 15, 14, 13, 8, 7, 6, 1, 0]) {
    const decision = sslAlertDecision(thresholds, lastAlerted, daysLeft);

    alerts.push(decision.alertAt);
    lastAlerted = decision.lastAlerted;
  }

  assert.deepEqual(alerts, [null, null, 14, null, null, 7, null, null, null]);
});

void test("SSL: a renewed certificate resets the warnings", () => {
  assert.deepEqual(sslAlertDecision([14, 7], 7, 90), { alertAt: null, lastAlerted: null });
  // Renewed to a short-lived certificate that is already inside the 14-day window.
  assert.deepEqual(sslAlertDecision([14, 7], 7, 10), { alertAt: 14, lastAlerted: 14 });
});

void test("SSL: a first check already past several thresholds warns once, at the tightest", () => {
  assert.deepEqual(sslAlertDecision([30, 14, 7], null, 5), { alertAt: 7, lastAlerted: 7 });
  assert.deepEqual(sslAlertDecision([30, 14, 7], 7, 5), { alertAt: null, lastAlerted: 7 });
});

void test("the stored certificate date follows checks, and survives failed handshakes only on https", () => {
  const stored = new Date("2027-01-01T00:00:00Z");
  const renewed = new Date("2027-04-01T00:00:00Z");

  assert.equal(nextSslExpiresAt("https://example.com", renewed, stored), renewed);
  // An expired certificate fails the handshake: the old date is what says it expired.
  assert.equal(nextSslExpiresAt("https://example.com", null, stored), stored);
  assert.equal(nextSslExpiresAt("http://example.com", null, stored), null);
  assert.equal(nextSslExpiresAt("example.com:443", null, stored), null);
});
