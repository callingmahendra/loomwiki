# LoomWiki 🧵

LoomWiki is a smart, dynamic knowledge base and personal wiki designed to ingest raw documents, extract concepts and entities using an LLM, organize them into a structured wiki, and visualize their connections in an interactive, force-directed network graph.

It supports multiple LLM providers (Gemini, OpenAI, Anthropic, Ollama), features a built-in RAG-based query chat, and includes a wiki health linter to check for broken links, orphan pages, semantic contradictions, and information gaps.

---

## ✨ Key Features

- **📂 Dynamic Source Ingestion**: Upload `.txt`, `.md`, or `.pdf` files. The system automatically reads the raw text, parses it, extracts entities/concepts/facts, creates new wiki pages, and merges new insights into existing pages.
- **🕸️ Force-Directed Network Graph**: High-performance, interactive HTML5 Canvas-based graph built from scratch. Navigate concepts, entities, and synthesis pages with full zoom, pan, drag-and-drop node physics, and automatic page highlighting.
- **💬 RAG-Powered Wiki Q&A**: Ask questions directly against your accumulated wiki knowledge base. The system performs two-step retrieval (identifying relevant pages via the index, reading those pages, and synthesizing a detailed response with source page citations in `[[PageName]]` format).
- **🛡️ Wiki Health Auditor & Linter**: Audit the structural and semantic health of your wiki. Checks for:
  - **Broken links** (`[[DeadLinks]]`) referencing non-existent pages.
  - **Orphan pages** with zero inbound links.
  - **Contradictions** and **Stale Claims** within or between articles.
  - **Knowledge Gaps** (frequently mentioned concepts that lack dedicated pages).
- **⚙️ Multi-LLM Provider Support**: Native integration with:
  - **Google Gemini** (default, utilizes JSON schema-based structured outputs).
  - **OpenAI** (compatible with any custom API baseUrl).
  - **Anthropic Claude**.
  - **Ollama** (for local-first, offline execution).
- **📝 Live Schema Configuration**: Configure formatting guidelines, category structures, and writing guidelines directly inside the app. The LLM strictly follows your schema rules (`data/schema.md`) during all ingestion and writing tasks.

---

## 🛠️ Tech Stack & Architecture

- **Framework**: [Next.js 15](https://nextjs.org/) (App Router) + React 19 + TypeScript.
- **Styling**: Modern, fluid styling using Vanilla CSS variables for custom-tailored dark modes and interactive glassmorphic panels.
- **Icons**: [Lucide React](https://lucide.dev/).
- **Parsing**:
  - `pdf-parse` for extractable PDF text ingestion.
  - `marked` for fast Markdown compilation.
  - `isomorphic-dompurify` for secure client-side HTML sanitization.
- **LLM Client**: Standardized fetch client with native transient failure retries (exponential backoff) and structured JSON schema enforcement.

---

## 📁 Directory & Layout Structure

The application is completely file-system-driven, making it portable, easy to backup, and version-control friendly.

```text
├── data/
│   ├── sources/          # Immutable raw source documents uploaded by the user
│   ├── wiki/             # Generated wiki markdown pages
│   │   ├── index.md      # The master registry listing categories & pages
│   │   ├── log.md        # Chronological audit trail of all wiki actions
│   │   └── *.md          # Individual wiki pages (PascalCase)
│   ├── schema.md         # Formatting rules and LLM system guidelines
│   └── config.json       # Active LLM provider credentials & model selection
├── src/
│   ├── app/
│   │   ├── api/          # Route handlers: /files, /ingest, /lint, /query
│   │   ├── layout.tsx
│   │   └── page.tsx      # Core multi-panel SPA layout
│   ├── components/       # Interface panels: GraphView, ChatInterface, DocViewer, Linter
│   └── lib/              # Core business logic: llmClient, wikiManager
```

---

## 🚦 Getting Started

### Prerequisites
- **Node.js** 18.0.0 or higher.
- An API Key from your preferred LLM provider (e.g. Google Gemini, OpenAI, Anthropic) or a running instance of Ollama.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/callingmahendra/loomwiki.git
   cd loomwiki
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables (Optional, can also be configured directly in the app's Settings panel):
   ```bash
   # Create a .env.local file
   GEMINI_API_KEY="your_api_key_here"
   # Or for other providers:
   # OPENAI_API_KEY="your_openai_key"
   # ANTHROPIC_API_KEY="your_anthropic_key"
   ```

4. Run the development server:
   ```bash
   npm run dev
   ```

5. Open your browser and navigate to `http://localhost:3000`.

---

## 📖 Usage Guide

### 1. Configure Settings
Go to the **Settings** tab:
1. Select your LLM Provider (e.g., Google Gemini).
2. Enter your API Key (if not provided via `.env`).
3. Set the target LLM Model (e.g., `gemini-2.5-flash`).
4. Click **Save Configuration**.
5. Optionally, review or modify the **Wiki Schema** to change how the LLM categories and summarizes documents.

### 2. Upload Sources & Ingest
Go to the **Sources** tab:
1. Drag and drop or upload a document (PDF, TXT, MD).
2. Once uploaded, click **Ingest** on the source file.
3. The LLM will parse the content, extract core concepts/entities, draft new wiki pages, merge info into existing ones, update the `index.md`, and log the action.
4. Review the real-time processing log output.

### 3. Explore & Edit the Wiki
Go to the **Explorer** tab:
- **Left Panel**: Search or click any page in the hierarchy.
- **Center**: Drag and zoom around the interactive canvas force-graph to view relations.
- **Right Panel**: Click a node to view or edit the parsed Markdown content.
- If you click a red link (a double-bracket link pointing to a page that doesn't exist yet), the system will prompt you to create a stub page automatically.

### 4. Chat with your Wiki
Go to the **Chat** tab:
- Ask questions like: *"What is the connection between Concept A and Concept B?"* or *"Summarize our findings on topic X."*
- The LLM will search the wiki pages, select the relevant pages, read them as context, and return an answer citing the pages using `[[WikiLink]]` syntax.

### 5. Audit Wiki Health
Go to the **Integrity Scan** tab:
- Run a scan to list broken internal links, orphan pages, semantic contradictions, and knowledge gaps suggested by the AI.
- You can directly navigate to the problematic pages to update and fix them.

---

## 🧠 Wiki Markdown Rules

LoomWiki pages adhere to the following markdown standard:
- **Filename**: Clean PascalCase (e.g., `QuantumComputing.md`, `AdaLovelace.md`).
- **Header Block**: Every page must begin with:
  ```markdown
  # Page Title

  > Category: [Concept / Entity / Synthesis / Event / Person]
  > Last Updated: YYYY-MM-DD
  > Sources: [[SourceFilename.pdf]]
  ```
- **Wiki-Links**: Double brackets format internal links (e.g., `[[QuantumComputing]]`).

---

## 🔒 Security & Safe Path Traversal

LoomWiki features built-in directory-traversal safeguards using path resolution. All file reads, writes, and deletions are passed through a security assertion function (`assertSafePath`) in `src/lib/wikiManager.ts` to ensure that files cannot be accessed or manipulated outside the designated `data/sources` and `data/wiki` workspace directories.

---

## 📄 License

This project is licensed under the MIT License.
