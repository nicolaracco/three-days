import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { describe, expect, test } from "bun:test";
import ts from "typescript";

/**
 * Architecture test: the import order between source folders (ADR-0004) and
 * the ADR rules a search can check. This file is not scanned, because its
 * examples break the rules on purpose.
 */

/** A file imports only from its own folder or one further along. */
const LAYERS = ["scenes", "ui", "systems", "procgen", "world"];

/** Importable from any folder, and import nothing from another one. */
const SHARED = ["data", "build-info"];

const PHASER_FREE = ["systems", "procgen", "world"];

/** ADR rules that a search of the code, without comments, can check. */
const FORBIDDEN: { adr: string; pattern: RegExp }[] = [
  { adr: "ADR-0002", pattern: /\bEventEmitter\b|\.\s*emit\s*(\?\.\s*)?\(/g },
  // Run history will be the one exception for localStorage.
  {
    adr: "ADR-0003",
    pattern:
      /\blocalStorage\b|\bfetch\s*(\?\.\s*)?\(|\bXMLHttpRequest\b|\bWebSocket\b/g,
  },
  // Until the atlas exists.
  { adr: "ADR-0006", pattern: /\bthis\s*\.\s*load\s*[?!]?\./g },
  { adr: "ADR-0007", pattern: /\bMath\s*\??\.\s*random\b/g },
  {
    adr: "ADR-0008",
    pattern:
      /\b(on)?(mouse(down|up|move|over|out|enter|leave|wheel)|touch(start|move|end|cancel))\b/g,
  },
];

/** The folder of a path under `src/`; the module's name for a root file. */
function layerOf(path: string): string {
  return path.split("/")[0]!.replace(/(\.test)?\.tsx?$/, "");
}

function violations(file: string, source: string): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const layer = layerOf(file);
  const found: string[] = [];
  const report = (pos: number, message: string) => {
    const line = tree.getLineAndCharacterOfPosition(pos).line + 1;
    found.push(`${file}:${line}: ${message}`);
  };

  if (![...LAYERS, ...SHARED, "main"].includes(layer)) {
    report(0, `ADR-0004: "${layer}" is not in the import order`);
  }

  // The source with comments and test names blanked, so offsets still match.
  const searchable = source.replace(/[^\n]/g, " ").split("");

  const visit = (node: ts.Node) => {
    if (ts.isJSDoc(node) || isTestName(node)) return;
    const specifier = importSpecifier(node);
    if (specifier) checkImport(node, specifier.text);
    if (isTileSizeProduct(node) && file !== "world/grid.ts") {
      report(node.getStart(), `ADR-0005: ${node.getText()}`);
    }
    const children = node.getChildren();
    if (children.length === 0) {
      const start = node.getStart();
      searchable.splice(start, node.getWidth(), ...node.getText().split(""));
    }
    children.forEach(visit);
  };

  const checkImport = (node: ts.Node, specifier: string) => {
    if (/^phaser(\/|$)/.test(specifier)) {
      if (SHARED.includes(layer)) {
        report(node.getStart(), `ADR-0004: ${layer} may not import Phaser`);
      }
      if (PHASER_FREE.includes(layer) && !hasOwnComment(node, source)) {
        report(
          node.getStart(),
          `ADR-0004: ${layer} imports Phaser without a comment saying why`,
        );
      }
      return;
    }
    if (!specifier.startsWith(".") || layer === "main") return;
    const target = layerOf(
      posix.normalize(posix.join(posix.dirname(file), specifier)),
    );
    if (!mayImport(file, target)) {
      report(
        node.getStart(),
        `ADR-0004: ${layer} may not import "${specifier}" (${target})`,
      );
    }
  };

  visit(tree);
  for (const { adr, pattern } of FORBIDDEN) {
    for (const match of searchable.join("").matchAll(pattern)) {
      report(match.index, `${adr}: ${match[0]}`);
    }
  }
  return found;
}

function mayImport(file: string, to: string): boolean {
  const from = layerOf(file);
  if (SHARED.includes(from)) {
    // A root module and its own test share a name.
    return from === to && !file.includes("/");
  }
  if (SHARED.includes(to)) return true;
  return LAYERS.includes(to) && LAYERS.indexOf(from) <= LAYERS.indexOf(to);
}

/** The module a node imports from, whichever syntax it uses. */
function importSpecifier(node: ts.Node): ts.StringLiteralLike | undefined {
  let specifier: ts.Node | undefined;
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    specifier = node.moduleSpecifier;
  } else if (ts.isExternalModuleReference(node)) {
    specifier = node.expression;
  } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    specifier = node.argument.literal;
  } else if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  ) {
    specifier = node.arguments[0];
  }
  return specifier && ts.isStringLiteralLike(specifier) ? specifier : undefined;
}

/**
 * A `//` comment on the import's line or the line above. File headers don't
 * count, because most say "No Phaser", and neither do linter directives.
 */
function hasOwnComment(node: ts.Node, source: string): boolean {
  const above = source.slice(0, node.getStart()).split("\n").at(-2) ?? "";
  const after = source.slice(node.getEnd()).split("\n")[0]!;
  return [above, after].some((text) =>
    /^\s*\/\/(?!\s*(eslint|@ts|prettier)-)/.test(text),
  );
}

/** The first argument of `test(…)`, `describe(…)` and their variants. */
function isTestName(node: ts.Node): boolean {
  const call = node.parent;
  return (
    (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) &&
    call !== undefined &&
    ts.isCallExpression(call) &&
    call.arguments[0] === node &&
    /^(test|it|describe)\b/.test(call.expression.getText())
  );
}

function isTileSizeProduct(node: ts.Node): boolean {
  if (!ts.isBinaryExpression(node)) return false;
  const operator = node.operatorToken.kind;
  return (
    (operator === ts.SyntaxKind.AsteriskToken ||
      operator === ts.SyntaxKind.AsteriskEqualsToken) &&
    (isTileSize(node.left) || isTileSize(node.right))
  );
}

/** The tile size or a fraction of it, under any name path, cast or sign. */
function isTileSize(node: ts.Expression): boolean {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return isTileSize(node.expression);
  }
  if (ts.isPrefixUnaryExpression(node)) return isTileSize(node.operand);
  if (ts.isBinaryExpression(node)) {
    return (
      node.operatorToken.kind === ts.SyntaxKind.SlashToken &&
      isTileSize(node.left)
    );
  }
  const name = ts.isPropertyAccessExpression(node)
    ? node.name
    : ts.isElementAccessExpression(node)
      ? node.argumentExpression
      : node;
  return (
    (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) &&
    ["TILE_SIZE", "tileSize"].includes(name.text)
  );
}

const SRC = import.meta.dir;

describe("source files", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && file !== "architecture.test.ts");

  test("the scan finds every folder that holds code", () => {
    const folders = new Set(files.map((file) => posix.dirname(file)));
    expect([...folders].sort()).toEqual([
      ".",
      "procgen",
      "scenes",
      "systems",
      "ui",
      "world",
    ]);
  });

  test("they break no architecture rule", () => {
    const found = files.flatMap((file) =>
      violations(file, readFileSync(posix.join(SRC, file), "utf8")),
    );
    expect(found).toEqual([]);
  });
});

describe("the import order is scenes, ui, systems, procgen, world", () => {
  test.each([
    ["world/a.ts", `import { b } from "../systems/b";`],
    ["world/a.ts", `import { b } from "../procgen/b";`],
    ["procgen/a.ts", `import { b } from "../systems/b";`],
    ["systems/a.ts", `import { b } from "../ui/b";`],
    ["ui/a.ts", `import { b } from "../scenes/b";`],
    ["world/a.test.ts", `import { b } from "../systems/b";`],
    ["world/a.ts", `import type { B } from "../systems/b";`],
    ["world/a.ts", `import { type B } from "../systems/b";`],
    ["world/a.ts", `import "../systems/b";`],
    ["world/a.ts", `export { b } from "../systems/b";`],
    ["world/a.ts", `export * from "../systems/b";`],
    ["world/a.ts", `const b = await import("../systems/b");`],
    ["world/a.ts", `let b: import("../systems/b").B;`],
    ["scenes/a.ts", `import "../main";`],
    ["data/a.ts", `import { b } from "../world/b";`],
    ["data/a.ts", `import { b } from "./b";`],
    ["build-info.ts", `import { b } from "./world/b";`],
    ["build-info.ts", `import Phaser from "phaser";`],
  ])("%s may not contain %s", (file, source) => {
    expect(violations(file, source)).toHaveLength(1);
  });

  test.each([
    ["scenes/a.ts", `import { b } from "../ui/b";`],
    ["scenes/a.ts", `import { b } from "../world/b";`],
    ["systems/a.ts", `import { b } from "./b";`],
    ["systems/a.ts", `import { b } from "../procgen/b";`],
    ["world/a.ts", `import b from "../data/b.json";`],
    ["scenes/a.ts", `import { sha } from "../build-info";`],
    ["build-info.test.ts", `import { sha } from "./build-info";`],
    ["main.ts", `import { b } from "./scenes/b";`],
  ])("%s may contain %s", (file, source) => {
    expect(violations(file, source)).toEqual([]);
  });

  test("a folder outside the order is reported, from either side", () => {
    expect(violations("helpers/a.ts", "")).toHaveLength(1);
    expect(
      violations("scenes/a.ts", `import { b } from "../helpers/b";`),
    ).toHaveLength(1);
  });

  test("the message names the file, the line and the import", () => {
    expect(
      violations("world/a.ts", `\nimport { b } from "../systems/b";`),
    ).toEqual([
      `world/a.ts:2: ADR-0004: world may not import "../systems/b" (systems)`,
    ]);
  });
});

describe("ADR rules", () => {
  test.each([
    ["ADR-0002", `new Phaser.Events.EventEmitter();`],
    ["ADR-0002", `this.events.emit("moved");`],
    ["ADR-0002", `this.events.emit?.("moved");`],
    ["ADR-0003", `window.localStorage.clear();`],
    ["ADR-0003", `await fetch("/api");`],
    ["ADR-0003", `await fetch?.("/api");`],
    ["ADR-0003", `new XMLHttpRequest();`],
    ["ADR-0003", `new WebSocket(url);`],
    ["ADR-0005", `const x = col * TILE_SIZE;`],
    ["ADR-0005", `const x = TILE_SIZE * col;`],
    ["ADR-0005", `const x = col * viewport.TILE_SIZE;`],
    ["ADR-0005", `const x = viewport.TILE_SIZE * col;`],
    ["ADR-0005", `const x = col * cfg.tileSize;`],
    ["ADR-0005", `const x = cfg.tileSize * col;`],
    ["ADR-0005", `const x = (col + 1) *\n  (TILE_SIZE);`],
    ["ADR-0005", `x *= TILE_SIZE;`],
    ["ADR-0005", `const x = col * cfg["tileSize"];`],
    ["ADR-0005", `const x = col * TILE_SIZE!;`],
    ["ADR-0005", `const x = col * (TILE_SIZE as number);`],
    ["ADR-0005", `const x = (TILE_SIZE / 2) * col;`],
    ["ADR-0005", `const x = -TILE_SIZE * col;`],
    ["ADR-0006", `this.load.image("a", "a.png");`],
    ["ADR-0006", `this.load?.image("a", "a.png");`],
    ["ADR-0006", `this.load!.image("a", "a.png");`],
    ["ADR-0007", `const r = Math.random();`],
    ["ADR-0007", `const r = Math?.random();`],
    ["ADR-0008", `this.input.on("mousedown", go);`],
    ["ADR-0008", `canvas.addEventListener("touchstart", go);`],
    ["ADR-0008", `canvas.onmousemove = go;`],
  ])("%s rejects %s", (adr, source) => {
    const found = violations("scenes/a.ts", source);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(adr);
  });

  test.each([
    `// Math.random() is not used here`,
    `/** Every "* TILE_SIZE" lives in grid.ts; no fetch(url). */`,
    `const x = [/* mousedown */ 1];`,
    `test("Math.random is never called", () => {});`,
    `test.each([1])("touchstart %d", () => {});`,
    `describe("localStorage", () => {});`,
    "test(`touchstart ${n}`, () => {});",
    `const half = TILE_SIZE / 2 - 4;`,
    `const target = touchTarget(rect);`,
    `const url = "https://example.com"; prefetch(url);`,
  ])("allows %s", (source) => {
    expect(violations("scenes/a.ts", source)).toEqual([]);
  });

  test("the body of a test is still checked", () => {
    const source = `test("a roll", () => { Math.random(); });`;
    expect(violations("world/a.test.ts", source)).toHaveLength(1);
  });

  test("only grid.ts multiplies by the tile size", () => {
    const source = `const x = col * cfg.tileSize;`;
    expect(violations("world/grid.ts", source)).toEqual([]);
    expect(violations("world/grid.test.ts", source)).toHaveLength(1);
  });

  test.each(["world", "procgen", "systems"])(
    "%s imports Phaser only with a comment on the import",
    (folder) => {
      const file = `${folder}/a.ts`;
      const phaser = `import Phaser from "phaser";`;
      expect(violations(file, phaser)).toHaveLength(1);
      expect(
        violations(file, `import type P from "phaser/types";`),
      ).toHaveLength(1);
      expect(violations(file, `/** No Phaser. */\n${phaser}`)).toHaveLength(1);
      expect(violations(file, `// Unrelated.\n\n${phaser}`)).toHaveLength(1);
      expect(
        violations(file, `// eslint-disable-next-line\n${phaser}`),
      ).toHaveLength(1);
      expect(violations(file, `${phaser} /* why */`)).toHaveLength(1);
      expect(violations(file, `// Needs its easing.\n${phaser}`)).toEqual([]);
      expect(violations(file, `${phaser} // Needs its easing.`)).toEqual([]);
    },
  );

  test.each(["scenes/a.ts", "ui/a.ts", "main.ts"])(
    "%s may import Phaser",
    (file) => {
      expect(violations(file, `import Phaser from "phaser";`)).toEqual([]);
    },
  );
});
