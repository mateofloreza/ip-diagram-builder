import { useRef, useState, useCallback, useEffect } from 'react';
import { NetworkSidebar } from './components/NetworkSidebar';
import { DiagramCanvas } from './components/DiagramCanvas';
import { DEFAULT_PROJECT } from './data/defaultProject';
import type { DiagramProject, Network } from './types';
import { parseYaml } from './utils/parseYaml';
import './App.css';

function App() {
  const [project, setProject] = useState<DiagramProject>(DEFAULT_PROJECT);

  // Auto-load a YAML file when ?yaml=<encoded-content> or ?yamlUrl=<url> is in the URL.
  // The Playwright export script uses this to inject a diagram without UI interaction.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const yamlContent = params.get('yaml');
    const yamlUrl = params.get('yamlUrl');

    if (yamlContent) {
      try {
        const parsed = parseYaml(decodeURIComponent(yamlContent));
        setProject(parsed);
      } catch (e) {
        console.error('Auto-load from ?yaml param failed:', e);
      }
    } else if (yamlUrl) {
      fetch(yamlUrl)
        .then(r => r.text())
        .then(text => {
          const parsed = parseYaml(text);
          setProject(parsed);
        })
        .catch(e => console.error('Auto-load from ?yamlUrl param failed:', e));
    }
  }, []);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const handleNetworksChange = useCallback((networks: Network[]) => {
    setProject(p => ({ ...p, networks }));
  }, []);

  const handleImport = useCallback((json: string) => {
    try {
      const parsed = JSON.parse(json) as DiagramProject;
      setProject(parsed);
    } catch {
      alert('Invalid JSON file.');
    }
  }, []);

  const handleImportProject = useCallback((project: DiagramProject) => {
    setProject(project);
  }, []);

  const handleExport = useCallback(() => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ip-diagram-project.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [project]);

  const handleExportImage = useCallback((format: 'png' | 'svg') => {
    const svgEl = canvasRef.current?.querySelector('svg');
    if (!svgEl) return;

    // Clone and recolor the SVG for a white-background export
    const clone = svgEl.cloneNode(true) as SVGSVGElement;

    // Set explicit pixel dimensions so the export isn't 100%/100%
    const { width, height } = svgEl.getBoundingClientRect();
    clone.setAttribute('width', String(Math.round(width)));
    clone.setAttribute('height', String(Math.round(height)));
    clone.style.background = 'white';

    // Color substitution: dark-theme → light-theme
    const SWAP: [RegExp, string][] = [
      [/#0f172a/gi,           '#ffffff'],
      [/#1e293b/gi,           '#f1f5f9'],
      [/#172554/gi,           '#eff6ff'],
      [/#334155/gi,           '#cbd5e1'],
      [/#475569/gi,           '#94a3b8'],
      [/#64748b/gi,           '#64748b'],
      [/#94a3b8/gi,           '#334155'],
      [/#e2e8f0/gi,           '#1e293b'],
      [/#f1f5f9/gi,           '#0f172a'],
      [/rgba\(0,0,0,[^)]+\)/gi, 'transparent'],
      // row tint rects — nearly-transparent white becomes nearly-transparent black
      [/#ffffff03/gi,         '#00000008'],
      [/#ffffff06/gi,         '#0000000f'],
      [/#ffffff08/gi,         '#00000014'],
    ];

    let svgStr = new XMLSerializer().serializeToString(clone);
    for (const [from, to] of SWAP) {
      svgStr = svgStr.replace(from, to);
    }
    // Remove the dark background rect (first rect in the transform group)
    svgStr = svgStr.replace(/<rect[^/]* fill="#ffffff"[^/]*\/>/i, '');

    if (format === 'svg') {
      const blob = new Blob([svgStr], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ip-diagram.svg';
      a.click();
      URL.revokeObjectURL(url);
    } else {
      // Render the recolored SVG onto a canvas for PNG export
      const blob = new Blob([svgStr], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width) * scale;
        canvas.height = Math.round(height) * scale;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = 'ip-diagram.png';
        a.click();
      };
      img.src = url;
    }
  }, []);

  // Expose SVG extraction for headless Playwright automation.
  // window.__getSvgString() returns the processed SVG string ready to save.
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__getSvgString = () => {
      const svgEl = canvasRef.current?.querySelector('svg');
      if (!svgEl) return null;
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      const { width, height } = svgEl.getBoundingClientRect();
      clone.setAttribute('width', String(Math.round(width)));
      clone.setAttribute('height', String(Math.round(height)));
      clone.style.background = 'white';
      const SWAP: [RegExp, string][] = [
        [/#0f172a/gi, '#ffffff'],
        [/#1e293b/gi, '#f1f5f9'],
        [/#172554/gi, '#eff6ff'],
        [/#334155/gi, '#cbd5e1'],
        [/#475569/gi, '#94a3b8'],
        [/#64748b/gi, '#64748b'],
        [/#94a3b8/gi, '#334155'],
        [/#e2e8f0/gi, '#1e293b'],
        [/#f1f5f9/gi, '#0f172a'],
        [/rgba\(0,0,0,[^)]+\)/gi, 'transparent'],
        [/#ffffff03/gi, '#00000008'],
        [/#ffffff06/gi, '#0000000f'],
        [/#ffffff08/gi, '#00000014'],
      ];
      let svgStr = new XMLSerializer().serializeToString(clone);
      for (const [from, to] of SWAP) svgStr = svgStr.replace(from, to);
      svgStr = svgStr.replace(/<rect[^/]* fill="#ffffff"[^/]*\/>/i, '');
      return svgStr;
    };
  });

  return (
    <div className="app-layout">
      <NetworkSidebar
        networks={project.networks}
        onChange={handleNetworksChange}
        onImport={handleImport}
        onImportProject={handleImportProject}
        onExport={handleExport}
        onExportImage={handleExportImage}
      />
      <main className="canvas-area">
        <DiagramCanvas
          networks={project.networks}
          infraNodes={project.nodes}
          infraEdges={project.edges}
          exportRef={canvasRef}
        />
      </main>
    </div>
  );
}

export default App;
