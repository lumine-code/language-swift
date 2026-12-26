const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Swift operator and call precedence", () => {
  const { cases } = require("../../spec/fixtures/upstream-precedence.json");
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-swift");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.swift"));
  });

  afterEach(() => editor?.destroy());

  const rootNode = () => editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
  const shape = (node) =>
    `(${node.type}${node.namedChildren.map((child) => " " + shape(child)).join("")})`;

  function check(source, expectedTree) {
    const root = rootNode();
    assert.equal(root.hasError, false);
    assert.equal(root.text, source);
    assert.equal(shape(root), expectedTree);
    return root;
  }

  for (const { name, source, expectedTree } of cases) {
    it(name + " through incremental identifier edits and undo", async () => {
      editor.setText(source);
      assert.equal(await editor.whenGrammarSettled(), true);
      const original = check(source, expectedTree);
      const identifier = original.descendantsOfType("simple_identifier")[0];
      assert.notEqual(identifier, undefined);
      const replacement = "precedenceValue";
      const edited =
        source.slice(0, identifier.startIndex) + replacement + source.slice(identifier.endIndex);
      editor.getBuffer().clearUndoStack();
      editor
        .getBuffer()
        .setTextInRange([identifier.startPosition, identifier.endPosition], replacement);
      assert.equal(await editor.whenGrammarSettled(), true);
      check(edited, expectedTree);
      editor.undo();
      assert.equal(await editor.whenGrammarSettled(), true);
      assert.equal(editor.getText(), source);
      check(source, expectedTree);
    });
  }
});
