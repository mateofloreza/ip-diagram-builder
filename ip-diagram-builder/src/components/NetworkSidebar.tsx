import React, { useState } from 'react';
import type { Network } from '../types';
import { ChevronDown, ChevronUp, Eye, EyeOff, Edit2, Check, X } from 'lucide-react';
import { parseYaml } from '../utils/parseYaml';
import type { DiagramProject } from '../types';


interface NetworkCardProps {
  network: Network;
  onChange: (updated: Network) => void;
}

function NetworkCard({ network, onChange }: NetworkCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Network>(network);

  const handleToggleEnabled = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({ ...network, enabled: !network.enabled });
  };

  const handleSave = () => {
    onChange(draft);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(network);
    setEditing(false);
  };

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(network);
    setEditing(true);
    setExpanded(true);
  };

  const field = (label: string, key: keyof Network, type: string = 'text') => (
    <div className="form-field">
      <label>{label}</label>
      {editing ? (
        <input
          type={type}
          value={draft[key] as string | number ?? ''}
          onChange={e => setDraft({ ...draft, [key]: type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value })}
        />
      ) : (
        <span className="field-value">{network[key] as string | number ?? '—'}</span>
      )}
    </div>
  );

  return (
    <div className={`network-card ${network.enabled ? 'enabled' : 'disabled'}`} style={{ borderLeftColor: network.color }}>
      <div className="network-card-header" onClick={() => setExpanded(v => !v)}>
        <div className="network-card-title">
          <span className="color-dot" style={{ backgroundColor: network.color }} />
          <span className="network-name">{network.name}</span>
          <span className="network-cidr">{network.cidr}</span>
        </div>
        <div className="network-card-actions">
          <button className="icon-btn" title={network.enabled ? 'Disable' : 'Enable'} onClick={handleToggleEnabled}>
            {network.enabled ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          <button className="icon-btn" title="Edit" onClick={handleEditClick}>
            <Edit2 size={15} />
          </button>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </div>
      </div>

      {expanded && (
        <div className="network-card-body">
          {field('CIDR', 'cidr')}
          {field('Gateway', 'gateway')}
          {field('VLAN ID', 'vlanId', 'number')}
          {field('MTU', 'mtu', 'number')}
          <div className="form-field">
            <label>Purpose</label>
            {editing ? (
              <textarea
                value={draft.purpose}
                rows={2}
                onChange={e => setDraft({ ...draft, purpose: e.target.value })}
              />
            ) : (
              <span className="field-value">{network.purpose || '—'}</span>
            )}
          </div>
          <div className="form-field">
            <label>Routeable</label>
            {editing ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draft.routeable}
                  onChange={e => setDraft({ ...draft, routeable: e.target.checked })}
                  style={{ accentColor: draft.color, width: 14, height: 14 }}
                />
                <span style={{ fontSize: 12, color: '#94a3b8' }}>{draft.routeable ? 'routeable' : 'no gw'}</span>
              </label>
            ) : (
              <span className="field-value" style={{ color: network.routeable ? '#94a3b8' : '#475569' }}>
                {network.routeable ? 'routeable' : 'no gw'}
              </span>
            )}
          </div>
          <div className="form-field">
            <label>Color</label>
            {editing ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="color"
                  value={draft.color}
                  onChange={e => setDraft({ ...draft, color: e.target.value })}
                  style={{ width: 36, height: 28, padding: 2, border: '1px solid #374151', borderRadius: 4, cursor: 'pointer' }}
                />
                <span style={{ fontSize: 12, color: '#9ca3af' }}>{draft.color}</span>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="color-dot" style={{ backgroundColor: network.color }} />
                <span className="field-value">{network.color}</span>
              </div>
            )}
          </div>

          {editing && (
            <div className="edit-actions">
              <button className="btn-save" onClick={handleSave}><Check size={14} /> Save</button>
              <button className="btn-cancel" onClick={handleCancel}><X size={14} /> Cancel</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface NetworkSidebarProps {
  networks: Network[];
  onChange: (networks: Network[]) => void;
  onImport: (json: string) => void;
  onImportProject: (project: DiagramProject) => void;
  onExport: () => void;
  onExportImage: (format: 'png' | 'svg') => void;
}

export function NetworkSidebar({ networks, onChange, onImport, onImportProject, onExport, onExportImage }: NetworkSidebarProps) {
  const handleNetworkChange = (updated: Network) => {
    onChange(networks.map(n => n.id === updated.id ? updated : n));
  };

  const handleImportClick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => onImport(reader.result as string);
      reader.readAsText(file);
    };
    input.click();
  };

  const handleImportYamlClick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.yaml,.yml';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const project = parseYaml(reader.result as string);
          onImportProject(project);
        } catch (err) {
          alert(`YAML import failed:\n\n${(err as Error).message}`);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h1 className="app-title">IP Diagram Builder</h1>
        <p className="app-subtitle">Network planning for design documents</p>
      </div>

      <div className="sidebar-actions">
        <button className="action-btn" onClick={handleImportYamlClick} title="Import YAML project">
          Import YAML
        </button>
        <button className="action-btn" onClick={handleImportClick} title="Import JSON project">
          Import JSON
        </button>
        <button className="action-btn" onClick={onExport} title="Export JSON project">
          Export JSON
        </button>
        <button className="action-btn primary" onClick={() => onExportImage('png')} title="Export as PNG">
          Export PNG
        </button>
        <button className="action-btn primary" onClick={() => onExportImage('svg')} title="Export as SVG">
          Export SVG
        </button>
      </div>

      <div className="sidebar-section-title">Networks</div>
      <div className="network-list">
        {networks.map(net => (
          <NetworkCard key={net.id} network={net} onChange={handleNetworkChange} />
        ))}
      </div>
    </aside>
  );
}
