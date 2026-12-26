const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const HIGHLIGHTS_PATH = path.join(__dirname, "../..", "grammars", "swift-highlights.scm");

describe("Swift Tree-sitter highlights", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-swift");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text) {
    editor = await lumine.workspace.open("types.swift");
    editor.setText(text);
    await editor.getBuffer().languageMode.ready;
    await editor.getBuffer().languageMode.atTransactionEnd();
  }

  async function rawCaptures(startRow, endRow) {
    const query = await editor.getGrammar().getQuery("highlightsQuery");
    return query.captures(editor.languageMode.tree.rootNode, {
      startPosition: new Point(startRow, 0),
      endPosition: new Point(endRow, 0),
    });
  }

  function scopesAt(row, text, occurrence = 0) {
    const line = editor.lineTextForBufferRow(row);
    let column = -1;
    for (let index = 0; index <= occurrence; index++) column = line.indexOf(text, column + 1);
    assert.notEqual(column, -1);
    return editor.scopeDescriptorForBufferPosition([row, column]).getScopesArray();
  }

  it("keeps type arguments scoped with leaf delimiters", async () => {
    await setUp("let value: Box<Type>");

    assert.ok(
      scopesAt(0, "<").includes("punctuation.definition.type-arguments.begin.bracket.angle.swift"),
    );
    assert.ok(
      scopesAt(0, ">").includes("punctuation.definition.type-arguments.end.bracket.angle.swift"),
    );
  });

  it("pairs line and multiline interpolation delimiters, including an empty expression", async () => {
    await setUp(`let line = "\\(first)\\()"
let multiline = """
\\(second)\\(third)
"""`);

    for (const occurrence of [0, 1]) {
      assert.ok(
        scopesAt(0, "\\(", occurrence).includes("punctuation.section.embedded.begin.swift"),
      );
      assert.ok(scopesAt(0, ")", occurrence).includes("punctuation.section.embedded.end.swift"));
      assert.ok(
        scopesAt(2, "\\(", occurrence).includes("punctuation.section.embedded.begin.swift"),
      );
      assert.ok(scopesAt(2, ")", occurrence).includes("punctuation.section.embedded.end.swift"));
    }

    const delimiters = (await rawCaptures(0, 4)).filter((capture) =>
      capture.name.startsWith("punctuation.section.embedded."),
    );
    assert.deepEqual(
      delimiters.map((capture) => capture.name),
      [
        "punctuation.section.embedded.begin.swift",
        "punctuation.section.embedded.end.swift",
        "punctuation.section.embedded.begin.swift",
        "punctuation.section.embedded.end.swift",
        "punctuation.section.embedded.begin.swift",
        "punctuation.section.embedded.end.swift",
        "punctuation.section.embedded.begin.swift",
        "punctuation.section.embedded.end.swift",
      ],
    );
  });

  it("keeps a large type-argument parent leaf-rooted and tile captures local", async () => {
    const lines = ["let value: Box<"];
    for (let index = 0; index < 6000; index++) {
      lines.push(`  Type${index}${index < 5999 ? "," : ""}`);
    }
    lines.push(">");
    await setUp(lines.join("\r\n"));

    const captures = await rawCaptures(3000, 3006);
    assert.ok(captures.length <= 16);
    assert.equal(
      captures.every(
        (capture) =>
          capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
      ),
      true,
    );

    const query = fs.readFileSync(HIGHLIGHTS_PATH, "utf8");
    assert.ok(query.includes("(#is? test.childOfType type_arguments)"));
    assert.doesNotMatch(query, /\(type_arguments\s+"[<>]"/);
  });

  it("keeps a 6000-row interpolated string bounded to the requested tile", async () => {
    const lines = ['let value = """'];
    for (let index = 0; index < 6000; index++) lines.push(`  \\(value_${index})`);
    lines.push('"""');
    await setUp(lines.join("\r\n"));

    const captures = await rawCaptures(3000, 3006);
    assert.ok(captures.length <= 64);
    const delimiters = captures.filter((capture) =>
      capture.name.startsWith("punctuation.section.embedded."),
    );
    assert.equal(delimiters.length, 12);
    assert.equal(
      delimiters.every(
        (capture) =>
          capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
      ),
      true,
    );

    const query = fs.readFileSync(HIGHLIGHTS_PATH, "utf8");
    assert.doesNotMatch(query, /\((?:line_string_literal|multi_line_string_literal)\s+"\\\\\("/);
    assert.ok(
      query.includes('(#is? test.childOfType "line_string_literal multi_line_string_literal")'),
    );
    assert.ok(query.includes('(#is? test.typeAt "nextSibling interpolated_expression )")'));
    assert.ok(query.includes('(#is? test.typeAt "previousSibling interpolated_expression")'));
  });
});
