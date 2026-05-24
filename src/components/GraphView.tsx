"use client";

import React, { useRef, useEffect, useState } from "react";
import { Maximize2, Minimize2, ZoomIn, ZoomOut, RefreshCw } from "lucide-react";

interface Node {
  id: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  isGhost?: boolean;
}

interface Link {
  source: string;
  target: string;
}

interface GraphViewProps {
  pages: { name: string }[];
  pageContents: { [key: string]: string };
  onNodeClick: (name: string) => void;
  activePageName?: string;
}

export default function GraphView({ pages, pageContents, onNodeClick, activePageName }: GraphViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<Node | null>(null);
  const [dimensions, setDimensions] = useState({ width: 600, height: 400 });

  const stateRef = useRef({
    nodes: [] as Node[],
    links: [] as Link[],
    zoom: 1,
    offset: { x: 0, y: 0 },
    draggedNode: null as Node | null,
    hoveredNode: null as Node | null,
    isPanning: false,
    panStart: { x: 0, y: 0 },
    activePageName: activePageName,
    isSimulating: false
  });

  // Track state in refs for physics loop to avoid stale values
  useEffect(() => {
    stateRef.current.zoom = zoom;
    stateRef.current.offset = offset;
    stateRef.current.hoveredNode = hoveredNode;
    stateRef.current.activePageName = activePageName;
    startSim();
  }, [zoom, offset, hoveredNode, activePageName]);

  // Handle Resize
  useEffect(() => {
    if (!containerRef.current) return;
    const resizeObserver = new ResizeObserver(entries => {
      for (let entry of entries) {
        setDimensions({
          width: entry.contentRect.width,
          height: entry.contentRect.height
        });
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  const startSim = () => {
    if (stateRef.current.isSimulating) return;
    stateRef.current.isSimulating = true;

    let animationFrameId: number;

    const tick = () => {
      const currentNodes = stateRef.current.nodes;
      const currentLinks = stateRef.current.links;
      
      const canvas = canvasRef.current;
      if (!canvas) {
        stateRef.current.isSimulating = false;
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        stateRef.current.isSimulating = false;
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      const center = { x: width / 2, y: height / 2 };

      // Physics constants
      const kRepulsion = 1500;
      const kAttraction = 0.04;
      const lengthRest = 80;
      const kCenter = 0.01;

      // 1. Calculate Repulsion Forces
      for (let i = 0; i < currentNodes.length; i++) {
        const n1 = currentNodes[i];
        for (let j = i + 1; j < currentNodes.length; j++) {
          const n2 = currentNodes[j];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const distSq = dx * dx + dy * dy || 1;
          const dist = Math.sqrt(distSq);
          
          if (dist < 400) {
            const force = kRepulsion / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;

            n1.vx -= fx;
            n1.vy -= fy;
            n2.vx += fx;
            n2.vy += fy;
          }
        }
      }

      // 2. Calculate Attraction Forces
      for (const link of currentLinks) {
        const sourceNode = currentNodes.find(n => n.id === link.source);
        const targetNode = currentNodes.find(n => n.id === link.target);
        if (!sourceNode || !targetNode) continue;

        const dx = targetNode.x - sourceNode.x;
        const dy = targetNode.y - sourceNode.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = kAttraction * (dist - lengthRest);
        
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        sourceNode.vx += fx;
        sourceNode.vy += fy;
        targetNode.vx -= fx;
        targetNode.vy -= fy;
      }

      // 3. Central Gravity
      for (const node of currentNodes) {
        const dx = center.x - node.x;
        const dy = center.y - node.y;
        node.vx += dx * kCenter;
        node.vy += dy * kCenter;
      }

      // 4. Update Node Positions & Calculate Total Energy
      let totalEnergy = 0;
      for (const node of currentNodes) {
        if (node === stateRef.current.draggedNode) {
          node.vx = 0;
          node.vy = 0;
          continue;
        }

        node.vx *= 0.82;
        node.vy *= 0.82;
        node.x += node.vx;
        node.y += node.vy;

        totalEnergy += Math.abs(node.vx) + Math.abs(node.vy);
      }

      // 5. Draw Everything
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      
      ctx.translate(stateRef.current.offset.x, stateRef.current.offset.y);
      ctx.scale(stateRef.current.zoom, stateRef.current.zoom);

      // Draw Edges
      ctx.lineWidth = 1;
      for (const link of currentLinks) {
        const s = currentNodes.find(n => n.id === link.source);
        const t = currentNodes.find(n => n.id === link.target);
        if (!s || !t) continue;

        const hoverNode = stateRef.current.hoveredNode;
        let isHighlighted = true;
        if (hoverNode) {
          isHighlighted = s.id === hoverNode.id || t.id === hoverNode.id;
        }

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = isHighlighted 
          ? "rgba(139, 92, 246, 0.45)"
          : "rgba(255, 255, 255, 0.05)";
        ctx.stroke();
      }

      // Draw Nodes
      for (const node of currentNodes) {
        const hoverNode = stateRef.current.hoveredNode;
        let isDimmed = false;
        let isDirectConnection = false;
        
        if (hoverNode) {
          isDimmed = true;
          if (node.id === hoverNode.id) {
            isDimmed = false;
          } else {
            const connected = currentLinks.some(
              l => (l.source === hoverNode.id && l.target === node.id) ||
                   (l.source === node.id && l.target === hoverNode.id)
            );
            if (connected) {
              isDimmed = false;
              isDirectConnection = true;
            }
          }
        }

        const activeName = stateRef.current.activePageName;
        ctx.shadowBlur = node.id === activeName ? 15 : (isDirectConnection ? 8 : 0);
        ctx.shadowColor = node.color;

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + (node.id === activeName ? 2 : 0), 0, Math.PI * 2);
        ctx.fillStyle = node.color;
        ctx.globalAlpha = isDimmed ? 0.25 : 1;
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.font = node.id === activeName ? "600 12px Outfit, sans-serif" : "400 10px Outfit, sans-serif";
        ctx.fillStyle = node.id === activeName ? "#ffffff" : "#94a3b8";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(node.label, node.x, node.y + node.radius + 6);
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      const isDragging = !!stateRef.current.draggedNode;
      const isPanning = stateRef.current.isPanning;

      if (totalEnergy > 0.05 || isDragging || isPanning) {
        animationFrameId = requestAnimationFrame(tick);
      } else {
        stateRef.current.isSimulating = false;
      }
    };

    animationFrameId = requestAnimationFrame(tick);
  };

  // Parse Pages and Build Graph Structure
  useEffect(() => {
    const pageNames = pages.map(p => p.name);
    
    // Create new nodes or keep existing node positions
    const existingMap = new Map(stateRef.current.nodes.map(n => [n.id, n]));
    const newNodes: Node[] = pageNames.map((name, index) => {
      const existing = existingMap.get(name);
      
      // Determine colors based on categories
      let color = "#8b5cf6"; // Default Accents purple
      const content = pageContents[name] || "";
      if (content.includes("Category: Concept")) color = "#06b6d4"; // Cyan
      else if (content.includes("Category: Entity")) color = "#ec4899"; // Pink
      else if (content.includes("Category: Synthesis")) color = "#10b981"; // Green
      else if (content.includes("Category: Person")) color = "#f59e0b"; // Orange

      // Highlight active node
      if (name === activePageName) {
        color = "#ffffff";
      }

      if (existing) {
        return { ...existing, color };
      }

      // Spread nodes in circle initially
      const angle = (index / (pageNames.length || 1)) * Math.PI * 2;
      const radius = 100 + Math.random() * 50;
      return {
        id: name,
        label: name,
        x: dimensions.width / 2 + Math.cos(angle) * radius,
        y: dimensions.height / 2 + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        radius: name === activePageName ? 8 : 6,
        color
      };
    });

    // Parse links
    const newLinks: Link[] = [];
    const linkRegex = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g;

    pageNames.forEach(source => {
      const content = pageContents[source] || "";
      let match;
      linkRegex.lastIndex = 0;
      while ((match = linkRegex.exec(content)) !== null) {
        const target = match[1].trim();
        // Skip log, index or external references
        if (target.toLowerCase() === "index" || target.toLowerCase() === "log") continue;

        // Verify target exists in pageNames
        const matchTarget = pageNames.find(name => name.toLowerCase() === target.toLowerCase());
        if (matchTarget && matchTarget !== source) {
          // Prevent duplicates
          const exists = newLinks.some(
            l => (l.source === source && l.target === matchTarget) || 
                 (l.source === matchTarget && l.target === source)
          );
          if (!exists) {
            newLinks.push({ source, target: matchTarget });
          }
        }
      }
    });

    setNodes(newNodes);
    setLinks(newLinks);
    stateRef.current.nodes = newNodes;
    stateRef.current.links = newLinks;
    startSim();
  }, [pages, pageContents, activePageName, dimensions.width, dimensions.height]);

  // Start simulation on initial mount and handle clean up
  useEffect(() => {
    startSim();
    return () => {
      stateRef.current.isSimulating = false;
    };
  }, []);

  // Mouse event utility: get canvas coords from client event
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    
    // Reverse zoom and offset
    const x = (clientX - offset.x) / zoom;
    const y = (clientY - offset.y) / zoom;
    return { x, y };
  };

  // Mouse interactions
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);

    // Check hit on nodes
    const clickedNode = stateRef.current.nodes.find(node => {
      const dx = node.x - x;
      const dy = node.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      return dist <= node.radius + 12; // Extra padding for easier clicking
    });

    if (clickedNode) {
      stateRef.current.draggedNode = clickedNode;
    } else {
      // Pan background
      stateRef.current.isPanning = true;
      stateRef.current.panStart = { x: e.clientX - offset.x, y: e.clientY - offset.y };
    }
    startSim();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);

    if (stateRef.current.draggedNode) {
      // Drag node
      const n = stateRef.current.draggedNode;
      n.x = x;
      n.y = y;
      startSim();
    } else if (stateRef.current.isPanning) {
      // Pan camera
      setOffset({
        x: e.clientX - stateRef.current.panStart.x,
        y: e.clientY - stateRef.current.panStart.y
      });
      startSim();
    } else {
      // Check hover
      const hovered = stateRef.current.nodes.find(node => {
        const dx = node.x - x;
        const dy = node.y - y;
        return Math.sqrt(dx * dx + dy * dy) <= node.radius + 10;
      });
      setHoveredNode(hovered || null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (stateRef.current.draggedNode) {
      const n = stateRef.current.draggedNode;
      stateRef.current.draggedNode = null;
      
      // Open page on simple click (if drag was tiny)
      const { x, y } = getCanvasCoords(e);
      const dx = n.x - x;
      const dy = n.y - y;
      if (Math.sqrt(dx * dx + dy * dy) < 5) {
        onNodeClick(n.id);
      }
    }
    stateRef.current.isPanning = false;
  };

  const handleZoom = (factor: number) => {
    setZoom(prev => Math.max(0.2, Math.min(4, prev * factor)));
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    // Reset positions to spread out
    const width = dimensions.width;
    const height = dimensions.height;
    stateRef.current.nodes.forEach((node, index) => {
      const angle = (index / (stateRef.current.nodes.length || 1)) * Math.PI * 2;
      node.x = width / 2 + Math.cos(angle) * 120;
      node.y = height / 2 + Math.sin(angle) * 120;
      node.vx = 0;
      node.vy = 0;
    });
    startSim();
  };

  return (
    <div ref={containerRef} className="graph-container">
      <canvas
        ref={canvasRef}
        width={dimensions.width}
        height={dimensions.height}
        className="graph-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      />
      <div className="graph-toolbar">
        <button className="btn btn-secondary" style={{ padding: 6 }} onClick={() => handleZoom(1.25)} title="Zoom In">
          <ZoomIn size={16} />
        </button>
        <button className="btn btn-secondary" style={{ padding: 6 }} onClick={() => handleZoom(0.8)} title="Zoom Out">
          <ZoomOut size={16} />
        </button>
        <button className="btn btn-secondary" style={{ padding: 6 }} onClick={handleReset} title="Recenter Graph">
          <RefreshCw size={16} />
        </button>
      </div>
    </div>
  );
}
