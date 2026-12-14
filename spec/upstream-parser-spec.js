describe("Swift 6 concurrency and strict memory safety syntax", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-swift");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.swift"));
  });

  afterEach(() => editor?.destroy());

  it("parses and highlights sending parameters and return values", async () => {
    editor.setText("func transfer(_ value: sending Object) -> sending Object { value }\n");
    await editor.languageMode.ready;
    expect(editor.languageMode.tree.rootNode.hasError).toBe(false);
    for (const column of [23, 42]) {
      expect(editor.scopeDescriptorForBufferPosition([0, column]).getScopesArray()).toContain(
        "storage.modifier.swift",
      );
    }
  });

  it("highlights contextual keywords only in their Swift roles", async () => {
    const declarations = [
      "actor Counter {}",
      'macro stringify<T>(_ value: T) -> (T, String) = #externalMacro(module: "M", type: "S")',
      "func pack<each T>(_ value: repeat each T) where repeat each T: Equatable {",
      "    repeat print(each value)",
      "}",
      "struct Handle: ~Copyable { consuming func close() { discard self } }",
      "func move(_ value: [Int]) -> [Int] { let copied = copy value; return consume value }",
    ].join("\n");
    const identifiers = "\nlet each = 1\nlet actor = 2\n";
    const source = declarations + identifiers;
    editor.setText(source);
    await editor.languageMode.ready;
    expect(editor.languageMode.tree.rootNode.hasError).toBe(false);

    const expectedScopes = {
      actor: "storage.type.swift",
      macro: "storage.type.function.swift",
      each: "keyword.control.swift",
      discard: "keyword.control.swift",
      consume: "keyword.control.swift",
      copy: "keyword.control.swift",
    };
    const buffer = editor.getBuffer();
    for (const match of source.matchAll(/\b(actor|macro|each|discard|consume|copy)\b/g)) {
      const position = buffer.positionForCharacterIndex(match.index);
      const scopes = editor.scopeDescriptorForBufferPosition(position).getScopesArray();
      const keywordScope = expectedScopes[match[0]];
      if (match.index < declarations.length) {
        expect(scopes).withContext(match[0]).toContain(keywordScope);
      } else {
        expect(scopes).withContext(match[0]).toContain("variable.other.swift");
        expect(scopes).withContext(match[0]).not.toContain(keywordScope);
      }
    }
  });

  it("keeps multiline regex literals valid with CRLF line endings", async () => {
    editor.setText("let pattern = #/\r\n    [A-Z]+\r\n    /#\r\n");
    await editor.languageMode.ready;
    const root = editor.languageMode.tree.rootNode;
    expect(root.hasError).toBe(false);
    expect(root.descendantsOfType("regex_literal").length).toBe(1);
  });

  for (const statement of ["@MainActor func task() {}\n  weak var item: Object?", "open()"]) {
    it(`accepts later switch-case statements starting with ${statement.split(" ")[0]}`, async () => {
      editor.setText(`switch value {\ncase 0:\n  run()\n  ${statement}\ndefault: break\n}\n`);
      await editor.languageMode.ready;
      expect(editor.languageMode.tree.rootNode.hasError).toBe(false);
      editor.getBuffer().append("let after = 1\n");
      await editor.languageMode.atTransactionEnd();
      expect(editor.languageMode.tree.rootNode.hasError).toBe(false);
    });
  }
});
