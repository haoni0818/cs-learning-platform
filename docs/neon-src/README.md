# Neon City preview

Open [Neon City](../neon-city.html) directly in a WebGL 2 browser. The scene runs offline with sample progress. Keep [the illustrated preview](../neon-preview.html) beside it for the fallback link.

## Rebuild

From this directory, use Node.js 24 and npm 11. The first install needs access to the npm registry unless the packages are already cached.

```sh
npm ci
npm run build
```

The build overwrites `../neon-city.html`. It bundles `world.js`, `spire.js`, `transit.js` and Three.js into the `index.html` template with the Three.js license. Run `git diff -- ../neon-city.html` to check for changes after rebuilding from unchanged sources. Keep the lockfile with the source and leave `node_modules` untracked.
