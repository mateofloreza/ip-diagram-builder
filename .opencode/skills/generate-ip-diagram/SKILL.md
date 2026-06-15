---
name: generate-ip-diagram
description: >
  Use when the user asks to generate, create, or build a network diagram, IP
  diagram, or infrastructure topology. Triggers on keywords: "diagram",
  "network diagram", "ip diagram", "topology", "openstack", "kubernetes", "k8s",
  "ceph", "infrastructure diagram", "network planning". Conducts a structured
  interview to collect topology and network details, then writes a YAML file to
  output/ and renders SVG and PNG using the IP Diagram Builder app via Playwright.
  Use ONLY for this project's diagram generation workflow.
---

# Skill: generate-ip-diagram

This skill guides the user through a structured interview, generates a YAML
topology file, and produces SVG + PNG diagram files in the `output/` directory.

---

## Tool chain

```
User prompt
  → Agent interview (this skill)
  → Write output/<name>.yaml
  → Run: node .opencode/skills/generate-ip-diagram/export.mjs output/<name>.yaml --out output/
  → output/<name>.svg + output/<name>.png
```

The Playwright export script requires `npm run dev` to be running in the
`ip-diagram-builder/` directory. Before running the export script, check
whether the dev server is already running. If not, instruct the user to run it
in a separate terminal:

```bash
cd ip-diagram-builder && npm run dev
```

---

## Interview workflow

Work through the steps below in order. Parse whatever the user already gave in
their initial message and skip those questions. Always show the user a summary
of what was understood before asking follow-up questions.

---

### Step 1 — Parse initial message

Extract from the user's prompt:
- **Platform**: OpenStack / Kubernetes / Ceph / multi (combination)
- **Node roles and counts**: infra, control, compute, storage, edge
- **Hyperconverged flag**: mentioned explicitly or implied (e.g. "all-in-one")
- **Storage type**: Ceph, external, both, or not mentioned

Acknowledge what was understood. Example:
> "Understood: OpenStack, 3 infra nodes, 3 control plane nodes, 6 compute
> nodes, 6 storage nodes (Ceph). Is that right?"

---

### Step 2 — Clarify missing node info

If any of the following were not mentioned, ask:

- **Hyperconverged?** "Are compute nodes also serving storage (hyperconverged),
  or are storage nodes separate?"
- **Storage type?** "Is storage Ceph, external (NetApp/Pure/etc.), or both?"
- **Edge nodes?** "Do you need any edge or gateway nodes in the diagram?"

---

### Step 3 — Design maturity

Ask:
> "Is this a **draft** (placeholder CIDRs and defaults are fine) or a
> **final** version (real network parameters required)?"

- **Draft**: use default CIDRs from the network catalogue below, skip
  prompting for individual network details, generate immediately after
  network selection.
- **Final**: ask for CIDR, VLAN, MTU, routeable for each selected network.

---

### Step 4 — Network selection

Present the standard networks for the detected platform. The user can confirm
the default set or add/remove entries.

#### OpenStack standard networks

| ID                   | Name                   | Default CIDR     | VLAN | MTU  | Routeable |
|----------------------|------------------------|------------------|------|------|-----------|
| pxe                  | PXE / Provisioning     | 10.0.0.0/24      | —    | 1500 | false     |
| oam                  | OAM                    | 10.1.0.0/24      | 100  | 1500 | true      |
| bmc                  | BMC / iLO              | 10.2.0.0/24      | 10   | 1500 | false     |
| internal-api         | OpenStack Internal API | 10.4.0.0/24      | 401  | 1500 | false     |
| public-api           | OpenStack Public API   | 172.16.0.0/24    | 400  | 1500 | true      |
| underlay             | SDN Underlay           | 10.5.0.0/24      | 500  | 9000 | false     |
| provider             | Provider Network       | 203.0.113.0/24   | 200  | 1500 | true      |
| backup               | Backup                 | 10.3.0.0/24      | 300  | 1500 | true      |
| storage-access       | Storage Access         | 10.6.0.0/24      | 600  | 9000 | false     |
| storage-replication  | Storage Replication    | 10.7.0.0/24      | 601  | 9000 | false     |

#### Kubernetes standard networks

| ID              | Name                  | Default CIDR    | VLAN | MTU  | Routeable |
|-----------------|-----------------------|-----------------|------|------|-----------|
| oam             | OAM                   | 10.1.0.0/24     | 100  | 1500 | true      |
| bmc             | BMC / iLO             | 10.2.0.0/24     | 10   | 1500 | false     |
| underlay        | Pod Network (Underlay)| 10.244.0.0/16   | 500  | 9000 | false     |
| service-cidr    | Service CIDR          | 10.96.0.0/12    | —    | 1500 | false     |
| ingress         | Ingress / LB          | 172.16.0.0/24   | 400  | 1500 | true      |
| storage-access  | Storage Access        | 10.6.0.0/24     | 600  | 9000 | false     |

#### Ceph standard networks

| ID                   | Name                | Default CIDR  | VLAN | MTU  | Routeable |
|----------------------|---------------------|---------------|------|------|-----------|
| oam                  | OAM                 | 10.1.0.0/24   | 100  | 1500 | true      |
| bmc                  | BMC / iLO           | 10.2.0.0/24   | 10   | 1500 | false     |
| storage-access       | Storage Access      | 10.6.0.0/24   | 600  | 9000 | false     |
| storage-replication  | Storage Replication | 10.7.0.0/24   | 601  | 9000 | false     |

For **multi-platform** deployments, start with the OpenStack set and ask which
additional Kubernetes/Ceph-specific networks to add.

---

### Step 5 — Network details (Final mode only)

For each selected network, ask for:
- CIDR (show default inline)
- VLAN ID (show default, or say "untagged" if default is none)
- MTU (show default)
- Routeable: yes/no (show default)
- Purpose: free text description (optional, pre-filled from catalogue)

Present as a concise table to confirm, e.g.:
```
Network: OAM
  CIDR:      10.1.0.0/24  [enter to keep]
  VLAN:      100          [enter to keep]
  MTU:       1500         [enter to keep]
  Routeable: yes          [enter to keep]
```

---

### Step 6 — Provider network clarification (if provider network selected)

Ask:
> "Should the provider network be shown as a single block, or split into
> multiple entries by VLAN/use case (e.g. external-1, external-2)?"

If split, collect each provider network's name, CIDR, and VLAN ID.

---

### Step 7 — Output intent

Ask:
> "What is this diagram for?
> 1. Design document (detailed labels, all fields)
> 2. Customer slides (clean, fewer labels)
> 3. Internal review (full detail including routing notes)"

Store the answer in the `meta.intent` field of the YAML.

---

### Step 8 — Confirm and generate

Show a summary table of all collected information:

```
Platform:   OpenStack
Maturity:   draft
Intent:     design-doc

Nodes:
  infra    × 3  → pxe, oam, bmc, provider, backup, public-api, internal-api, underlay
  control  × 3  → pxe, oam, bmc, provider, backup, public-api, internal-api, underlay
  compute  × 6  → pxe, oam, bmc, provider, internal-api, underlay
  storage  × 6  → pxe, oam, bmc, storage-access, storage-replication

Networks:   pxe, oam, bmc, internal-api, public-api, underlay, provider, storage-access, storage-replication
```

Ask: "Does this look right? (yes to generate / no to adjust)"

---

### Step 9 — Generate YAML

Once confirmed, generate the YAML file following this exact schema:

```yaml
version: "1.0"

# meta is informational — ignored by the app parser
meta:
  platform: openstack        # openstack | kubernetes | ceph | multi
  maturity: draft            # draft | final
  intent: design-doc         # design-doc | customer-slides | internal-review
  generated: <YYYY-MM-DD>

nodes:
  - role: infra
    count: 3
    networks: [pxe, oam, bmc, provider, backup, public-api, internal-api, underlay]

  - role: control
    count: 3
    networks: [pxe, oam, bmc, provider, backup, public-api, internal-api, underlay]

  - role: compute
    count: 6
    networks: [pxe, oam, bmc, provider, internal-api, underlay]

  - role: storage
    count: 6
    networks: [pxe, oam, bmc, storage-access, storage-replication]

networks:
  - id: pxe
    name: PXE
    cidr: 10.0.0.0/24
    vlan:
    mtu: 1500
    routeable: false
    purpose: untagged / provisioning
    color: "#94a3b8"

  # ... one entry per network ...
```

**Node-to-network assignment rules by platform:**

OpenStack:
- `infra`: pxe, oam, bmc, provider, backup, public-api, internal-api, underlay
- `control`: pxe, oam, bmc, provider, backup, public-api, internal-api, underlay
- `compute`: pxe, oam, bmc, provider, internal-api, underlay
- `storage` (dedicated Ceph): pxe, oam, bmc, storage-access, storage-replication
- `storage` (hyperconverged): same as compute + storage-access, storage-replication

Kubernetes:
- `control`: oam, bmc, underlay, service-cidr
- `compute`/`worker`: oam, bmc, underlay
- `storage`: oam, bmc, storage-access

Ceph (standalone):
- `osd`: oam, bmc, storage-access, storage-replication
- `mon`/`mgr`: oam, bmc, storage-access

**Color catalogue** (use these; override only if user specifies):

| ID                  | Color     |
|---------------------|-----------|
| pxe                 | `#94a3b8` |
| oam                 | `#22d3ee` |
| bmc                 | `#3b82f6` |
| internal-api        | `#38bdf8` |
| public-api          | `#a78bfa` |
| underlay            | `#fb923c` |
| provider            | `#4ade80` |
| backup              | `#facc15` |
| storage-access      | `#f97316` |
| storage-replication | `#ec4899` |
| service-cidr        | `#8b5cf6` |
| ingress             | `#10b981` |

---

### Step 10 — Write file and run export

**File naming convention:**
```
output/<platform>-<role-summary>-<YYYYMMDD>.yaml
```
Example: `output/openstack-3infra-3ctrl-6compute-6storage-20260527.yaml`

**Write the YAML file**, then run the export script:

```bash
node .opencode/skills/generate-ip-diagram/export.mjs \
  output/<filename>.yaml \
  --format both \
  --out output/
```

If the dev server is not running, tell the user:
```
Please run in a separate terminal:
  cd ip-diagram-builder && npm run dev

Then I will run the export script to generate the SVG and PNG.
```

Wait for the user to confirm the server is running before executing the export.

**On success**, report the three output files:
- `output/<name>.yaml` — importable topology definition
- `output/<name>.svg`  — vector diagram (for design docs)
- `output/<name>.png`  — raster diagram (for slides/docs)

---

## Common adjustments after generation

If the user wants to tweak the result after generation:
- **Edit the YAML** and re-run the export script to regenerate diagrams.
- **Add a new network**: add it to the `networks:` list and reference its `id`
  in the relevant node roles.
- **Change node counts**: update the `count` field in the relevant node group.
- **Disable a network**: the app sidebar has an eye toggle; alternatively
  remove it from the YAML and re-import.
- **Import into the app manually**: open the app, click "Import YAML", select
  the generated YAML file.

---

## Error handling

| Error | Likely cause | Fix |
|-------|-------------|-----|
| `Dev server not reachable` | `npm run dev` not running | Run it in a terminal |
| `Diagram did not render within 15 s` | YAML parse error | Check YAML for unknown network IDs |
| `window.__getSvgString() returned null` | App not updated with bridge code | Ensure App.tsx changes are in place and dev server was restarted |
| `Cannot read YAML file` | Path wrong or file not written | Check the output path passed to the script |
