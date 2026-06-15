# IP Diagram Builder

A React + TypeScript + Vite web application for creating clean IP planning and
network diagrams for design documents. Output is visually closer to draw.io
diagrams than Mermaid diagrams.

## Quick start

```bash
cd ip-diagram-builder
npm install
npm run dev
```

The app is served at `http://localhost:5173`.

## Features

- Visual bus-style network topology diagram (React Flow)
- YAML import — define your topology in a concise schema
- JSON import/export — save and restore full project state
- SVG and PNG export — white-background, print-ready output
- Editable network definitions in the sidebar
- Supported network types: OAM, Internal API, Public API, BMC, Underlay,
  Provider Network, Storage Access, Storage Replication

## YAML schema

The simplest way to load a diagram is to write a YAML file and use
**Import YAML** in the sidebar. See `example.yaml` (inside
`ip-diagram-builder/`) for a fully annotated reference.

Minimal example:

```yaml
version: "1.0"

nodes:
  - role: control
    count: 3
    networks: [oam, bmc, internal-api, underlay]

  - role: compute
    count: 6
    networks: [oam, bmc, internal-api, underlay]

networks:
  - id: oam
    cidr: 10.1.0.0/24
    vlan: 100
    routeable: true

  - id: bmc
    cidr: 10.2.0.0/24
    vlan: 10

  - id: internal-api
    cidr: 10.4.0.0/24
    vlan: 401

  - id: underlay
    cidr: 10.5.0.0/24
    vlan: 500
    mtu: 9000
```

Required fields per network: `id`, `cidr`.
Optional fields: `name`, `vlan`, `mtu` (default 1500), `routeable` (default
false), `purpose`, `color`.

Node groups are expanded automatically: `role: control, count: 3` produces
nodes `control-1`, `control-2`, `control-3`.

---

## AI-assisted diagram generation (OpenCode skill)

The project includes an OpenCode skill that conducts a structured interview
and generates the YAML + SVG + PNG files automatically.

### How it works

1. Start the dev server (keep it running):
   ```bash
   cd ip-diagram-builder && npm run dev
   ```

2. In OpenCode, describe your infrastructure in plain language:
   > "I need a diagram for 3 infra, 3 control plane, 6 computes, 6 storage, OpenStack"

   The skill asks any missing questions (networks, CIDRs, draft vs final,
   output intent), then generates:

   - `output/<name>.yaml` — importable topology definition
   - `output/<name>.svg`  — vector diagram for design docs
   - `output/<name>.png`  — raster diagram for slides

3. The skill supports three platforms with pre-filled network catalogues:
   - **OpenStack**: PXE, OAM, BMC, Internal API, Public API, Underlay,
     Provider Network, Backup, Storage Access, Storage Replication
   - **Kubernetes**: OAM, BMC, Pod Network, Service CIDR, Ingress, Storage Access
   - **Ceph**: OAM, BMC, Storage Access, Storage Replication

### Skill dependencies

The skill's Playwright export script is pre-installed. Chromium was downloaded
during setup. No further installation is needed.

If you set up the project on a new machine:

```bash
cd .opencode/skills/generate-ip-diagram
npm install
npx playwright install chromium
```

### File locations

```
.opencode/skills/generate-ip-diagram/
  SKILL.md      Full interview workflow and network catalogues
  export.mjs    Playwright headless export script
  package.json  Skill dependencies (playwright)

output/         Generated YAML, SVG, and PNG files land here
```

---

## Project structure

```
ip-diagram-builder/        React + Vite application
  src/
    App.tsx                Root component; YAML URL param auto-load; SVG bridge
    components/
      DiagramCanvas.tsx    React Flow canvas
      NetworkSidebar.tsx   Network editor + import/export buttons
    utils/
      parseYaml.ts         YAML → DiagramProject parser
    types/
      index.ts             TypeScript interfaces (Network, InfraNode, etc.)
  example.yaml             Annotated YAML reference

output/                    Generated diagrams (git-ignored)
template.json              Example JSON project (OpenStack reference topology)
```

## Export formats

| Format | How to get it | Notes |
|--------|--------------|-------|
| JSON   | Export JSON button | Full project state, re-importable |
| YAML   | Write manually or via skill | Compact topology definition |
| SVG    | Export SVG button or skill | Vector, white background, design-doc quality |
| PNG    | Export PNG button or skill | 2× retina raster |
