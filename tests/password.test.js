import { test } from "node:test";
import assert from "node:assert/strict";
import { checkNewPassword } from "../js/logic.js";

test("nova senha: tamanho, confirmação e diferente da atual", () => {
  assert.match(checkNewPassword({ current: "abc123", next: "12345", confirm: "12345" }), /6 caracteres/);
  assert.match(checkNewPassword({ current: "abc123", next: "nova123", confirm: "nova124" }), /não são iguais/);
  assert.match(checkNewPassword({ current: "abc123", next: "abc123", confirm: "abc123" }), /diferente/);
  assert.match(checkNewPassword({ current: "", next: "nova123", confirm: "nova123", needCurrent: true }), /senha atual/);
  assert.equal(checkNewPassword({ current: "abc123", next: "nova123", confirm: "nova123", needCurrent: true }), null);
  // recuperação por e-mail: não pede a atual
  assert.equal(checkNewPassword({ next: "nova123", confirm: "nova123" }), null);
  assert.match(checkNewPassword({ next: "x".repeat(73), confirm: "x".repeat(73) }), /72/);
});
