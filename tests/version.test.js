// Garante que todos os arquivos do app são pedidos com a MESMA versão (?v=),
// para o navegador nunca misturar um arquivo novo com outro antigo guardado no cache.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const jsFiles = readdirSync(new URL("../js/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => "js/" + f);

test("index.html, imports e service worker usam a mesma versão", () => {
  const versions = new Set();
  const index = read("index.html");
  for (const ref of ["style.css", "js/app.js"]) {
    const m = index.match(new RegExp(ref.replace(".", "\\.") + "\\?v=(\\w+)"));
    assert.ok(m, `index.html deve pedir ${ref}?v=...`);
    versions.add(m[1]);
  }
  for (const f of jsFiles) {
    for (const m of read(f).matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) {
      const v = m[1].match(/\?v=(\w+)$/);
      assert.ok(v, `${f}: import ${m[1]} sem ?v=`);
      versions.add(v[1]);
    }
  }
  const sw = read("sw.js");
  const swv = sw.match(/const VERSION = "(\w+)"/);
  assert.ok(swv, "sw.js deve ter const VERSION");
  versions.add(swv[1]);
  assert.equal(versions.size, 1, `versões diferentes: ${[...versions].join(", ")}`);
});
