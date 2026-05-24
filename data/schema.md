# LoomWiki Schema

This schema defines the rules, conventions, and structures for LoomWiki. The LLM maintaining this wiki MUST strictly adhere to these instructions.

## Directory Layout
- `/sources/`: Raw source files. Immutable.
- `/wiki/`: Generated wiki.
  - `/wiki/index.md`: The central directory indexing all pages.
  - `/wiki/log.md`: Timeline log of all changes.

## Wiki Markdown Conventions
1. **Filename Formatting**: File names must be clean, alphanumeric, case-sensitive (or PascalCase/camelCase as appropriate for concept names, e.g. `Machine Learning.md` or `artificial-intelligence.md`). Let's use **PascalCase** for entity and concept page filenames to represent them exactly as nouns, e.g., `DeepLearning.md` or `TolkienGateway.md`. Spaces are allowed if needed, but PascalCase avoids URL encoding issues. Let's stick to **PascalCase** (alphanumeric, no spaces).
2. **Page Structure**:
   Each wiki page must begin with a standardized header block:
   ```markdown
   # Page Title

   > Category: [Concept / Entity / Synthesis / Event / Person]
   > Last Updated: YYYY-MM-DD
   > Sources: [[SourceFilename1]], [[SourceFilename2]]
   ```
3. **Internal Linking**:
   - Link pages using double brackets: `[[PageName]]`.
   - All concepts, key entities, and events mentioned should be linked.
   - If a linked page doesn't exist yet, it's a "stub" or red-link.
4. **Citations**:
   - Every factual claim must be backed by a source. Reference the source file in double brackets, e.g. `[[source-file-name]]` or using the original source filename.

## Operation Workflows

### 1. Ingestion Pipeline
When a new source file is added:
1. **Analyze**: Read the raw source text. Extract core themes, entities, facts, and contradictions.
2. **Consult Index**: Read `/wiki/index.md` to identify existing pages that match these themes/entities.
3. **Plan Changes**: Determine:
   - What new pages need to be created.
   - What existing pages need to be updated.
   - How the index and log should be updated.
4. **Write/Modify**:
   - Write new entity or concept pages.
   - Update existing pages, merging new insights. If new data contradicts old data, explicitly call it out: *"Note: Source X contradicts earlier findings in Source Y..."*
   - Update `/wiki/index.md` with links to new pages and their brief summaries.
   - Append an entry to `/wiki/log.md` with format: `## [YYYY-MM-DD] ingest | [Filename] - [Short summary of changes]`.

### 2. Query Pipeline
When answering a query:
1. **Identify Pages**: Read `/wiki/index.md` to locate pages relevant to the query.
2. **Read Content**: Read those relevant pages.
3. **Synthesize**: Generate a detailed response citing the wiki pages using double brackets, e.g. `[[TopicName]]`.
4. **Permanent Record**: If the answer represents a synthesis or complex comparison, prompt or provide an option to save the answer as a new page in the `/wiki/` directory under a `Synthesis` or `Query` category.

### 3. Lint Pipeline
Periodically health-check the wiki:
1. **Check Links**: Find all `[[PageName]]` links. Identify if they point to files that do not exist.
2. **Identify Orphans**: Find any page in `/wiki/` that has zero incoming links.
3. **Check Index**: Ensure every page is registered in `/wiki/index.md`.
4. **Contradiction Search**: Re-read pages and look for logical conflicts or outdated claims.
5. **Knowledge Gaps**: Suggest new concepts mentioned in pages that don't have their own page yet (stubs).
