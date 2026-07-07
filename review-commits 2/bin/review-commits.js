#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { resolve } from "path";
import { getLocalCommits, getRemoteCommits } from "../src/git.js";
import { reviewAllCommits } from "../src/reviewer.js";
import { generateReport, startServer } from "../src/report.js";

const program = new Command();

program
  .name("review-commits")
  .description("Review git commit messages using AI")
  .version("1.0.0")
  .option("--url <url>", "Remote git repository URL to review")
  .option("-n, --count <number>", "Number of recent commits to review", "20")
  .parse(process.argv);

const options = program.opts();

async function main() {
  console.log(
    chalk.bold.cyan("\n🔍 Commit Message Reviewer\n")
  );

  // ── Step 1: Check for API key ──────────────────────────────────
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error(
      chalk.red("✖ Missing OPENROUTER_API_KEY environment variable.\n")
    );
    console.error(
      chalk.gray(
        "  Get a free key at https://openrouter.ai/keys\n" +
        "  Then run:  export OPENROUTER_API_KEY=your_key_here\n"
      )
    );
    process.exit(1);
  }

  const count = parseInt(options.count, 10) || 20;
  const repoSource = options.url || process.cwd();

  // ── Step 2: Fetch commits ──────────────────────────────────────
  let commits;
  const spinner = ora();

  if (options.url) {
    spinner.start(chalk.blue(`Cloning remote repository: ${options.url}`));
    try {
      commits = await getRemoteCommits(options.url, count);
      spinner.succeed(chalk.green(`Cloned and fetched ${commits.length} commits`));
    } catch (err) {
      spinner.fail(chalk.red(`Failed to clone repository: ${err.message}`));
      process.exit(1);
    }
  } else {
    const localPath = resolve(process.cwd());
    spinner.start(chalk.blue(`Reading local repository: ${localPath}`));
    try {
      commits = await getLocalCommits(localPath, count);
      spinner.succeed(chalk.green(`Found ${commits.length} commits`));
    } catch (err) {
      spinner.fail(chalk.red(`Failed to read repository: ${err.message}`));
      process.exit(1);
    }
  }

  if (commits.length === 0) {
    console.log(chalk.yellow("\nNo commits found. Nothing to review."));
    process.exit(0);
  }

  // ── Step 3: Review each commit ─────────────────────────────────
  console.log(chalk.cyan(`\nReviewing ${commits.length} commit(s)...\n`));

  const ratingStyles = {
    excellent: chalk.bold.green,
    good: chalk.bold.yellow,
    bad: chalk.bold.red,
    error: chalk.bold.gray,
  };

  const ratingEmoji = {
    excellent: "✅",
    good: "🟡",
    bad: "🔴",
    error: "⚠️",
  };

  const results = await reviewAllCommits(commits, apiKey, (entry, index, total) => {
    const style = ratingStyles[entry.rating] || chalk.white;
    const emoji = ratingEmoji[entry.rating] || "❓";

    console.log(
      chalk.gray(`[${index + 1}/${total}]`) +
      " " +
      chalk.white.bold(entry.hash) +
      " " +
      emoji +
      " " +
      style(entry.rating.toUpperCase())
    );
    console.log(chalk.gray(`     Message:     "${entry.message}"`));
    console.log(chalk.gray(`     Explanation: ${entry.explanation}`));
    console.log();
  });

  // ── Step 4: Summary ────────────────────────────────────────────
  const summary = {
    excellent: results.filter((r) => r.rating === "excellent").length,
    good: results.filter((r) => r.rating === "good").length,
    bad: results.filter((r) => r.rating === "bad").length,
    error: results.filter((r) => r.rating === "error").length,
  };

  console.log(chalk.cyan("─".repeat(50)));
  console.log(chalk.bold("\n📊 Summary:\n"));
  console.log(chalk.green(`   ✅ Excellent: ${summary.excellent}`));
  console.log(chalk.yellow(`   🟡 Good:      ${summary.good}`));
  console.log(chalk.red(`   🔴 Bad:       ${summary.bad}`));
  console.log(chalk.gray(`   ⚠️ Error:     ${summary.error}`));
  console.log();

  // ── Step 5: Generate report & start server ─────────────────────
  const reportPath = generateReport(results, repoSource, process.cwd());
  console.log(chalk.green(`📄 Report saved to: ${reportPath}`));

  const PORT = 3546;
  startServer(reportPath, PORT);
  console.log(
    chalk.bold.cyan(`\n🌐 Report server running at: http://localhost:${PORT}`)
  );
  console.log(chalk.gray("   Press Ctrl+C to stop the server.\n"));
}

main().catch((err) => {
  console.error(chalk.red(`\nFatal error: ${err.message}\n`));
  process.exit(1);
});
