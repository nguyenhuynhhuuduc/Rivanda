const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("account layout does not collapse a protected child return path", () => {
  const layout = read("src/app/(light)/account/layout.tsx");
  const securityPage = read("src/app/(light)/account/security/page.tsx");

  assert.match(layout, /getCurrentUser/);
  assert.doesNotMatch(layout, /requireUser\(/);
  assert.match(layout, /if \(!user\) return children/);
  assert.match(securityPage, /requireUser\(["']\/account\/security["']\)/);
});
