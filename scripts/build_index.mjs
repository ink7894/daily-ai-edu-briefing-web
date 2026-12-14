import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const briefingsDir = path.join(rootDir, "data", "briefings");
const indexOutPath = path.join(rootDir, "data", "index.json");

function stripMarkdown(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBriefing(fileName, content) {
  const dateMatch = fileName.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
  const date = dateMatch ? dateMatch[1] : fileName.replace(/\.md$/, "");
  const lines = content.replace(/\r\n/g, "\n").split("\n");

  let title = `每日 AI 简报｜${date}`;
  let headline = title;
  let summary = "";
  const headings = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
      headline = title.replace(/^【每日\s*AI\s*简报[｜|][^】]+】\s*/, "").trim() || title;
      // Extract first non-empty paragraph after H1
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].trim();
        if (!next) continue;
        if (next.startsWith("#") || next.startsWith("---")) break;
        summary = stripMarkdown(next);
        break;
      }
      break;
    }
  }

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      headings.push(stripMarkdown(line.slice(3)));
    }
  }

  // Estimate reading time (~320 CJK chars / min)
  const plain = content.replace(/```[\s\S]*?```/g, "").replace(/https?:\/\/\S+/g, "");
  const cjkCount = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
  const wordCount = (plain.match(/[A-Za-z0-9]+/g) || []).length;
  const readingMinutes = Math.max(3, Math.min(15, Math.round((cjkCount + wordCount * 1.5) / 320)));

  return {
    date,
    title,
    headline,
    summary,
    headings,
    readingMinutes,
    hasMermaid: /```mermaid/i.test(content),
    path: `data/briefings/${fileName}`
  };
}

fs.mkdirSync(briefingsDir, { recursive: true });

const files = fs
  .readdirSync(briefingsDir)
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
  .sort()
  .reverse();

const issues = files.map((fileName) => {
  const fullPath = path.join(briefingsDir, fileName);
  const content = fs.readFileSync(fullPath, "utf8");
  return parseBriefing(fileName, content);
});

const payload = {
  generatedAt: new Date().toISOString(),
  count: issues.length,
  issues
};

fs.writeFileSync(indexOutPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Built data/index.json with ${issues.length} issue(s).`);
