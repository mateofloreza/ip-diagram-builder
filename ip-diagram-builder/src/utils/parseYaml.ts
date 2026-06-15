import { load } from 'js-yaml';
import type { DiagramProject, Network, InfraNode, NetworkCategory } from '../types';

// ── Auto-color palette (cycles when color is omitted) ──────────────────────
const PALETTE = [
  '#22d3ee', // cyan
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f97316', // orange
  '#facc15', // yellow
  '#4ade80', // green
  '#94a3b8', // slate
  '#fb923c', // amber
  '#38bdf8', // sky
];

// ── Category inference ─────────────────────────────────────────────────────
const CATEGORY_RULES: [RegExp, NetworkCategory][] = [
  [/bmc|ilo|ipmi|out.of.band/i,                          'BMC'],
  [/internal.?api|api.?int/i,                            'Internal API'],
  [/public.?api|api.?pub/i,                              'Public API'],
  [/underlay|sdn|vxlan|geneve/i,                         'Underlay'],
  [/provider|flat|floating/i,                            'Provider Network'],
  [/storage.?rep|ceph.?rep|replication/i,                'Storage Replication'],
  [/storage.?access|ceph.?front|ceph.?client|storage/i,  'Storage Access'],
  [/oam|mgmt|management|pxe|provisioning|backup|ntp/i,   'OAM'],
];

function inferCategory(id: string, name: string): NetworkCategory {
  const haystack = `${id} ${name}`;
  for (const [re, cat] of CATEGORY_RULES) {
    if (re.test(haystack)) return cat;
  }
  return 'OAM';
}

// ── Gateway derivation ─────────────────────────────────────────────────────
// Returns the first usable host of the CIDR (e.g. 10.1.0.0/24 → 10.1.0.1)
function deriveGateway(cidr: string): string {
  const [base] = cidr.split('/');
  const parts = base.split('.').map(Number);
  if (parts.length !== 4) return '';
  parts[3] += 1;
  return parts.join('.');
}

// ── YAML shape types ───────────────────────────────────────────────────────
interface YamlNetwork {
  id: string;
  name?: string;
  cidr: string;
  vlan?: number | null;
  mtu?: number;
  routeable?: boolean;
  purpose?: string;
  color?: string;
}

interface YamlNodeGroup {
  role: string;
  count: number;
  networks: string[];
  label?: string; // optional override prefix, defaults to role
}

interface YamlDoc {
  version?: string;
  networks: YamlNetwork[];
  nodes: YamlNodeGroup[];
}

// ── Main parser ────────────────────────────────────────────────────────────
export function parseYaml(text: string): DiagramProject {
  const doc = load(text) as YamlDoc;

  if (!doc || typeof doc !== 'object') {
    throw new Error('Invalid YAML: document is empty or not an object.');
  }
  if (!Array.isArray(doc.networks) || doc.networks.length === 0) {
    throw new Error('Invalid YAML: "networks" must be a non-empty list.');
  }
  if (!Array.isArray(doc.nodes) || doc.nodes.length === 0) {
    throw new Error('Invalid YAML: "nodes" must be a non-empty list.');
  }

  // ── Parse networks ───────────────────────────────────────────────────────
  let colorIndex = 0;
  const networkIds = new Set<string>();

  const networks: Network[] = doc.networks.map((n, i) => {
    if (!n.id) throw new Error(`Network at index ${i} is missing required field "id".`);
    if (!n.cidr) throw new Error(`Network "${n.id}" is missing required field "cidr".`);

    networkIds.add(n.id);

    const routeable = n.routeable ?? false;
    const color = n.color ?? PALETTE[colorIndex++ % PALETTE.length];
    const name = n.name ?? n.id;

    return {
      id: n.id,
      name,
      cidr: n.cidr,
      gateway: routeable ? deriveGateway(n.cidr) : '',
      vlanId: n.vlan ?? null,
      mtu: n.mtu ?? 1500,
      purpose: n.purpose ?? '',
      color,
      enabled: true,
      category: inferCategory(n.id, name),
      routeable,
    };
  });

  // ── Parse node groups → expand into individual nodes ─────────────────────
  const nodes: InfraNode[] = [];

  doc.nodes.forEach((group, gi) => {
    if (!group.role) throw new Error(`Node group at index ${gi} is missing required field "role".`);
    if (!group.count || group.count < 1) throw new Error(`Node group "${group.role}" must have "count" >= 1.`);
    if (!Array.isArray(group.networks) || group.networks.length === 0) {
      throw new Error(`Node group "${group.role}" must have a non-empty "networks" list.`);
    }

    // Validate all referenced network IDs exist
    for (const nid of group.networks) {
      if (!networkIds.has(nid)) {
        throw new Error(`Node group "${group.role}" references unknown network id "${nid}".`);
      }
    }

    const prefix = group.label ?? (group.role.charAt(0).toUpperCase() + group.role.slice(1));

    for (let i = 1; i <= group.count; i++) {
      nodes.push({
        id: `${group.role}-${i}`,
        label: `${prefix}-${i}`,
        type: 'host',
        role: group.role,
        networks: group.networks,
        position: { x: 0, y: 0 }, // layout is computed by DiagramCanvas
      });
    }
  });

  return {
    version: doc.version ?? '1.0.0',
    networks,
    nodes,
    edges: [],
  };
}
