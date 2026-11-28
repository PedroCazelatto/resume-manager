import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// I/O modules that only adapters may use (constitution Art. V.3).
const ioModules = [
  "fs",
  "fs/promises",
  "node:fs",
  "node:fs/promises",
  "http",
  "https",
  "node:http",
  "node:https",
  "net",
  "node:net",
  "dns",
  "node:dns",
  "child_process",
  "node:child_process",
];

// Each layer imports only inward (constitution Art. V.3, F57). A file matched by several
// blocks below takes the last one, so every block repeats the icon rule.
const icons = {
  group: ["@phosphor-icons/react", "@phosphor-icons/react/*", "lucide-react"],
  message: "Use <Icon name=\"…\" /> from @/components/icon, and add the icon to its list there (F48).",
};
const framework = { group: ["next", "next/*", "react", "react-dom"], message: "This layer must not depend on Next.js or React (Art. V.3)." };
const layerGroups = (layers) => layers.flatMap((layer) => [`@/${layer}`, `@/${layer}/*`, `**/${layer}/**`]);

/** A layer that may not import `layers`; `io` keeps the I/O modules out of it too. */
function layer(name, files, layers, { io = false, pure = false, ignores = [] } = {}) {
  const rule = `${name} must not import from ${layers.join(", ")} (Art. V.3).`;
  return {
    files,
    ignores,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: io ? ioModules.map((module) => ({ name: module, message: `${name} must not do I/O; put it behind a port and an adapter (Art. V.3).` })) : [],
          patterns: [{ group: layerGroups(layers), message: rule }, icons, ...(pure ? [framework] : [])],
        },
      ],
    },
  };
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Icons come from Phosphor through one file, the only one that imports it (F48).
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/icon.tsx"],
    rules: { "no-restricted-imports": ["error", { patterns: [icons] }] },
  },
  layer("src/domain", ["src/domain/**/*.ts"], ["ports", "use-cases", "adapters", "composition", "app", "components", "lib"], { io: true, pure: true }),
  layer("src/ports", ["src/ports/**/*.ts"], ["use-cases", "adapters", "composition", "app", "components", "lib"], { io: true, pure: true }),
  layer("src/use-cases", ["src/use-cases/**/*.ts"], ["adapters", "composition", "app", "components", "lib"], { io: true, pure: true }),
  layer("src/adapters", ["src/adapters/**/*.ts"], ["use-cases", "composition", "app", "components", "lib"], { pure: true }),
  layer("src/composition", ["src/composition/**/*.ts"], ["app", "components", "lib"]),
  // The UI reaches the server through src/app (its server actions and answer types) and the API.
  layer("src/components and src/lib", ["src/components/**/*.{ts,tsx}", "src/lib/**/*.ts"], ["adapters", "composition", "use-cases"], {
    io: true,
    ignores: ["src/components/icon.tsx"],
  }),
  // The app's integration tests build adapters on scratch copies of the example profiles.
  layer("src/app", ["src/app/**/*.{ts,tsx}"], ["adapters"], { io: true, ignores: ["src/app/**/*.test.ts"] }),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Worktrees of assistants working in parallel; each is linted in its own checkout.
    ".claude/**",
  ]),
]);

export default eslintConfig;
