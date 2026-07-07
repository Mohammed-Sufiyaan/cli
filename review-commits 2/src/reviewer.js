const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b:free";
const VALID_RATINGS = ["excellent", "good", "bad"];
const DEFAULT_REQUEST_TIMEOUT_MS = 10000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTransientError(message, cause) {
  const error = new Error(message);
  error.transient = true;
  if (cause) {
    error.cause = cause;
  }
  return error;
}

function isTransientStatus(status) {
  return status === 429 || status >= 500;
}

async function fetchReviewCompletion(commitMessage, apiKey, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: systemPromptForReview() },
          { role: "user", content: `Review this commit message:\n\n"${commitMessage}"` },
        ],
        temperature: 0.3,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      const message = `OpenRouter API error (${response.status}): ${errorBody}`;
      if (isTransientStatus(response.status)) {
        throw createTransientError(message);
      }
      const error = new Error(message);
      error.requestFailure = true;
      throw error;
    }

    return response;
  } catch (err) {
    if (err.name === "AbortError") {
      throw createTransientError(`OpenRouter request timed out after ${timeoutMs}ms`, err);
    }

    if (err.transient || err.requestFailure) {
      throw err;
    }

    throw createTransientError(`OpenRouter request failed: ${err.message}`, err);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestReviewCompletion(commitMessage, apiKey, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fetchReviewCompletion(commitMessage, apiKey, timeoutMs);
    } catch (err) {
      lastError = err;

      if (!err.transient || attempt === maxRetries) {
        throw err;
      }

      await sleep(retryDelayMs);
    }
  }

  throw lastError;
}

function systemPromptForReview() {
  return `You are a git commit message reviewer. You will be given a commit message and must rate its quality.

Rules for rating:
- "excellent": Clear, descriptive, follows conventional commit format (e.g. "feat:", "fix:", "chore:"), explains WHAT changed and WHY. Good length — not too short, not too long.
- "good": Reasonably descriptive, gives a general idea of the change, but could be more specific or doesn't follow best practices perfectly.
- "bad": Vague, meaningless, too short (e.g. "fix", "update", "wip", "asdf"), or doesn't describe the actual change at all.

You MUST respond with valid JSON only, no markdown, no extra text. Use this exact format:
{"rating": "excellent|good|bad", "explanation": "Brief 1-2 sentence explanation of why you gave this rating."}`;
}

export function parseReviewResponse(content) {
  const cleaned = content.replace(/```json\s*|```\s*/g, "").trim();
  const parsed = JSON.parse(cleaned);
  const rating = parsed.rating?.toLowerCase();
  const explanation = parsed.explanation?.trim();

  if (!VALID_RATINGS.includes(rating)) {
    throw new Error(`Invalid rating in model response: ${parsed.rating ?? "undefined"}`);
  }

  if (!explanation) {
    throw new Error("Missing explanation in model response.");
  }

  return { rating, explanation };
}

/**
 * Review a single commit message using the OpenRouter LLM.
 * @param {string} commitMessage - The commit message to review
 * @param {string} apiKey - OpenRouter API key
 * @returns {Promise<{rating: string, explanation: string}>}
 */
export async function reviewCommitMessage(commitMessage, apiKey, options = {}) {
  const response = await requestReviewCompletion(commitMessage, apiKey, options);

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("No response content from OpenRouter API.");
  }

  try {
    return parseReviewResponse(content);
  } catch (err) {
    throw new Error(
      `Unparseable review response: ${err.message}. Raw content: ${content.slice(0, 200)}`
    );
  }
}

/**
 * Review multiple commits with rate limiting.
 * @param {Array} commits - Array of commit objects
 * @param {string} apiKey - OpenRouter API key
 * @param {function} onResult - Callback called after each review: (commit, result, index)
 * @returns {Promise<Array>}
 */
export async function reviewAllCommits(commits, apiKey, onResult) {
  const results = [];

  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];
    try {
      const result = await reviewCommitMessage(commit.message, apiKey);
      const entry = { ...commit, ...result };
      results.push(entry);
      if (onResult) onResult(entry, i, commits.length);
    } catch (err) {
      const entry = {
        ...commit,
        rating: "error",
        explanation: `Failed to review: ${err.message}`,
      };
      results.push(entry);
      if (onResult) onResult(entry, i, commits.length);
    }

    // Small delay between API calls to be nice to the free tier
    if (i < commits.length - 1) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  return results;
}
