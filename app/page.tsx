"use client";
import "./globals.css";
import { useMemo, useState } from "react";

type Mode = "auto" | "shell" | "url" | "json" | "text";

function explain(input: string, mode: Mode): string {
  const text = input.trim();
  if (!text) return "Enter a command or snippet above.";

  const isUrl = /^https?:\/\/[^\s]+$/i.test(text);
  const isLikelyJson = /^[\s\r\n]*[\{\[]/.test(text);
  const isBase64 = /^(?:[A-Za-z0-9+\/]{4})*(?:[A-Za-z0-9+\/]{2}==|[A-Za-z0-9+\/]{3}=)?$/.test(
    text.replace(/\s+/g, "")
  ) && text.length > 16;
  const isHex = /^[0-9a-fA-F]+$/.test(text.replace(/\s+/g, "")) && text.length > 16;

  const decide: Mode =
    mode !== "auto"
      ? mode
      : isUrl
      ? "url"
      : isLikelyJson
      ? "json"
      : /\b(git|npm|pnpm|yarn|docker|kubectl|aws|gcloud|az|ssh|scp|tar|grep|rg|sed|awk|cat|ls|rm|mv|cp|chmod|chown|systemctl|service|curl|wget|python|node|pip|pip3|bundle|rails|terraform|ansible|make|go|cargo|java|mvn|gradle)\b/.test(
          text
        )
      ? "shell"
      : "text";

  if (decide === "url") {
    try {
      const u = new URL(text);
      const parts = [
        `Protocol: ${u.protocol.replace(":", "")}`,
        `Host: ${u.hostname}`,
        u.port ? `Port: ${u.port}` : undefined,
        `Path: ${u.pathname || "/"}`,
        u.search ? `Query: ${u.search}` : undefined,
        u.hash ? `Fragment: ${u.hash}` : undefined
      ].filter(Boolean);
      return `This is a URL.\n\n${parts.join("\n")}`;
    } catch {
      // fallthrough to text
    }
  }

  if (decide === "json") {
    try {
      const obj = JSON.parse(text);
      const keys = Array.isArray(obj)
        ? `Array with ${obj.length} item(s)`
        : `Object with ${Object.keys(obj).length} key(s): ${Object.keys(obj).slice(0, 8).join(", ")}`;
      return `This is JSON.\n\n${keys}`;
    } catch {
      return "This looks like JSON, but it is not valid. Check commas, quotes, and braces.";
    }
  }

  if (decide === "shell") {
    const explanation = explainShell(text);
    return explanation;
  }

  if (isBase64) {
    try {
      const decoded = Buffer.from(text.replace(/\s+/g, ""), "base64").toString("utf8");
      const preview = decoded.length > 240 ? decoded.slice(0, 240) + "..." : decoded;
      return `This looks like Base64-encoded data.\n\nDecoded preview:\n${preview}`;
    } catch {
      // ignore
    }
  }

  if (isHex) {
    return "This looks like hexadecimal data (possibly binary or a hash).";
  }

  return guessText(text);
}

function explainShell(cmd: string): string {
  const normalized = cmd.replace(/\s+/g, " ").trim();
  const parts = normalized.split(" ");
  const bin = parts[0];
  const rest = parts.slice(1).join(" ");

  const known: Record<string, string> = {
    ls: "Lists directory contents.",
    cd: "Changes the current directory.",
    pwd: "Prints the current working directory.",
    cat: "Prints file contents to standard output.",
    grep: "Searches text using patterns.",
    rg: "ripgrep: fast text search across files.",
    sed: "Stream editor for transforming text.",
    awk: "Pattern scanning and text processing language.",
    curl: "Transfers data to/from a server via URL.",
    wget: "Downloads files from the web.",
    tar: "Creates/extracts archive files.",
    zip: "Compresses files into a ZIP archive.",
    unzip: "Extracts files from a ZIP archive.",
    chmod: "Changes file permissions.",
    chown: "Changes file ownership.",
    rm: "Removes files or directories.",
    mv: "Moves or renames files.",
    cp: "Copies files or directories.",
    find: "Finds files and directories by criteria.",
    docker: "Manages containers and images.",
    kubectl: "Controls Kubernetes clusters.",
    systemctl: "Controls systemd services.",
    service: "Manages system services.",
    git: "Version control operations.",
    npm: "JavaScript package manager.",
    pnpm: "Fast, disk-efficient package manager.",
    yarn: "JavaScript package manager.",
    node: "Runs JavaScript with Node.js.",
    python: "Runs Python interpreter or scripts.",
    pip: "Installs Python packages.",
    pip3: "Installs Python 3 packages.",
    go: "Builds and runs Go programs.",
    cargo: "Rust package manager and build tool.",
    java: "Runs Java applications.",
    mvn: "Maven build tool for Java.",
    gradle: "Gradle build tool for JVM/Android.",
    make: "Build automation using Makefiles.",
    ssh: "Securely logs into remote machines.",
    scp: "Securely copies files between hosts.",
    aws: "AWS command line interface.",
    gcloud: "Google Cloud SDK CLI.",
    az: "Azure CLI."
  };

  const base = known[bin] ?? "Executes a command-line program.";

  const dangerHints =
    /\brm\b/.test(bin) && /(^|\s)-(?:r|rf|fr)\b/.test(rest)
      ? "\n\nWarning: This deletes files recursively. Use with extreme care."
      : "";

  const gitHints = bin === "git" ? explainGit(rest) : "";
  const curlHints = bin === "curl" ? explainCurl(rest) : "";

  return `Command: ${normalized}\n\n${base}${gitHints}${curlHints}${dangerHints}`;
}

function explainGit(args: string): string {
  if (!args) return "";
  if (/commit\b/.test(args)) return "\n- Creates a commit recording staged changes.";
  if (/push\b/.test(args)) return "\n- Uploads local commits to the remote.";
  if (/pull\b/.test(args)) return "\n- Fetches and merges changes from the remote.";
  if (/checkout\b|\bswitch\b/.test(args)) return "\n- Switches branches or restores files.";
  if (/merge\b/.test(args)) return "\n- Combines histories from another branch.";
  if (/rebase\b/.test(args)) return "\n- Reapplies commits on top of another base.";
  if (/reset\b/.test(args)) return "\n- Moves branch or unstages changes.";
  if (/status\b/.test(args)) return "\n- Shows working tree status.";
  if (/clone\b/.test(args)) return "\n- Copies a remote repository locally.";
  return "";
}

function explainCurl(args: string): string {
  const notes: string[] = [];
  if (/\s-X\s+(GET|POST|PUT|PATCH|DELETE|HEAD)/i.test(args)) {
    notes.push(`- Uses HTTP method ${args.match(/\s-X\s+([A-Z]+)/i)?.[1]}`);
  }
  if (/-H\s+['"][^'"]+['"]/i.test(args) || /--header\s+/i.test(args)) {
    notes.push("- Adds custom HTTP header(s).");
  }
  if (/-d\s+|--data\b/i.test(args)) {
    notes.push("- Sends request body data.");
  }
  if (/--json\b/i.test(args)) {
    notes.push("- Sends JSON payload.");
  }
  if (/-L\b|--location\b/.test(args)) {
    notes.push("- Follows redirects.");
  }
  return notes.length ? "\n" + notes.join("\n") : "";
}

function guessText(text: string): string {
  if (/^\s*SELECT\b/i.test(text)) {
    return "This looks like a SQL query. It retrieves data from a database.";
  }
  if (/function\s+\w+\s*\(|=>/.test(text)) {
    return "This appears to be JavaScript/TypeScript code defining a function.";
  }
  if (/#include\s+<\w+\.h>/.test(text) || /\bint\s+main\s*\(/.test(text)) {
    return "This looks like C/C++ source code.";
  }
  if (/class\s+\w+/.test(text) && /def\s+\w+\(/.test(text)) {
    return "This appears to be Python code with classes and functions.";
  }
  if (/^\s*#!\//.test(text)) {
    return "This is a script with a shebang (executable script).";
  }
  return "This looks like plain text. Provide more context for a better explanation.";
}

export default function Page() {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("auto");
  const output = useMemo(() => explain(input, mode), [input, mode]);

  return (
    <div className="container">
      <div className="stack" style={{ gap: 18 }}>
        <header className="stack">
          <h1 className="title">What does this do?</h1>
          <p className="subtitle">Paste a command, URL, JSON, or snippet. I'll describe it locally.</p>
        </header>

        <section className="card stack">
          <div className="stack">
            <textarea
              className="input"
              value={input}
              placeholder="e.g. rm -rf ./build"
              onChange={(e) => setInput(e.target.value)}
            />
            <div className="controls">
              <div className="row">
                <label className="muted">Mode</label>
                <select
                  className="select"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as Mode)}
                >
                  <option value="auto">Auto detect</option>
                  <option value="shell">Shell command</option>
                  <option value="url">URL</option>
                  <option value="json">JSON</option>
                  <option value="text">Plain text</option>
                </select>
              </div>
              <button
                className="button primary"
                onClick={() => navigator.clipboard?.writeText(output)}
                aria-label="Copy explanation"
              >
                Copy explanation
              </button>
            </div>
          </div>
        </section>

        <section className="card stack">
          <div className="muted">Explanation</div>
          <div className="output">{output}</div>
        </section>

        <footer className="footer">
          No network calls. Heuristics only. For deeper analysis, use an AI code
          explainer.
        </footer>
      </div>
    </div>
  );
}

