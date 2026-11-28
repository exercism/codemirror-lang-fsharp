import { parser } from "./syntax.grammar";
import {
  LRLanguage,
  LanguageSupport,
  indentNodeProp,
  foldNodeProp,
  foldInside,
  delimitedIndent,
  TreeIndentContext,
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode } from "@lezer/common";
import { globalCompletion, localCompletionSource, moduleMemberCompletion, snippets } from "./complete";

export { parser, globalCompletion, localCompletionSource, moduleMemberCompletion, snippets };

// A line that ends with one of these opens a block, so the next line is
// indented one more level.
const opensBlock = /(=|->|\bthen|\belse|\bdo|\bwith|\btry|\bfinally|\bfunction|\bstruct|\bclass|\binterface|\(|\[|\[\||\{|\{\|)\s*(\/\/.*)?$/;

// F# indentation follows the layout of the lines above. A new line takes the
// indentation of the line above it, one level deeper if that line opens a
// block, as `let f x =` and `| Some x ->` do.
function layoutIndent(context: TreeIndentContext): number {
  const { state, pos } = context;
  let line = state.doc.lineAt(pos);
  // Look at the previous line that has code on it.
  for (;;) {
    if (line.number == 1) return 0;
    line = state.doc.line(line.number - 1);
    if (/\S/.test(line.text) && line.from < pos) break;
  }
  const indent = context.lineIndent(line.from);
  const before = line.text.slice(0, Math.max(0, pos - line.from));
  return opensBlock.test(before) ? indent + context.unit : indent;
}

function foldBlock(node: SyntaxNode, state: EditorState) {
  const from = state.doc.lineAt(node.from).to;
  return node.to > from ? { from, to: node.to } : null;
}

export const fsharpLanguage = LRLanguage.define({
  name: "fsharp",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        "Program Block TypeBody": layoutIndent,
        "ParenthesizedExpression Unit": delimitedIndent({ closing: ")" }),
        ListExpression: delimitedIndent({ closing: "]" }),
        ArrayExpression: delimitedIndent({ closing: "|]" }),
        "RecordExpression RecordType": delimitedIndent({ closing: "}" }),
      }),
      foldNodeProp.add({
        "Block TypeBody": foldBlock,
        "ParenthesizedExpression ListExpression ArrayExpression RecordExpression RecordType": foldInside,
        BlockComment: (node) => ({ from: node.from + 2, to: node.to - 2 }),
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "//", block: { open: "(*", close: "*)" } },
    closeBrackets: { brackets: ["(", "[", "{", '"'] },
    indentOnInput: /^\s*(\)|\]|\}|\|\]|\|\})$/,
    wordChars: "'",
  },
});

export function fsharp() {
  return new LanguageSupport(fsharpLanguage, [
    fsharpLanguage.data.of({ autocomplete: localCompletionSource }),
    fsharpLanguage.data.of({ autocomplete: moduleMemberCompletion }),
    fsharpLanguage.data.of({ autocomplete: globalCompletion }),
  ]);
}
