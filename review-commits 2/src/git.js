import simpleGit from "simple-git";
import { mkdtempSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

/**
 * Get recent commit messages from a local git repository.
 * @param {string} repoPath - Path to the local git repo
 * @param {number} count - Number of recent commits to fetch
 * @returns {Promise<Array<{hash: string, date: string, message: string, author: string}>>}
 */
export async function getLocalCommits(repoPath, count = 20) {
  if (!existsSync(join(repoPath, ".git"))) {
    throw new Error(`"${repoPath}" is not a git repository (no .git directory found).`);
  }

  const git = simpleGit(repoPath);
  const log = await git.log({ maxCount: count });

  return log.all.map((entry) => ({
    hash: entry.hash.slice(0, 7),
    date: entry.date,
    message: entry.message,
    author: entry.author_name,
  }));
}

/**
 * Clone a remote repository to a temp directory and get its recent commits.
 * @param {string} url - Remote repository URL
 * @param {number} count - Number of recent commits to fetch
 * @returns {Promise<Array<{hash: string, date: string, message: string, author: string}>>}
 */
export async function getRemoteCommits(url, count = 20) {
  const tempDir = mkdtempSync(join(tmpdir(), "review-commits-"));
  const git = simpleGit();

  // Shallow clone to save time and bandwidth
  await git.clone(url, tempDir, ["--depth", String(count)]);

  return getLocalCommits(tempDir, count);
}
