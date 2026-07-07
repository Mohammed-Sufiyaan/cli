import test from "node:test";
import assert from "node:assert/strict";
import {
  parseReviewResponse,
  reviewAllCommits,
  reviewCommitMessage,
} from "../src/reviewer.js";

test("parseReviewResponse accepts valid JSON", () => {
  const result = parseReviewResponse(
    '{"rating":"excellent","explanation":"Clear, specific, and useful."}'
  );

  assert.deepEqual(result, {
    rating: "excellent",
    explanation: "Clear, specific, and useful.",
  });
});

test("parseReviewResponse accepts fenced JSON", () => {
  const result = parseReviewResponse(
    '```json\n{"rating":"good","explanation":"Reasonably descriptive."}\n```'
  );

  assert.deepEqual(result, {
    rating: "good",
    explanation: "Reasonably descriptive.",
  });
});

test("reviewCommitMessage rejects malformed plain-text model output", async () => {
  const originalFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: "This looks pretty good overall.",
            },
          },
        ],
      }),
    });

    await assert.rejects(
      reviewCommitMessage("feat: add parser", "test-key"),
      /Unparseable review response/
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("reviewCommitMessage rejects invalid JSON payload shape", async () => {
  const originalFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: '{"rating":"good"}',
            },
          },
        ],
      }),
    });

    await assert.rejects(
      reviewCommitMessage("feat: add parser", "test-key"),
      /Missing explanation/
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("reviewAllCommits surfaces invalid model output as error entries", async () => {
  const originalFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: "Definitely excellent",
            },
          },
        ],
      }),
    });

    const [result] = await reviewAllCommits(
      [{ hash: "abc1234", message: "feat: add parser", author: "Dev", date: "2026-01-01" }],
      "test-key"
    );

    assert.equal(result.rating, "error");
    assert.match(result.explanation, /Unparseable review response/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("reviewCommitMessage retries a transient 429 response and succeeds", async () => {
  const originalFetch = global.fetch;
  let attempts = 0;

  try {
    global.fetch = async () => {
      attempts += 1;

      if (attempts === 1) {
        return {
          ok: false,
          status: 429,
          text: async () => "Rate limited",
        };
      }

      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '{"rating":"good","explanation":"Reasonably descriptive."}',
              },
            },
          ],
        }),
      };
    };

    const result = await reviewCommitMessage("feat: add parser", "test-key", {
      maxRetries: 1,
      retryDelayMs: 0,
    });

    assert.equal(attempts, 2);
    assert.deepEqual(result, {
      rating: "good",
      explanation: "Reasonably descriptive.",
    });
  } finally {
    global.fetch = originalFetch;
  }
});

test("reviewCommitMessage does not retry non-transient 400 responses", async () => {
  const originalFetch = global.fetch;
  let attempts = 0;

  try {
    global.fetch = async () => {
      attempts += 1;

      return {
        ok: false,
        status: 400,
        text: async () => "Bad request",
      };
    };

    await assert.rejects(
      reviewCommitMessage("feat: add parser", "test-key", {
        maxRetries: 2,
        retryDelayMs: 0,
      }),
      /OpenRouter API error \(400\): Bad request/
    );

    assert.equal(attempts, 1);
  } finally {
    global.fetch = originalFetch;
  }
});

test("reviewCommitMessage times out and reports the timeout error", async () => {
  const originalFetch = global.fetch;
  let attempts = 0;

  try {
    global.fetch = async (_url, options) => {
      attempts += 1;

      return new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const error = new Error("The operation was aborted.");
          error.name = "AbortError";
          reject(error);
        });
      });
    };

    await assert.rejects(
      reviewCommitMessage("feat: add parser", "test-key", {
        timeoutMs: 1,
        maxRetries: 0,
      }),
      /timed out after 1ms/
    );

    assert.equal(attempts, 1);
  } finally {
    global.fetch = originalFetch;
  }
});
