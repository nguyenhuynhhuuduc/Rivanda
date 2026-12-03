// Runs the same SMTP implementation used by src/lib/mail.ts without sending mail.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function loadMailModule() {
  const sourcePath = path.resolve(__dirname, "..", "src", "lib", "mail.ts");
  const source = fs.readFileSync(sourcePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: sourcePath,
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, {
    Buffer,
    console: { error() {} },
    exports: module.exports,
    module,
    process,
    require,
  }, { filename: sourcePath });
  return module.exports;
}

(async () => {
  try {
    const { verifySmtpConnection } = loadMailModule();
    const result = await verifySmtpConnection();
    if (result.ok) {
      process.stdout.write("SMTP_VERIFY=PASS CODE=OK\n");
      return;
    }
    process.stdout.write(`SMTP_VERIFY=FAIL CODE=${result.code}\n`);
    process.exitCode = 1;
  } catch {
    process.stdout.write("SMTP_VERIFY=FAIL CODE=RUNTIME\n");
    process.exitCode = 1;
  }
})();
