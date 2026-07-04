
from flask import Flask, render_template, request, jsonify
from collections import defaultdict, deque

app = Flask(__name__)

# -----------------------------
# Graph model (Adjacency List)
# -----------------------------
class Graph:
    def __init__(self):
        self.adj = defaultdict(set)
        self.pos = {}  # optional: store positions for simple SVG rendering

    def add_node(self, name, x=None, y=None):
        _ = self.adj[name]  # ensure key exists
        if x is not None and y is not None:
            self.pos[name] = {"x": float(x), "y": float(y)}

    def add_edge(self, a, b):
        if a == b:
            return
        if a not in self.adj or b not in self.adj:
            return
        self.adj[a].add(b)
        self.adj[b].add(a)

    def remove_edge(self, a, b):
        self.adj[a].discard(b)
        self.adj[b].discard(a)

    def remove_node(self, name):
        for nbr in list(self.adj[name]):
            self.adj[nbr].discard(name)
        if name in self.adj:
            del self.adj[name]
        if name in self.pos:
            del self.pos[name]

    def nodes(self):
        return sorted(self.adj.keys())

    def neighbors(self, name):
        return self.adj.get(name, set())

    def as_dict(self):
        # For JSON responses
        return {
            "nodes": [{"name": n, **self.pos.get(n, {})} for n in self.nodes()],
            "edges": sorted([tuple(sorted((a, b))) for a in self.adj for b in self.adj[a] if a < b]),
            "adjacency": {n: sorted(list(neigh)) for n, neigh in self.adj.items()},
        }


# -----------------------------
# BFS shortest path (unweighted)
# -----------------------------
def bfs_shortest_path(graph: Graph, start: str, goal: str):
    if start not in graph.adj or goal not in graph.adj:
        return []
    if start == goal:
        return [start]

    q = deque([start])
    visited = {start}
    parent = {start: None}

    while q:
        u = q.popleft()
        for v in graph.neighbors(u):
            if v not in visited:
                visited.add(v)
                parent[v] = u
                if v == goal:
                    path = [v]
                    while parent[path[-1]] is not None:
                        path.append(parent[path[-1]])
                    path.reverse()
                    return path
                q.append(v)
    return []

# -----------------------------
# Build demo city (same layout as PyQt)
# -----------------------------
graph = Graph()

def load_demo_city():
    demo_nodes = [
        ("A", 120, 120), ("B", 320, 120), ("C", 520, 120),
        ("D", 120, 260), ("E", 320, 260), ("F", 520, 260),
        ("G", 120, 420), ("H", 320, 420), ("I", 520, 420),
    ]
    for name, x, y in demo_nodes:
        graph.add_node(name, x, y)

    roads = [
        ("A","B"),("B","C"),
        ("D","E"),("E","F"),
        ("G","H"),("H","I"),
        ("A","D"),("D","G"),
        ("B","E"),("E","H"),
        ("C","F"),("F","I"),
        ("B","D"),("E","C"),("H","F")
    ]
    for a,b in roads:
        graph.add_edge(a,b)

load_demo_city()

# -----------------------------
# Routes
# -----------------------------
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/graph", methods=["GET"])
def api_graph():
    return jsonify(graph.as_dict())

@app.route("/api/remove_node", methods=["POST"])
def api_remove_node():
    data = request.get_json(force=True)
    name = data.get("name", "").strip()
    if name not in graph.adj:
        return jsonify({"ok": False, "error": "Unknown node"}), 400
    graph.remove_node(name)
    return jsonify({"ok": True, "graph": graph.as_dict()})




@app.route("/api/add_node", methods=["POST"])
def api_add_node():
    data = request.get_json(force=True)
    name = data.get("name", "").strip()
    x = data.get("x", None)
    y = data.get("y", None)
    if not name:
        return jsonify({"ok": False, "error": "Missing node name"}), 400
    if name in graph.adj:
        return jsonify({"ok": False, "error": "Node already exists"}), 400
    graph.add_node(name, x, y)
    return jsonify({"ok": True, "graph": graph.as_dict()})

@app.route("/api/add_edge", methods=["POST"])
def api_add_edge():
    data = request.get_json(force=True)
    a = data.get("a", "").strip()
    b = data.get("b", "").strip()
    if not a or not b:
        return jsonify({"ok": False, "error": "Missing endpoints"}), 400
    if a not in graph.adj or b not in graph.adj:
        return jsonify({"ok": False, "error": "Unknown node(s)"}), 400
    graph.add_edge(a, b)
    return jsonify({"ok": True, "graph": graph.as_dict()})

@app.route("/api/bfs", methods=["POST"])
def api_bfs():
    data = request.get_json(force=True)
    start = data.get("start")
    goal = data.get("goal")
    path = bfs_shortest_path(graph, start, goal)
    return jsonify({
        "ok": True,
        "path": path,
        "hops": max(0, len(path)-1) if path else None
    })

@app.route("/api/reset", methods=["POST"])
def api_reset():
    global graph
    graph = Graph()
    load_demo_city()
    return jsonify({"ok": True, "graph": graph.as_dict()})

if __name__ == "__main__":
    # Development server
    app.run(host="0.0.0.0", port=5000, debug=True)
