#!/usr/bin/env node
// Enforces the cz-emoji commit convention defined in .czrc.
//
// Hand-rolled instead of commitlint: commitlint checks the type but has no
// rule tying each type to its emoji shortcode, and .czrc must stay the single
// source of truth for that pairing. Using only Node built-ins also lets CI run
// this without installing dependencies.
//
// Usage:
//   commit-msg-lint.mjs <message-file>   lefthook commit-msg hook
//   commit-msg-lint.mjs --range <a..b>   every non-merge commit in a range (CI)
//   commit-msg-lint.mjs --text <string>  a single message, e.g. a PR title (CI)

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HEADER = /^([a-z]+): (:[a-z0-9_+-]+:) (.+)$/;

// Merges carry no change of their own, and git-cliff drops them from the
// CHANGELOG anyway, so they are the one deliberate exception.
const MERGE = /^Merge (pull request|branch|remote-tracking branch|tag|commit) /;

// `git commit --fixup` subjects are fine while a branch is being polished
// locally, but must never reach main, so CI does not grant this.
const AUTOSQUASH = /^(fixup|squash|amend)! /;

// Printable ASCII is the mechanical stand-in for "written in English"; it is
// applied to the subject only so that names in trailers stay legal.
const PRINTABLE_ASCII = /^[\x20-\x7e]+$/;

export function loadConfig(czrcPath) {
  const { config } = JSON.parse(readFileSync(czrcPath, "utf8"));
  const czEmoji = config["cz-emoji"];
  return {
    subjectMaxLength: czEmoji.subjectMaxLength,
    types: czEmoji.types.map(({ name, code }) => ({ name, code })),
  };
}

// git strips these before storing the message, so lint what git will store.
function stripGitComments(message) {
  const lines = [];
  for (const line of message.split("\n")) {
    if (/^# -+ >8 -+$/.test(line)) break;
    if (!line.startsWith("#")) lines.push(line);
  }
  return lines.join("\n");
}

export function lintMessage(message, config, { allowAutosquash = false } = {}) {
  const subjectLine = stripGitComments(message)
    .split("\n")
    .find((line) => line.trim() !== "");

  if (subjectLine === undefined) return ["commit message is empty"];
  if (MERGE.test(subjectLine)) return [];
  if (allowAutosquash && AUTOSQUASH.test(subjectLine)) return [];

  const match = HEADER.exec(subjectLine);
  if (!match) {
    return [
      `header must be "<type>: <:emoji:> <subject>" (no scope, shortcode not a raw emoji): "${subjectLine}"`,
    ];
  }

  const [, type, emoji, subject] = match;
  const errors = [];

  const entry = config.types.find(({ name }) => name === type);
  if (!entry) {
    const names = config.types.map(({ name }) => name).join(", ");
    errors.push(`unknown type "${type}"; expected one of: ${names}`);
  } else if (`${type}: ${emoji}` !== entry.code) {
    errors.push(`type "${type}" must be written as "${entry.code}"`);
  }

  if (!/^[a-z]/.test(subject)) {
    errors.push(`subject must start with a lowercase letter: "${subject}"`);
  }
  if (!PRINTABLE_ASCII.test(subject)) {
    errors.push(
      `subject must be written in English (ASCII only): "${subject}"`,
    );
  }
  if (subject.length > config.subjectMaxLength) {
    errors.push(
      `subject is too long (${subject.length} > ${config.subjectMaxLength})`,
    );
  }

  return errors;
}

function commitsInRange(range) {
  // NUL-separated so that multi-line bodies cannot be mistaken for boundaries.
  const out = execFileSync(
    "git",
    ["log", "--no-merges", "--format=%H%x00%B%x00", range],
    { encoding: "utf8" },
  );
  const fields = out.split("\0");
  const commits = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    commits.push({
      label: fields[i].trim().slice(0, 7),
      message: fields[i + 1],
    });
  }
  return commits;
}

function main(argv) {
  const config = loadConfig(
    fileURLToPath(new URL("../.czrc", import.meta.url)),
  );

  let targets;
  let options = {};
  if (argv[0] === "--range" && argv[1]) {
    targets = commitsInRange(argv[1]);
  } else if (argv[0] === "--text" && argv[1] !== undefined) {
    targets = [{ label: "text", message: argv[1] }];
  } else if (argv.length === 1 && !argv[0].startsWith("--")) {
    targets = [{ label: argv[0], message: readFileSync(argv[0], "utf8") }];
    options = { allowAutosquash: true };
  } else {
    console.error(
      "usage: commit-msg-lint.mjs <message-file> | --range <a..b> | --text <message>",
    );
    return 2;
  }

  let failed = false;
  for (const { label, message } of targets) {
    const errors = lintMessage(message, config, options);
    if (errors.length === 0) continue;
    failed = true;
    console.error(`✖ ${label}`);
    for (const error of errors) console.error(`  - ${error}`);
  }
  if (failed) {
    const allowed = config.types.map(({ code }) => `  ${code}`).join("\n");
    console.error(`\nAllowed prefixes (from .czrc):\n${allowed}`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
