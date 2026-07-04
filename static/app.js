
let graph = null;
let addNodeMode = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

async function fetchGraph() {
  const res = await fetch("/api/graph");
  const data = await res.json();
  graph = data;
  renderGraph();
  populateSelectors();
  updateAdjacencyList();
}

function populateSelectors() {
  const nodes = graph.nodes.map(n => n.name);
  const selects = ["#start", "#goal", "#edge-a", "#edge-b"].map($);
  selects.forEach(sel => {
    sel.innerHTML = "";
    nodes.forEach(n => sel.append(new Option(n, n)));
  });
}

function updateAdjacencyList() {
  const adj = graph.adjacency;
  const lines = Object.keys(adj).sort().map(k => `${k}: [${adj[k].join(", ")}]`);
  $("#adj").textContent = lines.join("\\n");
}

function svgClear(svg) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
}

function renderGraph() {
  const svg = $("#map");
  svgClear(svg);

  // draw edges
  for (const [a,b] of graph.edges) {
    const pa = graph.nodes.find(n => n.name === a);
    const pb = graph.nodes.find(n => n.name === b);
    if (!pa || !pb) continue;
    const line = document.createElementNS("http://www.w3.org/2000/svg","line");
    line.setAttribute("x1", pa.x || 0);
    line.setAttribute("y1", pa.y || 0);
    line.setAttribute("x2", pb.x || 0);
    line.setAttribute("y2", pb.y || 0);
    line.classList.add("edge");
    line.dataset.key = [a,b].sort().join("::");
    svg.appendChild(line);
  }

  // draw nodes + labels
  for (const n of graph.nodes) {
    const g = document.createElementNS("http://www.w3.org/2000/svg","g");
    g.setAttribute("transform", `translate(${n.x||0}, ${n.y||0})`);

    const circle = document.createElementNS("http://www.w3.org/2000/svg","circle");
    circle.setAttribute("r", 16);
    circle.classList.add("node");
    circle.dataset.name = n.name;
    g.appendChild(circle);

    const label = document.createElementNS("http://www.w3.org/2000/svg","text");
    label.textContent = n.name;
    label.classList.add("node-label");
    g.appendChild(label);

    svg.appendChild(g);
  }
}
function clearPathOverlay() {
  const svg = $("#map");
  const old = svg.querySelector("#path-arrows");
  if (old) old.remove();
}
function clearHighlights() {
  $$(".node").forEach(n => n.classList.remove("highlight"));
  $$(".edge").forEach(e => e.classList.remove("highlight"));
  clearPathOverlay(); 
}

async function runBfs() {
  clearHighlights();
  const start = $("#start").value;
  const goal = $("#goal").value;
  const res = await fetch("/api/bfs", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({start, goal})
  });
  const data = await res.json();
  if (!data.path || data.path.length === 0) {
    $("#result").textContent = "Route: No path found";
    return;
  }
  $("#result").textContent = `Route: ${data.path.join(" → ")} (hops: ${data.hops})`;

    // highlight nodes
  const pathSet = new Set(data.path);
  $$(".node").forEach(n => { if (pathSet.has(n.dataset.name)) n.classList.add("highlight"); });

  // highlight edges along path (keeps your existing thicker red lines)
  for (let i = 0; i < data.path.length - 1; i++) {
    const key = [data.path[i], data.path[i+1]].sort().join("::");
    const edge = $$(".edge").find(e => e.dataset.key === key);
    if (edge) edge.classList.add("highlight");
  }

  // --- New: overlay explicit arrows and numbered step labels ---
  const svg = $("#map");
  const overlay = document.createElementNS("http://www.w3.org/2000/svg", "g");
  overlay.setAttribute("id", "path-arrows");
  svg.appendChild(overlay);

  // Quick lookup for node positions
  const pos = {};
  for (const n of graph.nodes) pos[n.name] = { x: n.x || 0, y: n.y || 0 };

  // Draw arrows in the direction start -> goal and step numbers 1..hops
  for (let i = 0; i < data.path.length - 1; i++) {
    const u = data.path[i], v = data.path[i+1];
    const { x: x1, y: y1 } = pos[u];
    const { x: x2, y: y2 } = pos[v];

    // Slightly shorten the arrow so the head doesn't cover the node circle
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const shrink = 18; // ~ node radius + a touch
    const sx1 = x1 + (shrink * dx / len);
    const sy1 = y1 + (shrink * dy / len);
    const sx2 = x2 - (shrink * dx / len);
    const sy2 = y2 - (shrink * dy / len);

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", sx1);
    line.setAttribute("y1", sy1);
    line.setAttribute("x2", sx2);
    line.setAttribute("y2", sy2);
    line.setAttribute("class", "arrow-edge");
    line.setAttribute("marker-end", "url(#arrowhead-red)");
    overlay.appendChild(line);

    // Step label (1-based) at midpoint
    const mx = (sx1 + sx2) / 2;
    const my = (sy1 + sy2) / 2;
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", mx);
    label.setAttribute("y", my);
    label.setAttribute("class", "step-label");
    label.textContent = String(i + 1);
    overlay.appendChild(label);
  }

  // --- New: explain why it's shortest (concise BFS argument) ---
  const hops = data.hops ?? (data.path.length ? data.path.length - 1 : 0);
  $("#reason").textContent =
    `Why shortest: BFS explores the graph in “layers” of increasing distance from ${start}. `
    + `The goal ${goal} was first reached at layer ${hops}. `
    + `Any route with fewer than ${hops} road hops would have appeared in an earlier layer, `
    + `which never happened — so ${data.path.join(" → ")} is minimal by hop count.`;


}

function toggleNodeMode() {
  addNodeMode = !addNodeMode;
  $("#btn-node-mode").textContent = addNodeMode ? "Click on map to place (ON)" : "Click on map to place";
  $("#mode-indicator").textContent = addNodeMode ? "Add-node mode: click on the map to place your node." : "Click “Click on map to place” to add a node.";
}

async function addNodeAt(x, y) {
  const name = $("#node-name").value.trim();
  if (!name) {
    alert("Enter a node name first (e.g., A1)");
    return;
  }
  const res = await fetch("/api/add_node", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({name, x, y})
  });
  const data = await res.json();
  if (!data.ok) {
    alert(data.error || "Failed to add node");
    return;
  }
  $("#node-name").value = "";
  graph = data.graph;
  renderGraph();
  populateSelectors();
  updateAdjacencyList();
}

async function addEdge() {
  const a = $("#edge-a").value;
  const b = $("#edge-b").value;
  const res = await fetch("/api/add_edge", {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({a, b})
  });
  const data = await res.json();
  if (!data.ok) {
    alert(data.error || "Failed to add edge");
    return;
  }
  graph = data.graph;
  renderGraph();
  updateAdjacencyList();
}

async function resetMap() {
  const res = await fetch("/api/reset", { method: "POST" });
  const data = await res.json();
  graph = data.graph;
  $("#result").textContent = "Route: —";
  renderGraph();
  populateSelectors();
  updateAdjacencyList();
}

// Event listeners
window.addEventListener("DOMContentLoaded", () => {
  fetchGraph();

  $("#btn-bfs").addEventListener("click", runBfs);
  $("#btn-add-edge").addEventListener("click", addEdge);
  $("#btn-node-mode").addEventListener("click", toggleNodeMode);
  $("#btn-reset").addEventListener("click", resetMap);

  $("#map").addEventListener("click", (evt) => {
    if (!addNodeMode) return;
    const svg = evt.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const ctm = svg.getScreenCTM().inverse();
    const p = pt.matrixTransform(ctm);
    addNodeAt(Math.round(p.x), Math.round(p.y));
    addNodeMode = false;
    $("#btn-node-mode").textContent = "Click on map to place";
    $("#mode-indicator").textContent = "Click “Click on map to place” to add a node.";
  });
});
