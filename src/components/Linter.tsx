"use client";

import React, { useState } from "react";
import { ShieldAlert, AlertTriangle, Info, RefreshCw, Loader2, ArrowRight } from "lucide-react";

interface DeadLink {
  from: string;
  to: string;
}

interface Suggestion {
  type: "contradiction" | "stale_claim" | "gap";
  severity: "high" | "medium" | "low";
  pages: string[];
  title: string;
  description: string;
}

interface LinterProps {
  onNavigate: (name: string) => void;
}

export default function Linter({ onNavigate }: LinterProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [deadLinks, setDeadLinks] = useState<DeadLink[]>([]);
  const [orphans, setOrphans] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  const handleScan = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/lint", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lint scan failed");

      setDeadLinks(data.deadLinks || []);
      setOrphans(data.orphans || []);
      setSuggestions(data.suggestions || []);
      setHasScanned(true);
    } catch (e: any) {
      alert(`Lint error: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "high":
        return <ShieldAlert size={16} style={{ color: "#ef4444" }} />;
      case "medium":
        return <AlertTriangle size={16} style={{ color: "#f59e0b" }} />;
      default:
        return <Info size={16} style={{ color: "#3b82f6" }} />;
    }
  };

  return (
    <div className="linter-container">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Wiki Health Linter</h2>
          <p style={{ fontSize: 13, color: "hsl(var(--text-secondary))", marginTop: 4 }}>
            Scan the wiki for broken links, orphan pages, stale claims, and contradictory facts.
          </p>
        </div>
        <button className="btn btn-primary" onClick={handleScan} disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Scanning...
            </>
          ) : (
            <>
              <RefreshCw size={14} /> Run Health Scan
            </>
          )}
        </button>
      </div>

      {!hasScanned && !isLoading && (
        <div style={{ padding: "40px 20px", textAlign: "center", border: "1px dashed hsl(var(--border-light))", borderRadius: 10 }}>
          <p style={{ color: "hsl(var(--text-muted))" }}>No scan results yet. Click "Run Health Scan" to start checking wiki integrity.</p>
        </div>
      )}

      {hasScanned && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Structural Integrity Panel */}
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
              Structural Issues
              <span className="severity-tag severity-high" style={{ fontSize: 10 }}>
                {deadLinks.length + orphans.length} Issues Found
              </span>
            </h3>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {/* Dead Links card */}
              <div className="lint-card" style={{ flexGrow: 1 }}>
                <span className="lint-title" style={{ color: "#ef4444" }}>Broken Links ({deadLinks.length})</span>
                {deadLinks.length === 0 ? (
                  <p className="lint-desc">No dead links found! Excellent job maintaining page references.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 200, overflowY: "auto", marginTop: 8 }}>
                    {deadLinks.map((link, idx) => (
                      <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, backgroundColor: "rgba(0,0,0,0.15)", padding: "6px 10px", borderRadius: 4 }}>
                        <div>
                          <span className="wiki-link" onClick={() => onNavigate(link.from)}>{link.from}</span>
                          <ArrowRight size={10} style={{ margin: "0 6px" }} />
                          <span style={{ color: "hsl(var(--accent-pink))", textDecoration: "line-through" }}>{link.to}</span>
                        </div>
                        <button className="btn btn-secondary" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => onNavigate(link.from)}>
                          Fix
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Orphan Pages card */}
              <div className="lint-card" style={{ flexGrow: 1 }}>
                <span className="lint-title" style={{ color: "#f59e0b" }}>Orphan Pages ({orphans.length})</span>
                {orphans.length === 0 ? (
                  <p className="lint-desc">All pages are linked from at least one other page!</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 200, overflowY: "auto", marginTop: 8 }}>
                    {orphans.map((orphan, idx) => (
                      <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, backgroundColor: "rgba(0,0,0,0.15)", padding: "6px 10px", borderRadius: 4 }}>
                        <span className="wiki-link" onClick={() => onNavigate(orphan)}>{orphan}</span>
                        <button className="btn btn-secondary" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => onNavigate("index")}>
                          Add to Index
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Semantic Analysis Panel */}
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Semantic & Fact Audits ({suggestions.length})</h3>
            {suggestions.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", backgroundColor: "hsl(var(--bg-panel))", borderRadius: 8, border: "1px solid hsl(var(--border-light))" }}>
                <p style={{ color: "hsl(var(--text-muted))", fontSize: 13 }}>No contradictions, stale claims, or major gaps found by the LLM auditor.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {suggestions.map((sug, idx) => (
                  <div key={idx} className="lint-card">
                    <div className="lint-card-header">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {getSeverityIcon(sug.severity)}
                        <span className="lint-title" style={{ fontWeight: 600 }}>{sug.title}</span>
                      </div>
                      <span className={`severity-tag severity-${sug.severity}`}>
                        {sug.type.replace("_", " ")}
                      </span>
                    </div>
                    <p className="lint-desc">{sug.description}</p>
                    {sug.pages && sug.pages.length > 0 && (
                      <div className="lint-affected">
                        <span style={{ fontSize: 11, color: "hsl(var(--text-muted))", alignSelf: "center" }}>Involved Pages:</span>
                        {sug.pages.map(p => (
                          <span key={p} className="wiki-link" style={{ fontSize: 11 }} onClick={() => onNavigate(p)}>
                            [[{p}]]
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
