const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("language-swift editor line comments", () => {
  let editor;
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-swift");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.swift"));
  });
  afterEach(async () => {
    editor.destroy();
    await lumine.packages.deactivatePackage("language-swift");
  });
  it("comments source with a valid two-slash marker and round-trips it", async () => {
    editor.setText("value\n");
    editor.setCursorBufferPosition([0, 0]);
    await editor.whenGrammarSettled();
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "// value\n");
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "value\n");
  });
  it("removes an existing language line comment without leaving an operator", async () => {
    editor.setText("// value\n");
    editor.setCursorBufferPosition([0, 0]);
    await editor.whenGrammarSettled();
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "value\n");
  });
});
