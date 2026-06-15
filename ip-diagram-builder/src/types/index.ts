export type NetworkCategory =
  | 'OAM'
  | 'Internal API'
  | 'Public API'
  | 'BMC'
  | 'Underlay'
  | 'Provider Network'
  | 'Storage Access'
  | 'Storage Replication';

export interface Network {
  id: string;
  name: string;
  cidr: string;
  gateway: string;
  vlanId: number | null;
  mtu: number;
  purpose: string;       // shown as subtitle under the network name on the left
  color: string;
  enabled: boolean;
  category: NetworkCategory;
  routeable: boolean;    // shown as "routeable" / "no gw" on the right side
}

// role groups nodes into columns in the bus diagram
export type NodeRole = 'infra' | 'control' | 'compute' | 'storage' | 'edge' | string;

export type InfraNodeType = 'host' | 'switch' | 'router' | 'group';

export interface InfraNode {
  id: string;
  label: string;
  type: InfraNodeType;
  role: NodeRole;        // column group label (infra / control / compute / storage …)
  group?: string;        // optional rack/AZ sub-label
  networks: string[];    // network IDs this node connects to
  position: { x: number; y: number };
}

export interface InfraEdge {
  id: string;
  source: string;
  target: string;
  networkId: string;
  label?: string;
}

export interface DiagramProject {
  version: string;
  networks: Network[];
  nodes: InfraNode[];
  edges: InfraEdge[];
}
