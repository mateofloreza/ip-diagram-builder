# IP Planning Diagram Builder

A browser-based network/IP planning diagram builder for solution architects.
Generates clean bus-matrix diagrams suitable for design documents, modelled
after draw.io-style layouts rather than Mermaid graphs.

## Features

- Bus-matrix diagram: horizontal network lines, vertical per-node drops, intersection dots
- YAML and JSON import — define topology in a simple human-editable file
- PNG and SVG export with white background (print-ready)
- Sidebar with per-network editing (CIDR, VLAN, MTU, color, routeable)
- Fully offline — no backend, no external API

---

## Development

### Prerequisites

- Node.js 18+
- npm 9+

### Run locally

```bash
cd ip-diagram-builder
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

### Build

```bash
npm run build
# Output is in dist/
```

---

## YAML import format

Create a `.yaml` file and import it via the **Import YAML** button in the sidebar.

```yaml
version: "1.0"

nodes:
  - role: infra
    count: 1
    networks: [pxe, oam, bmc, public-api, internal-api, underlay]

  - role: control
    count: 3
    networks: [pxe, oam, bmc, public-api, internal-api, underlay]

  - role: compute
    count: 3
    networks: [pxe, oam, bmc, internal-api, underlay]

  - role: storage
    count: 3
    networks: [pxe, oam, bmc, storage-access, storage-replication]

networks:
  - id: oam
    name: OAM
    cidr: 10.1.0.0/24
    vlan: 100
    mtu: 1500
    routeable: true
    purpose: ntp/dns/mgmt
    color: "#22d3ee"   # optional — auto-assigned if omitted
```

**Rules:**
- `id` and `cidr` are required on every network.
- `gateway` is derived automatically from the CIDR when `routeable: true`.
- `color` is optional — cycles through a built-in 10-color palette if omitted.
- `vlan` omitted or blank means untagged.
- `mtu` defaults to `1500`.
- Node `count` expands to individually labelled nodes: `Control-1`, `Control-2`, …

A full example is included at `ip-diagram-builder/example.yaml`.

---

## Snap packaging

The snap bundles the pre-built React app and a minimal Node.js static file server.
No internet access is required at runtime.

### Prerequisites

```bash
sudo snap install snapcraft --classic
sudo snap install lxd
lxd init --minimal
```

### Build the snap

```bash
cd ip-diagram-builder
snapcraft pack
```

Snapcraft will:
1. Pull a `core24` base.
2. Install `nodejs` and `npm` from the Ubuntu 24.04 apt archive as build tools.
3. Run `npm ci && npm run build` inside the build environment.
4. Copy `dist/`, `server.mjs`, and `bin/serve` into the snap payload.
5. Stage the `nodejs` apt package for use at runtime.
6. Produce an `ip-diagram-builder_1.0.0_amd64.snap` file.

### Install the snap

```bash
sudo snap install --dangerous ./ip-diagram-builder_1.0.0_amd64.snap
```

> `--dangerous` is required because the snap is not signed by the Snap Store.

### Run the snap

```bash
ip-diagram
```

The app starts a local web server on **http://localhost:5050**.
Open that URL in any browser. Press `Ctrl+C` in the terminal to stop.

### Uninstall

```bash
sudo snap remove ip-diagram-builder
```

---

## Project structure

```
ip-diagram-builder/
├── src/
│   ├── components/
│   │   ├── DiagramCanvas.tsx   # SVG bus-matrix renderer
│   │   └── NetworkSidebar.tsx  # Network list + edit forms
│   ├── data/
│   │   └── defaultProject.ts   # Default OpenStack/K8s example topology
│   ├── types/
│   │   └── index.ts            # Network, InfraNode, DiagramProject types
│   ├── utils/
│   │   └── parseYaml.ts        # YAML → DiagramProject parser
│   ├── App.tsx
│   └── main.tsx
├── bin/
│   └── serve                   # Snap entry-point shell wrapper
├── server.mjs                  # Node.js static file server (built-ins only)
├── snap/
│   └── snapcraft.yaml
└── example.yaml                # Sample YAML topology file
```
