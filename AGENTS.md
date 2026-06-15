# IP Planning Diagram Builder

This project is a React + TypeScript + Vite web application for creating clean IP planning/network diagrams for design documents.

## Product goal

Help solution architects quickly generate readable network diagrams for infrastructure designs. The output should be visually closer to draw.io diagrams than Mermaid diagrams.

## Core requirements

- Use React Flow for the diagram canvas.
- Use rectangular nodes and orthogonal-looking connectors.
- Prefer clear labels over ambiguous arrows.
- Avoid diagonal or crossing lines when possible.
- Support predefined network types:
  - OAM
  - Internal API
  - Public API
  - BMC
  - Underlay
  - Provider Network
  - Storage Access
  - Storage Replication

## Data model

Each network should include:

- id
- name
- cidr
- gateway
- vlanId
- mtu
- purpose
- color
- enabled
- category

## MVP

Implement these first:

1. Sidebar with editable network definitions.
2. Main diagram canvas.
3. Example OpenStack/Kubernetes infrastructure topology.
4. JSON import/export.
5. SVG or PNG export.

## Design principles

- Diagrams must be suitable for design documents.
- Prioritize readability over automatic complexity.
- Use stable layouts.
- Let users manually move nodes when needed.
- Keep the visual style professional and clean.

## Non-goals for MVP

- No real-time collaboration.
- No backend required.
- No user authentication.
- No complex IPAM database integration.
- Mermaid export is optional and secondary.
