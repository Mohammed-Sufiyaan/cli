import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateReport } from "../src/report.js";

test("generateReport includes error counts in the HTML summary", () => {
  const outputDir = mkdtempSync(join(tmpdir(), "review-commits-report-test-"));

  try {
    const reportPath = generateReport(
      [
        {
          hash: "abc1234",
          author: "Dev",
          message: "feat: add parser",
          rating: "error",
          explanation: "Failed to review: invalid response",
        },
      ],
      "/repo/path",
      outputDir
    );

    const html = readFileSync(reportPath, "utf-8");

    assert.match(html, />Error</);
    assert.match(html, />1<\/div>/);
    assert.match(html, /⚠️ ERROR/);
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});
