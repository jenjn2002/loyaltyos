const fs = require("node:fs");
const path = require("node:path");

/** Production workspace packages contain dist/ rather than TypeScript sources. */
function prepareRuntimeExports(packagesRoot) {
  for (const name of fs.readdirSync(packagesRoot)) {
    const directory = path.join(packagesRoot, name);
    const manifest = path.join(directory, "package.json");
    if (!fs.existsSync(manifest)) continue;
    const pkg = JSON.parse(fs.readFileSync(manifest, "utf8"));
    if (!pkg.exports) continue;
    function rewrite(value, condition) {
      if (typeof value === "string") {
        let target = value;
        if (target.startsWith("./src/")) {
          target = target.replace(/^\.\/src\//, "./dist/");
          if (!target.endsWith(".d.ts")) target = target.replace(/\.ts$/, condition === "types" ? ".d.ts" : ".js");
        }
        if (target.startsWith("./") && !target.includes("*") && !fs.existsSync(path.resolve(directory, target))) {
          throw new Error(`Missing production export ${pkg.name}: ${target}`);
        }
        return target;
      }
      if (Array.isArray(value)) return value.map(item => rewrite(item, condition));
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewrite(item, key === "types" ? "types" : condition)]));
      return value;
    }
    pkg.exports = rewrite(pkg.exports);
    fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  }
}
module.exports = { prepareRuntimeExports };
if (require.main === module) prepareRuntimeExports(process.argv[2] ?? "/app/packages");
