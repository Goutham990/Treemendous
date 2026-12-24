# Treemendous

A community-driven digital tree where people can create, personalise, and hang ornaments. Treemendous is designed to make a simple creative interaction feel personal, welcoming, and easy to share.

## Overview

Treemendous brings the experience of decorating a shared tree to the browser. Visitors can explore the tree, create an ornament, customise its appearance, and add it to the display.

The interface is designed around a lightweight, accessible experience that works across desktop, tablet, and mobile devices.

## Core Experience

- **Explore the tree** — view the shared tree and the ornaments displayed on it.
- **Create an ornament** — start a new ornament and personalise its appearance.
- **Paint and customise** — draw on the ornament, fill areas, mirror artwork, and undo changes.
- **Add personal details** — include a name and optional tags.
- **Hang an ornament** — submit the finished design and return to the tree.
- **Share and save** — share the experience and export artwork where supported.

## Technology

The project is intended for a modern web stack, using:

- React for the user interface
- JavaScript (ES6+) or TypeScript
- HTML5 and CSS3
- Canvas and/or SVG for interactive artwork
- Browser storage for local persistence where appropriate

The exact dependencies and scripts are defined in `package.json`.

## Getting Started

### Prerequisites

- Node.js (LTS recommended)
- npm

### Installation

Clone the repository and install its dependencies:

```bash
git clone <repository-url>
cd <project-directory>
npm install
```

### Run locally

```bash
npm run dev
```

Use the local URL printed by the development server to open the application in your browser.

### Production build

```bash
npm run build
```

To preview a production build locally, use the preview command provided by the project, commonly:

```bash
npm run preview
```

> Available commands may vary depending on the configured build tool. Check `package.json` for the authoritative scripts.

## Project Structure

The source code should remain organised by responsibility. A typical structure is:

```text
src/
├── components/   # Reusable interface components
├── pages/        # Page-level views
├── hooks/        # Shared React hooks
├── services/     # Persistence and external-service logic
├── utils/        # Helper functions
├── assets/       # Images, icons, and other static assets
└── styles/       # Global styles and design tokens
```

The actual repository structure may differ as the application evolves.

## Design and Accessibility

The application aims to provide:

- Responsive layouts for mobile, tablet, and desktop
- Semantic HTML and accessible form controls
- Keyboard-accessible interactions and visible focus states
- Touch-friendly controls for drawing and moving ornaments
- Clear validation, loading, and error feedback
- Reduced-motion support where practical

## Data and Persistence

Browser storage can be used to retain locally created content between visits. Local browser storage does not synchronise data between different users or devices. A shared tree requires a configured backend or other shared data service.

## Development Notes

- Keep interactive controls connected to real application behaviour.
- Preserve user artwork when moving between editor states.
- Validate user input before submission.
- Handle unavailable browser features with suitable fallbacks.
- Do not expose private keys or secrets in client-side code.

## Contributing

Contributions are welcome. Before opening a pull request, run the available build and test commands, check the affected user flows, and verify the layout at mobile and desktop sizes.

## License

No license has been specified yet. Add a `LICENSE` file before distributing or reusing this project under specific terms.
