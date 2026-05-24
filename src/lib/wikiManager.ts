import fs from "fs";
import path from "path";
import pdfParse from "pdf-parse";

const DATA_DIR = path.join(process.cwd(), "data");
const SOURCES_DIR = path.join(DATA_DIR, "sources");
const WIKI_DIR = path.join(DATA_DIR, "wiki");
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const SCHEMA_PATH = path.join(DATA_DIR, "schema.md");

function assertSafePath(baseDir: string, relativePath: string): string {
  const resolved = path.resolve(baseDir, relativePath);
  if (!resolved.startsWith(baseDir)) {
    throw new Error("Access denied: path traversal detected");
  }
  return resolved;
}

export interface AppConfig {
  llmProvider: "gemini" | "openai" | "anthropic" | "ollama";
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface WikiPage {
  name: string; // e.g. "ArtificialIntelligence" (PascalCase)
  title: string; // e.g. "Artificial Intelligence"
  content: string;
  category: string;
  lastUpdated: string;
  sources: string[];
}

export interface WikiFile {
  name: string;
  size: number;
  mtime: Date;
}

// Automatically initialize workspace structure
export function initializeDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SOURCES_DIR)) fs.mkdirSync(SOURCES_DIR, { recursive: true });
  if (!fs.existsSync(WIKI_DIR)) fs.mkdirSync(WIKI_DIR, { recursive: true });

  // Default Config
  if (!fs.existsSync(CONFIG_PATH)) {
    const defaultConfig: AppConfig = {
      llmProvider: "gemini",
      apiKey: process.env.GEMINI_API_KEY || "",
      model: "gemini-2.5-flash",
    };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(defaultConfig, null, 2));
  }

  // Default Schema (copied if not exists, but we already created it)
  if (!fs.existsSync(SCHEMA_PATH)) {
    const defaultSchema = `# LoomWiki Schema
This schema defines rules and workflows for LoomWiki.
`;
    fs.writeFileSync(SCHEMA_PATH, defaultSchema);
  }

  // Default Index
  const indexPath = path.join(WIKI_DIR, "index.md");
  if (!fs.existsSync(indexPath)) {
    const initialIndex = `# Wiki Index

Welcome to LoomWiki. This page lists all the articles, concepts, and entities maintained by the LLM.

## Overview
- [[Overview]] - Welcome and system overview.

## Concepts
*None yet. Ingest sources to build concepts.*

## Entities
*None yet. Ingest sources to build entities.*

## Sources
*None yet. Index of raw documents processed.*
`;
    fs.writeFileSync(indexPath, initialIndex);
  }

  
  // Default Log
  const logPath = path.join(WIKI_DIR, "log.md");
  if (!fs.existsSync(logPath)) {
    const initialLog = `# Wiki Log

Chronological ledger of wiki maintenance.

## [2026-05-23] system | Wiki Initialized
Initial wiki layout created successfully.
`;
    fs.writeFileSync(logPath, initialLog);
  }

  // Default Overview Page
  const overviewPath = path.join(WIKI_DIR, "Overview.md");
  if (!fs.existsSync(overviewPath)) {
    const initialOverview = `# Welcome to LoomWiki

> Category: Concept
> Last Updated: 2026-05-24
> Sources: 

LoomWiki is a smart, dynamic knowledge base designed to ingest documents, extract concepts and entities, and organize them into an interactive knowledge network graph.

## Features
- **Visual Network Graph**: Navigate concepts, entities, and synthesis pages.
- **RAG-based Querying**: Ask the LLM agent questions directly against the compiled knowledge base.
- **Dynamic Ingestion**: Upload sources and let the LLM merge changes and update index files.
- **Wiki Health Scan**: Lint the database to fix dead links and orphans.
`;
    fs.writeFileSync(overviewPath, initialOverview);
  }
}

// Config management
export function getConfig(): AppConfig {
  initializeDirs();
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
    } catch {
      // return default
    }
  }
  return {
    llmProvider: "gemini",
    apiKey: "",
    model: "gemini-2.5-flash",
  };
}

export function saveConfig(config: AppConfig) {
  initializeDirs();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

// Schema management
export function getSchema(): string {
  initializeDirs();
  if (fs.existsSync(SCHEMA_PATH)) {
    return fs.readFileSync(SCHEMA_PATH, "utf-8");
  }
  return "";
}

export function saveSchema(schema: string) {
  initializeDirs();
  fs.writeFileSync(SCHEMA_PATH, schema);
}

// Sources management
export function getSources(): WikiFile[] {
  initializeDirs();
  return fs.readdirSync(SOURCES_DIR)
    .filter(file => !file.startsWith("."))
    .map(file => {
      const stats = fs.statSync(path.join(SOURCES_DIR, file));
      return {
        name: file,
        size: stats.size,
        mtime: stats.mtime
      };
    });
}

export async function parseSourceContent(filename: string): Promise<string> {
  const filePath = assertSafePath(SOURCES_DIR, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File ${filename} not found`);
  }

  const ext = path.extname(filename).toLowerCase();
  const buffer = fs.readFileSync(filePath);

  if (ext === ".pdf") {
    const data = await pdfParse(buffer);
    return data.text;
  } else {
    // Treat as plain text (txt, md, csv, etc.)
    return buffer.toString("utf-8");
  }
}

export function saveSource(filename: string, buffer: Buffer) {
  initializeDirs();
  const filePath = assertSafePath(SOURCES_DIR, filename);
  fs.writeFileSync(filePath, buffer);
}

export function deleteSource(filename: string) {
  const filePath = assertSafePath(SOURCES_DIR, filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

// Wiki pages management
export function getWikiPages(): WikiFile[] {
  initializeDirs();
  return fs.readdirSync(WIKI_DIR)
    .filter(file => file.endsWith(".md") && file !== "index.md" && file !== "log.md")
    .map(file => {
      const stats = fs.statSync(path.join(WIKI_DIR, file));
      return {
        name: file.replace(/\.md$/, ""),
        size: stats.size,
        mtime: stats.mtime
      };
    });
}

export function getWikiPageContent(name: string): string {
  initializeDirs();
  const filePath = assertSafePath(WIKI_DIR, `${name}.md`);
  if (!fs.existsSync(filePath)) {
    if (name === "index") {
      return fs.readFileSync(assertSafePath(WIKI_DIR, "index.md"), "utf-8");
    }
    if (name === "log") {
      return fs.readFileSync(assertSafePath(WIKI_DIR, "log.md"), "utf-8");
    }
    throw new Error(`Page ${name} not found`);
  }
  return fs.readFileSync(filePath, "utf-8");
}

export function saveWikiPage(name: string, content: string) {
  initializeDirs();
  const filename = name.endsWith(".md") ? name : `${name}.md`;
  const filePath = assertSafePath(WIKI_DIR, filename);
  fs.writeFileSync(filePath, content);
}

export function deleteWikiPage(name: string) {
  const filePath = assertSafePath(WIKI_DIR, `${name}.md`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

// Append log helper
export function logWikiActivity(action: string, detail: string) {
  initializeDirs();
  const logPath = path.join(WIKI_DIR, "log.md");
  const dateStr = new Date().toISOString().split("T")[0];
  const newLogEntry = `\n## [${dateStr}] ${action} | ${detail}\n`;
  fs.appendFileSync(logPath, newLogEntry);
}
