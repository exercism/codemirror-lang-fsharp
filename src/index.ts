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

export { parser };

export const fsharpLanguage = LRLanguage.define({
  name: "fsharp",
  parser: parser.configure({
    props: [],
  }),
  languageData: {
    commentTokens: { line: "//", block: { open: "(*", close: "*)" } },
    closeBrackets: { brackets: ["(", "[", "{", '"'] },
  },
});

export function fsharp() {
  return new LanguageSupport(fsharpLanguage);
}
