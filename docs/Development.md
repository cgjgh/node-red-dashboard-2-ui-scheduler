# Development and Contribution Guide

Interested in contributing to Node-RED Dashboard 2 UI Scheduler? Follow this guide to set up your development environment and contribute effectively.

## Local Development Environment

1. **Clone the Repository:**
   ```
   git clone https://github.com/cgjgh/node-red-dashboard-2-ui-scheduler.git
   ```

2. **Install Dependencies:**
   ```
   npm install
   ```

3. **Build & Verify:**
   ```bash
   npm run build       # Build Vue UI bundle into resources/
   npm run lint        # Run ESLint checks
   npm test            # Run unit and integration test suites
   npm run docs:build  # Build VitePress documentation
   ```

4. **Run Development Watch Mode:**
   ```bash
   npm run dev
   ```

## Contribution Guidelines

- **Code Standards:** Ensure code adheres to project linting (`npm run lint`) and style guides.
- **Testing:** Validate changes with `npm test` (and Cypress E2E tests when modifying UI behavior) before submitting.
- **Pull Requests:** Submit pull requests with detailed descriptions of changes.

## File Structure

Understand the repository structure to navigate and modify files effectively. Key directories include:
- `nodes/`: Node-RED node entrypoint (`ui-scheduler.js`, `ui-scheduler.html`), backend modules under `nodes/lib/`, and editor locales under `nodes/locales/`.
- `ui/`: Dashboard 2.0 Vue 3 components, helper utilities (`ui/utils/`), translations (`ui/locales/`), and stylesheets.
- `test/`: Node.js unit and integration test suites.
- `cypress/`: End-to-end Cypress specs and Node-RED flow fixtures.
- `docs/`: VitePress documentation source files.

Thank you for supporting the development of this project!