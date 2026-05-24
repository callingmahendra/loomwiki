"use client";

import React, { useState, useEffect } from "react";
import {
  Network,
  FileText,
  MessageSquare,
  Activity,
  Settings,
  UploadCloud,
  Loader2,
  Trash2,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  ArrowUpRight,
  Database,
  Terminal
} from "lucide-react";

import GraphView from "@/components/GraphView";
import DocViewer from "@/components/DocViewer";
import ChatInterface from "@/components/ChatInterface";
import Linter from "@/components/Linter";

export default function Home() {
  const [activeTab, setActiveTab] = useState<"explorer" | "sources" | "chat" | "lint" | "settings">("explorer");
  
  // Data State
  const [pages, setPages] = useState<{ name: string }[]>([]);
  const [pageContents, setPageContents] = useState<{ [key: string]: string }>({});
  const [sources, setSources] = useState<{ name: string; size: number; mtime: string }[]>([]);
  const [config, setConfig] = useState<any>({ llmProvider: "gemini", apiKey: "", model: "gemini-2.5-flash" });
  const [schema, setSchema] = useState("");
  
  // Active document state
  const [activePageName, setActivePageName] = useState<string>("");
  const [activePageContent, setActivePageContent] = useState<string>("");
  const [showRightPanel, setShowRightPanel] = useState(false);

  // Ingest state
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestTarget, setIngestTarget] = useState("");
  const [ingestLog, setIngestLog] = useState<string[]>([]);
  
  // File Upload state
  const [isUploading, setIsUploading] = useState(false);

  // Load all data on mount
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      // 1. Load Wiki Pages (Returns name, size, mtime, and content)
      const resPages = await fetch("/api/files?type=wiki");
      const dataPages = await resPages.json();
      setPages(dataPages.pages || []);

      // Populate contents cache directly from the batch response
      const contents: { [key: string]: string } = {};
      if (dataPages.pages) {
        for (const p of dataPages.pages) {
          contents[p.name] = p.content || "";
        }
      }

      // Load index & log contents
      try {
        const resIdx = await fetch("/api/files?type=wiki&name=index");
        const idx = await resIdx.json();
        contents["index"] = idx.content;
      } catch {}
      try {
        const resLog = await fetch("/api/files?type=wiki&name=log");
        const log = await resLog.json();
        contents["log"] = log.content;
      } catch {}

      setPageContents(contents);

      // 2. Load Sources
      const resSources = await fetch("/api/files?type=sources");
      const dataSources = await resSources.json();
      setSources(dataSources.sources || []);

      // 3. Load Schema
      const resSchema = await fetch("/api/files?type=schema");
      const dataSchema = await resSchema.json();
      setSchema(dataSchema.schema || "");

      // 4. Load Config
      const resConfig = await fetch("/api/files?type=config");
      const dataConfig = await resConfig.json();
      setConfig(dataConfig.config || { llmProvider: "gemini", apiKey: "", model: "gemini-2.5-flash" });

    } catch (err) {
      console.error("Failed to load initial workspace data", err);
    }
  };

  const handleSelectPage = async (name: string) => {
    try {
      // Clean target name
      const cleanName = name.replace(/\.md$/, "");

      // If it is a source file, switch to sources tab
      const isSource = sources.some(s => s.name === name);
      if (isSource) {
        setActiveTab("sources");
        setShowRightPanel(false);
        return;
      }

      // If target doesn't exist, create a stub!
      const exists = pages.some(p => p.name.toLowerCase() === cleanName.toLowerCase()) || 
                     cleanName === "index" || cleanName === "log";
                     
      let content = "";
      if (!exists) {
        const createStub = confirm(`Page [[${cleanName}]] does not exist. Do you want to create a new page?`);
        if (!createStub) return;

        const dateStr = new Date().toISOString().split("T")[0];
        content = `# ${cleanName}\n\n> Category: Concept\n> Last Updated: ${dateStr}\n> Sources: \n\n*This page is a placeholder stub. Double-click Edit to add details.*`;
        await handleSavePage(cleanName, content);
      } else {
        const matchedName = pages.find(p => p.name.toLowerCase() === cleanName.toLowerCase())?.name || cleanName;
        const res = await fetch(`/api/files?type=wiki&name=${matchedName}`);
        const data = await res.json();
        content = data.content;
      }

      setActivePageName(cleanName);
      setActivePageContent(content);
      setShowRightPanel(true);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSavePage = async (name: string, content: string) => {
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "wiki", name, content })
      });
      if (!res.ok) throw new Error("Failed to save page");

      // Update state local cache
      setPageContents(prev => ({ ...prev, [name]: content }));
      if (name === activePageName) {
        setActivePageContent(content);
      }
      
      // Reload page listings
      const resPages = await fetch("/api/files?type=wiki");
      const dataPages = await resPages.json();
      setPages(dataPages.pages || []);
    } catch (e: any) {
      alert(`Save error: ${e.message}`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setIsUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/files", {
        method: "POST",
        body: formData
      });
      if (!res.ok) throw new Error("Upload failed");
      
      await loadData();
    } catch (e: any) {
      alert(`Upload error: ${e.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteSource = async (name: string) => {
    if (!confirm(`Delete raw source ${name}? This will not delete any generated wiki pages.`)) return;
    try {
      const res = await fetch(`/api/files?type=sources&name=${name}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      await loadData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleIngest = async (filename: string) => {
    setIsIngesting(true);
    setIngestTarget(filename);
    setIngestLog([`📡 Sending ${filename} to LLM Ingestion pipeline...`]);

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingestion failed");

      setIngestLog(prev => [
        ...prev,
        `✅ Ingest completed successfully!`,
        `📝 Log entry: ${data.logMsg}`,
        `📂 Pages modified: ${data.pagesTouched.join(", ") || "None"}`
      ]);

      await loadData();
    } catch (e: any) {
      setIngestLog(prev => [...prev, `❌ Error: ${e.message}`]);
    } finally {
      setIsIngesting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "config", config })
      });
      if (!res.ok) throw new Error("Failed to save configuration");
      alert("Settings saved successfully!");
      await loadData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleSaveSchema = async () => {
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "schema", content: schema })
      });
      if (!res.ok) throw new Error("Failed to save schema");
      alert("Schema saved successfully!");
      await loadData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  return (
    <div className="app-container">
      {/* Sidebar Panel */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo-icon">🕸️</div>
          <span className="logo-text">LoomWiki</span>
        </div>

        <nav className="nav-menu">
          <div
            className={`nav-item ${activeTab === "explorer" ? "active" : ""}`}
            onClick={() => setActiveTab("explorer")}
          >
            <Network size={16} />
            <span>Wiki Explorer</span>
          </div>
          <div
            className={`nav-item ${activeTab === "sources" ? "active" : ""}`}
            onClick={() => setActiveTab("sources")}
          >
            <Database size={16} />
            <span>Raw Sources</span>
          </div>
          <div
            className={`nav-item ${activeTab === "chat" ? "active" : ""}`}
            onClick={() => setActiveTab("chat")}
          >
            <MessageSquare size={16} />
            <span>Query Chat</span>
          </div>
          <div
            className={`nav-item ${activeTab === "lint" ? "active" : ""}`}
            onClick={() => setActiveTab("lint")}
          >
            <Activity size={16} />
            <span>Wiki Linter</span>
          </div>
          <div
            className={`nav-item ${activeTab === "settings" ? "active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <Settings size={16} />
            <span>Settings & Schema</span>
          </div>
        </nav>

        <div className="sidebar-footer">
          <span>📖 Pages: {pages.length}</span>
          <span>📁 Sources: {sources.length}</span>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="main-content">
        <header className="top-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="top-bar-title">
              {activeTab === "explorer" && "Interactive Wiki Network Graph"}
              {activeTab === "sources" && "Curated Raw Documents"}
              {activeTab === "chat" && "LLM Wiki Agent Query Interface"}
              {activeTab === "lint" && "Semantic Consistency Auditing"}
              {activeTab === "settings" && "Wiki Configuration & Rules"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-secondary" onClick={() => handleSelectPage("index")}>
              📖 Index
            </button>
            <button className="btn btn-secondary" onClick={() => handleSelectPage("log")}>
              📜 Log
            </button>
            <button
              className="btn btn-secondary"
              style={{ padding: "6px 10px" }}
              onClick={() => setShowRightPanel(prev => !prev)}
            >
              {showRightPanel ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
              Doc Reader
            </button>
          </div>
        </header>

        <div className="workspace-panels">
          <div className="panel-left">
            {/* Explorer Mode */}
            {activeTab === "explorer" && (
              <div style={{ display: "flex", width: "100%", height: "100%" }}>
                <div style={{ width: 220, borderRight: "1px solid hsl(var(--border-light))", display: "flex", flexDirection: "column", backgroundColor: "rgba(0,0,0,0.15)" }}>
                  <div style={{ padding: "16px 12px", borderBottom: "1px solid hsl(var(--border-light))", display: "flex", alignItems: "center", gap: 6 }}>
                    <BookOpen size={14} className="logo-text" style={{ background: "none", WebkitTextFillColor: "unset" }} />
                    <span style={{ fontSize: 12, fontWeight: 600 }}>Pages Index ({pages.length})</span>
                  </div>
                  <div style={{ flexGrow: 1, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 2 }}>
                    {pages.map((p) => (
                      <div
                        key={p.name}
                        className={`nav-item ${activePageName === p.name ? "active" : ""}`}
                        style={{ padding: "6px 10px", fontSize: 13 }}
                        onClick={() => handleSelectPage(p.name)}
                      >
                        <span>📄 {p.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ flexGrow: 1 }}>
                  <GraphView
                    pages={pages}
                    pageContents={pageContents}
                    onNodeClick={handleSelectPage}
                    activePageName={activePageName}
                  />
                </div>
              </div>
            )}

            {/* Sources Mode */}
            {activeTab === "sources" && (
              <div style={{ padding: 32, display: "flex", flexDirection: "column", gap: 24, overflowY: "auto", height: "100%" }}>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Raw Sources</h2>
                  <p style={{ fontSize: 13, color: "hsl(var(--text-secondary))" }}>
                    Drop new articles, papers, or logs here. The LLM will compile them and propagate updates across the wiki.
                  </p>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 24 }}>
                  {/* Upload and File list */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <label className="dropzone">
                      <input
                        type="file"
                        accept=".txt,.md,.pdf"
                        style={{ display: "none" }}
                        onChange={handleFileUpload}
                        disabled={isUploading}
                      />
                      <UploadCloud size={32} style={{ color: "hsl(var(--accent-purple))" }} />
                      {isUploading ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <Loader2 size={16} className="animate-spin" />
                          <span className="dropzone-text">Uploading...</span>
                        </div>
                      ) : (
                        <div>
                          <span className="dropzone-text" style={{ fontWeight: 500, color: "#fff" }}>Click to upload file</span>
                          <p style={{ fontSize: 11, color: "hsl(var(--text-muted))", marginTop: 4 }}>Supports PDF, TXT, MD</p>
                        </div>
                      )}
                    </label>

                    <div style={{ backgroundColor: "hsl(var(--bg-panel))", border: "1px solid hsl(var(--border-light))", borderRadius: 8, overflow: "hidden" }}>
                      <div style={{ padding: "12px 16px", borderBottom: "1px solid hsl(var(--border-light))", backgroundColor: "rgba(255,255,255,0.01)", fontSize: 13, fontWeight: 600 }}>
                        Uploaded Files
                      </div>
                      {sources.length === 0 ? (
                        <div style={{ padding: 32, textAlign: "center", color: "hsl(var(--text-muted))", fontSize: 13 }}>
                          No sources uploaded yet.
                        </div>
                      ) : (
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                          <tbody>
                            {sources.map((src) => (
                              <tr key={src.name} style={{ borderBottom: "1px solid hsl(var(--border-light))" }}>
                                <td style={{ padding: "12px 16px", color: "#fff" }}>📄 {src.name}</td>
                                <td style={{ padding: "12px 16px", color: "hsl(var(--text-muted))" }}>
                                  {(src.size / 1024).toFixed(1)} KB
                                </td>
                                <td style={{ padding: "12px 16px", textAlign: "right" }}>
                                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                                    <button
                                      className="btn btn-primary"
                                      style={{ padding: "4px 8px", fontSize: 11 }}
                                      onClick={() => handleIngest(src.name)}
                                      disabled={isIngesting}
                                    >
                                      Compile / Ingest
                                    </button>
                                    <button
                                      className="btn btn-danger"
                                      style={{ padding: 4 }}
                                      onClick={() => handleDeleteSource(src.name)}
                                      disabled={isIngesting}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>

                  {/* Ingestion Console */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ backgroundColor: "hsl(var(--bg-panel))", border: "1px solid hsl(var(--border-light))", borderRadius: 8, height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                      <div style={{ padding: "12px 16px", borderBottom: "1px solid hsl(var(--border-light))", backgroundColor: "rgba(255,255,255,0.01)", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                        <Terminal size={14} style={{ color: "hsl(var(--accent-cyan))" }} />
                        Ingest Console
                      </div>
                      <div style={{ flexGrow: 1, padding: 16, overflowY: "auto", fontFamily: "var(--font-mono)", fontSize: 12, display: "flex", flexDirection: "column", gap: 8, backgroundColor: "#090d16" }}>
                        {isIngesting && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--accent-purple))" }}>
                            <Loader2 size={12} className="animate-spin" />
                            <span>Processing {ingestTarget}...</span>
                          </div>
                        )}
                        {ingestLog.length === 0 && !isIngesting && (
                          <span style={{ color: "hsl(var(--text-muted))" }}>Waiting for ingestion...</span>
                        )}
                        {ingestLog.map((logLine, idx) => (
                          <div key={idx} style={{ color: logLine.startsWith("❌") ? "#ef4444" : (logLine.startsWith("✅") ? "#10b981" : "#e5e7eb") }}>
                            {logLine}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Chat Mode */}
            {activeTab === "chat" && (
              <ChatInterface
                onNavigate={handleSelectPage}
                onSaveSynthesis={handleSavePage}
              />
            )}

            {/* Linter Mode */}
            {activeTab === "lint" && (
              <Linter onNavigate={handleSelectPage} />
            )}

            {/* Settings Mode */}
            {activeTab === "settings" && (
              <div style={{ padding: 32, display: "flex", flexDirection: "column", gap: 24, overflowY: "auto", height: "100%" }}>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>App Configurations</h2>
                  <p style={{ fontSize: 13, color: "hsl(var(--text-secondary))" }}>
                    Configure the LLM API settings and the schema instructions governing wiki changes.
                  </p>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 32 }}>
                  {/* Settings form */}
                  <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: 16, backgroundColor: "hsl(var(--bg-panel))", padding: 24, borderRadius: 8, border: "1px solid hsl(var(--border-light))", height: "fit-content" }}>
                    <div style={{ fontSize: 14, fontWeight: 600, borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: 8, marginBottom: 8 }}>
                      API Credentials
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <label style={{ fontSize: 12, color: "hsl(var(--text-secondary))" }}>LLM Provider</label>
                      <select
                        className="select-field"
                        value={config.llmProvider}
                        onChange={(e) => {
                          const prov = e.target.value;
                          const defaultModels: any = {
                            gemini: "gemini-2.5-flash",
                            openai: "gpt-4o-mini",
                            anthropic: "claude-3-5-sonnet-20241022",
                            ollama: "llama3"
                          };
                          setConfig((prev: any) => ({ ...prev, llmProvider: prov, model: defaultModels[prov] || "" }));
                        }}
                      >
                        <option value="gemini">Google Gemini</option>
                        <option value="openai">OpenAI GPT</option>
                        <option value="anthropic">Anthropic Claude</option>
                        <option value="ollama">Ollama (Local)</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <label style={{ fontSize: 12, color: "hsl(var(--text-secondary))" }}>API Key (or env variable)</label>
                      <input
                        type="password"
                        className="input-field"
                        placeholder="••••••••••••••••"
                        value={config.apiKey}
                        onChange={(e) => setConfig((prev: any) => ({ ...prev, apiKey: e.target.value }))}
                      />
                      <span style={{ fontSize: 10, color: "hsl(var(--text-muted))" }}>
                        Leave blank to use environment variables (`GEMINI_API_KEY`, `OPENAI_API_KEY`).
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <label style={{ fontSize: 12, color: "hsl(var(--text-secondary))" }}>Model Name</label>
                      <input
                        type="text"
                        className="input-field"
                        value={config.model}
                        onChange={(e) => setConfig((prev: any) => ({ ...prev, model: e.target.value }))}
                      />
                    </div>

                    {config.llmProvider === "ollama" && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <label style={{ fontSize: 12, color: "hsl(var(--text-secondary))" }}>Base URL</label>
                        <input
                          type="text"
                          className="input-field"
                          placeholder="http://127.0.0.1:11434"
                          value={config.baseUrl || ""}
                          onChange={(e) => setConfig((prev: any) => ({ ...prev, baseUrl: e.target.value }))}
                        />
                      </div>
                    )}

                    <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>
                      Save API Config
                    </button>
                  </form>

                  {/* Schema editor */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>Wiki Schema & Instructions (schema.md)</div>
                      <button className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: 12 }} onClick={handleSaveSchema}>
                        Save Schema
                      </button>
                    </div>
                    <textarea
                      className="input-field"
                      style={{
                        height: 400,
                        fontFamily: "var(--font-mono)",
                        fontSize: "12px",
                        resize: "vertical",
                        padding: "16px",
                        backgroundColor: "hsl(var(--bg-panel))"
                      }}
                      value={schema}
                      onChange={(e) => setSchema(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Sliding Panel (Doc Reader) */}
          <div className={`panel-right ${showRightPanel ? "" : "collapsed"}`}>
            {activePageName ? (
              <DocViewer
                name={activePageName}
                content={activePageContent}
                onSave={handleSavePage}
                onNavigate={handleSelectPage}
              />
            ) : (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", padding: 32, textAlign: "center", color: "hsl(var(--text-muted))" }}>
                <div>
                  <BookOpen size={32} style={{ marginBottom: 12, opacity: 0.3 }} />
                  <p style={{ fontSize: 13 }}>No active document selected.</p>
                  <p style={{ fontSize: 11, marginTop: 4 }}>Select a page from the graph network or list to read.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
