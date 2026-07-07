import { writeFileSync } from "fs";
import { join } from "path";
import { createServer } from "http";
import { readFileSync } from "fs";

/**
 * Generate the HTML report string.
 */
function generateHTML(results, repoSource) {
  const now = new Date().toLocaleString();

  const summary = {
    total: results.length,
    excellent: results.filter((r) => r.rating === "excellent").length,
    good: results.filter((r) => r.rating === "good").length,
    bad: results.filter((r) => r.rating === "bad").length,
    error: results.filter((r) => r.rating === "error").length,
  };

  const ratingColors = {
    excellent: "#10b981",
    good: "#f59e0b",
    bad: "#ef4444",
    error: "#6b7280",
  };

  const ratingEmoji = {
    excellent: "✅",
    good: "🟡",
    bad: "🔴",
    error: "⚠️",
  };

  const commitRows = results
    .map(
      (r) => `
    <tr>
      <td><code>${r.hash}</code></td>
      <td>${escapeHtml(r.author)}</td>
      <td class="commit-msg">${escapeHtml(r.message)}</td>
      <td>
        <span class="badge" style="background:${ratingColors[r.rating]}">
          ${ratingEmoji[r.rating]} ${r.rating.toUpperCase()}
        </span>
      </td>
      <td class="explanation">${escapeHtml(r.explanation)}</td>
    </tr>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Commit Message Review Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0f172a;
      color: #e2e8f0;
      min-height: 100vh;
      padding: 2rem;
    }

    .container { max-width: 1200px; margin: 0 auto; }

    header {
      text-align: center;
      margin-bottom: 2.5rem;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid #334155;
    }

    header h1 {
      font-size: 2rem;
      color: #f8fafc;
      margin-bottom: 0.5rem;
    }

    header p { color: #94a3b8; font-size: 0.9rem; }

    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 1rem;
      margin-bottom: 2rem;
    }

    .summary-card {
      background: #1e293b;
      border-radius: 12px;
      padding: 1.25rem;
      text-align: center;
      border: 1px solid #334155;
    }

    .summary-card .number {
      font-size: 2.5rem;
      font-weight: 700;
      line-height: 1;
    }

    .summary-card .label {
      font-size: 0.85rem;
      color: #94a3b8;
      margin-top: 0.4rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background: #1e293b;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #334155;
    }

    thead { background: #334155; }

    th {
      padding: 0.9rem 1rem;
      text-align: left;
      font-weight: 600;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #94a3b8;
    }

    td {
      padding: 0.85rem 1rem;
      border-top: 1px solid #334155;
      font-size: 0.9rem;
      vertical-align: top;
    }

    tr:hover { background: #263348; }

    .commit-msg {
      max-width: 300px;
      word-break: break-word;
      font-family: 'SF Mono', 'Fira Code', monospace;
      font-size: 0.85rem;
    }

    .explanation {
      max-width: 300px;
      color: #94a3b8;
      font-size: 0.85rem;
    }

    .badge {
      display: inline-block;
      padding: 0.25rem 0.7rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      color: #fff;
      white-space: nowrap;
    }

    code {
      background: #334155;
      padding: 0.15rem 0.4rem;
      border-radius: 4px;
      font-size: 0.85rem;
    }

    footer {
      text-align: center;
      margin-top: 2rem;
      padding-top: 1rem;
      border-top: 1px solid #334155;
      color: #64748b;
      font-size: 0.8rem;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>📋 Commit Message Review</h1>
      <p>Repository: <strong>${escapeHtml(repoSource)}</strong></p>
      <p>Generated: ${now} &middot; ${summary.total} commits reviewed</p>
    </header>

    <div class="summary">
      <div class="summary-card">
        <div class="number" style="color:#f8fafc">${summary.total}</div>
        <div class="label">Total</div>
      </div>
      <div class="summary-card">
        <div class="number" style="color:${ratingColors.excellent}">${summary.excellent}</div>
        <div class="label">Excellent</div>
      </div>
      <div class="summary-card">
        <div class="number" style="color:${ratingColors.good}">${summary.good}</div>
        <div class="label">Good</div>
      </div>
      <div class="summary-card">
        <div class="number" style="color:${ratingColors.bad}">${summary.bad}</div>
        <div class="label">Bad</div>
      </div>
      <div class="summary-card">
        <div class="number" style="color:${ratingColors.error}">${summary.error}</div>
        <div class="label">Error</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Hash</th>
          <th>Author</th>
          <th>Commit Message</th>
          <th>Rating</th>
          <th>Explanation</th>
        </tr>
      </thead>
      <tbody>
        ${commitRows}
      </tbody>
    </table>

    <footer>
      Generated by <strong>review-commits</strong> &middot; Powered by OpenRouter
    </footer>
  </div>
</body>
</html>`;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Write report HTML to disk and start a local server.
 */
export function generateReport(results, repoSource, outputDir) {
  const html = generateHTML(results, repoSource);
  const outputPath = join(outputDir, "report.html");
  writeFileSync(outputPath, html, "utf-8");
  return outputPath;
}

/**
 * Start a simple HTTP server to serve the report.
 */
export function startServer(reportPath, port = 3546) {
  const server = createServer((req, res) => {
    try {
      const html = readFileSync(reportPath, "utf-8");
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(html);
    } catch {
      res.writeHead(500);
      res.end("Error loading report.");
    }
  });

  server.listen(port, () => {
    // Server started - logged by the caller
  });

  return server;
}
