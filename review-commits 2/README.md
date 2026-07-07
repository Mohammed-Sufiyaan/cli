# 📋 Commit Message Reviewer

A terminal application that reviews the quality of git commit messages using AI. It analyzes recent commits from a local or remote repository, rates each message as **excellent**, **good**, or **bad**, and generates a styled HTML report.

## How It Works

1. **Fetch commits** — The tool reads recent commit history from either a local git repo (current directory) or a remote GitHub URL (cloned to a temp folder).
2. **AI review** — Each commit message is sent to the [OpenRouter API](https://openrouter.ai) using the free `gpt-oss-120b` model. The model rates the message quality and explains its reasoning.
3. **Terminal output** — Results are printed live with color-coded ratings as each commit is reviewed.
4. **HTML report** — A styled report is generated and served on a local web server at `http://localhost:3546`.

## Prerequisites

- **Node.js** v18 or newer (uses native `fetch`)
- **Git** installed and available on your PATH
- **OpenRouter API key** (free) — get one at https://openrouter.ai/keys

## Installation

```bash
# Clone / unzip this project
cd review-commits

# Install dependencies
npm install

# Link the CLI globally (optional, lets you run "review-commits" from anywhere)
npm link
```

## Setup

Set your OpenRouter API key as an environment variable:

```bash
export OPENROUTER_API_KEY=your_key_here
```

You can also add this to your `~/.bashrc` or `~/.zshrc` to persist it.

## Usage

### Review the current local repository

```bash
# If globally linked:
review-commits

# Or without linking:
node bin/review-commits.js
```

### Review a remote repository

```bash
review-commits --url "https://github.com/better-auth/better-auth"
```

### Specify number of commits to review

```bash
review-commits -n 10
review-commits --url "https://github.com/some/repo" --count 5
```

### Options

| Flag             | Description                                | Default |
| ---------------- | ------------------------------------------ | ------- |
| `--url <url>`    | Remote git repository URL                  | _(cwd)_ |
| `-n, --count <n>`| Number of recent commits to review         | `20`    |
| `--version`      | Show version number                        |         |
| `--help`         | Show help                                  |         |

## Output

**Terminal** — Each commit is printed with its hash, rating (color-coded), and explanation:

```
[1/20] a1b2c3d ✅ EXCELLENT
     Message:     "feat: add OAuth2 support with PKCE flow"
     Explanation: Clear, uses conventional commit format, describes the change well.

[2/20] e4f5g6h 🔴 BAD
     Message:     "fix stuff"
     Explanation: Vague and uninformative — doesn't describe what was fixed or why.
```

**HTML Report** — Automatically served at `http://localhost:3546` with a summary dashboard and detailed table.

## Project Structure

```
review-commits/
├── bin/
│   └── review-commits.js   # CLI entry point
├── src/
│   ├── git.js               # Git operations (local + remote)
│   ├── reviewer.js           # OpenRouter API integration
│   └── report.js             # HTML report generation + server
├── package.json
└── README.md
```

## Technology Choices

- **Node.js** — Lightweight, good CLI ecosystem, native fetch in v18+
- **commander** — Standard CLI argument parsing
- **simple-git** — Clean API for git operations
- **chalk** — Terminal color output
- **ora** — Terminal spinners for long operations
- **OpenRouter** — Free AI model access, no paid API key needed
