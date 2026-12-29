## Context

Papers, theses and posters need vector drawings, and many programs take PDF where they do not take SVG. Indigo can already make a PDF, but Ketcher does not offer it.

## Goals / Non-Goals

**Goals:**

- PDF from the renderer that makes SVG and PNG.

**Non-Goals:**

- Page sizes, margins or several pages.

## Decisions

### Decision 1: The preview is an SVG

A browser cannot show a PDF as an image. The SVG comes from the same renderer, so it looks the same.

### Decision 2: Rendered at 72 dpi

A point of a PDF is 1/72 inch. At this resolution the drawing has the size on paper that the settings state.

## Risks / Trade-offs

- None known; the format is an addition.
