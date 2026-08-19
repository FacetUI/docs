import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const contentRoot = path.resolve("content");
const markdownExtension = /\.md$/i;
const hiddenDirectory = /^\./;
const stringFields = ["title", "description", "section", "locale"];

async function findMarkdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory() && !hiddenDirectory.test(entry.name)) {
      files.push(...(await findMarkdownFiles(entryPath)));
    } else if (entry.isFile() && markdownExtension.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

function createSlug(relativePath) {
  const segments = relativePath
    .replaceAll("\\", "/")
    .replace(markdownExtension, "")
    .split("/")
    .filter(Boolean);

  if (segments.at(-1)?.toLowerCase() === "index") {
    segments.pop();
  }

  return segments.join("/") || "index";
}

function parseFrontmatter(sourcePath, document) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(document);

  if (!match) {
    throw new Error(`${sourcePath}: frontmatter is missing or malformed.`);
  }

  const values = new Map();

  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(line);

    if (!field || ![...stringFields, "order", "draft"].includes(field[1])) {
      continue;
    }

    if (values.has(field[1])) {
      throw new Error(`${sourcePath}: frontmatter field "${field[1]}" is duplicated.`);
    }

    values.set(field[1], field[2]);
  }

  for (const field of stringFields) {
    if (values.has(field) && !values.get(field)?.replace(/^['"]|['"]$/g, "").trim()) {
      throw new Error(`${sourcePath}: frontmatter field "${field}" cannot be empty.`);
    }
  }

  if (!values.has("title")) {
    throw new Error(`${sourcePath}: frontmatter field "title" is required.`);
  }

  if (values.has("order") && !/^-?\d+$/.test(values.get("order"))) {
    throw new Error(`${sourcePath}: frontmatter field "order" must be an integer.`);
  }

  if (values.has("draft") && !/^(?:true|false)$/.test(values.get("draft"))) {
    throw new Error(`${sourcePath}: frontmatter field "draft" must be true or false.`);
  }
}

const files = await findMarkdownFiles(contentRoot);

if (files.length === 0) {
  throw new Error("No Markdown documents were found in content/.");
}

const slugs = new Set();

for (const file of files) {
  const sourcePath = path.relative(contentRoot, file).replaceAll("\\", "/");
  const document = await readFile(file, "utf8");
  const slug = createSlug(sourcePath);

  parseFrontmatter(sourcePath, document);

  if (slugs.has(slug)) {
    throw new Error(`${sourcePath}: duplicate document slug "${slug}".`);
  }

  slugs.add(slug);
}

console.log(`Validated ${files.length} Markdown document(s).`);
