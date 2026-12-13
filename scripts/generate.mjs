import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

function digest(dir) {
  const hash = createHash("sha256");
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(dir.length + 1))
    .sort()) {
    hash
      .update(entry)
      .update("\0")
      .update(readFileSync(join(dir, entry)));
  }
  return hash.digest("hex");
}

const dir = mkdtempSync(join(process.cwd(), ".generate-"));
const check = process.argv.includes("--check");
const manifest = "api/generated.sha256";
try {
  execFileSync(
    "tsp",
    [
      "compile",
      "api/main.tsp",
      "--emit",
      "@typespec/openapi3",
      "--option",
      "@typespec/openapi3.emitter-output-dir=" + dir,
      "--option",
      "@typespec/openapi3.file-type=json",
    ],
    { stdio: "inherit" },
  );
  execFileSync("openapi-ts", ["-i", join(dir, "openapi.json"), "-o", join(dir, "sdk")], {
    stdio: "inherit",
  });
  const sum = digest(dir);
  if (check) {
    if (
      sum !== readFileSync(manifest, "utf8").trim() ||
      (existsSync("generated") && sum !== digest("generated"))
    ) {
      throw new Error(
        "OpenAPI или SDK устарели. Запустите npm run generate и проверьте api/generated.sha256.",
      );
    }
  } else {
    writeFileSync(manifest, sum + "\n");
    rmSync("generated", { recursive: true, force: true });
  }
  if (!existsSync("generated")) renameSync(dir, "generated");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
