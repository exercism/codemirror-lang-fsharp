// The grammar tests check the tree. These check what the tree is for: that the
// highlighter tags the right nodes, that new lines are indented after a line
// that opens a block, and that blocks fold.

import { expect, test } from "bun:test";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree, foldable, getIndentation, indentUnit } from "@codemirror/language";
import { fsharp, fsharpLanguage } from "../dist/index.js";

const probe = tagHighlighter([
  { tag: t.controlKeyword, class: "control" },
  { tag: t.definitionKeyword, class: "definition" },
  { tag: t.modifier, class: "modifier" },
  { tag: t.keyword, class: "keyword" },
  { tag: t.number, class: "number" },
  { tag: t.special(t.string), class: "interpolated" },
  { tag: t.string, class: "string" },
  { tag: t.character, class: "char" },
  { tag: t.lineComment, class: "comment" },
  { tag: t.blockComment, class: "blockComment" },
  { tag: t.namespace, class: "namespace" },
  { tag: t.definition(t.variableName), class: "defVariable" },
  { tag: t.function(t.variableName), class: "call" },
  { tag: t.function(t.propertyName), class: "methodCall" },
  { tag: t.variableName, class: "variable" },
  { tag: t.definition(t.typeName), class: "defType" },
  { tag: t.definition(t.constant(t.typeName)), class: "defCase" },
  { tag: t.constant(t.typeName), class: "constructor" },
  { tag: t.special(t.typeName), class: "typeVariable" },
  { tag: t.typeName, class: "type" },
  { tag: t.definition(t.propertyName), class: "defProperty" },
  { tag: t.propertyName, class: "property" },
  { tag: t.arithmeticOperator, class: "arithmetic" },
  { tag: t.compareOperator, class: "compare" },
  { tag: t.definitionOperator, class: "defOperator" },
  { tag: t.typeOperator, class: "typeOperator" },
  { tag: t.operator, class: "operator" },
  { tag: t.bool, class: "bool" },
  { tag: t.meta, class: "meta" },
]);

function classes(code: string) {
  const tree = fsharpLanguage.parser.parse(code);
  const found: { [text: string]: string } = {};
  highlightTree(tree, probe, (from, to, cls) => {
    found[code.slice(from, to)] = cls;
  });
  return found;
}

test("the highlighter tags each kind of token", () => {
  const code = [
    "module Shapes",
    "open System",
    "[<Literal>]",
    "let private limit = 10 // note",
    "type Shape<'T> =",
    "    | Circle of radius: float",
    "(* block *)",
    "let area shape =",
    "    match shape with",
    "    | Circle r when r > 0.0 -> Math.PI * r ** 2.0",
    "    | _ -> List.length [ 'c' ] |> float",
    'let s = "text" + $"{area}"',
    "let b = true && false",
  ].join("\n");
  const found = classes(code);
  expect(found["module"]).toBe("definition");
  expect(found["Shapes"]).toBe("namespace");
  expect(found["open"]).toBe("definition");
  expect(found["System"]).toBe("namespace");
  expect(found["Literal"]).toContain("meta");
  expect(found["private"]).toBe("modifier");
  expect(found["let"]).toBe("keyword");
  expect(found["limit"]).toBe("defVariable");
  expect(found["10"]).toBe("number");
  expect(found["// note"]).toBe("comment");
  expect(found["(* block *)"]).toBe("blockComment");
  expect(found["Shape"]).toBe("defType");
  expect(found["'T"]).toBe("typeVariable");
  expect(found["Circle"]).toBe("constructor");
  expect(found["radius"]).toBe("defProperty");
  expect(found["float"]).toBe("variable");
  expect(found["area"]).toBe("defVariable");
  expect(found["shape"]).toBe("variable");
  expect(found["match"]).toBe("control");
  expect(found["when"]).toBe("control");
  expect(found["r"]).toBe("variable");
  expect(found["Math"]).toBe("variable");
  expect(found["PI"]).toBe("property");
  expect(found["**"]).toBe("arithmetic");
  expect(found[">"]).toBe("compare");
  expect(found["->"]).toBe("typeOperator");
  expect(found["length"]).toBe("methodCall");
  expect(found["'c'"]).toBe("char");
  expect(found["|>"]).toBe("operator");
  expect(found['"text"']).toBe("string");
  expect(found['$"{area}"']).toBe("interpolated");
  expect(found["="]).toBe("defOperator");
  expect(found["true"]).toBe("bool");
});

test("definitions of unions, functions and calls are tagged", () => {
  const found = classes("type T =\n    | Leaf\n    | Node of int\nlet add x y = x + y\nlet z = add 1 2");
  expect(found["T"]).toBe("defType");
  expect(found["Leaf"]).toBe("defCase");
  expect(found["Node"]).toBe("defCase");
  expect(found["int"]).toBe("type");
  expect(found["add"]).toBe("call");
  expect(found["x"]).toBe("variable");
});

function indentAfter(code: string) {
  const doc = code + "\n";
  const state = EditorState.create({ doc, extensions: [fsharp(), indentUnit.of("    ")] });
  ensureSyntaxTree(state, doc.length, 5000);
  return getIndentation(state.update({}).state, doc.length);
}

test("new lines are indented after a line that opens a block", () => {
  expect(indentAfter("let f x =")).toBe(4);
  expect(indentAfter("let f x =\n    match x with")).toBe(8);
  expect(indentAfter("let f x =\n    match x with\n    | Some y ->")).toBe(8);
  expect(indentAfter("let f x =\n    if x then")).toBe(8);
  expect(indentAfter("let f x =\n    xs |> List.map (fun x ->")).toBe(8);
  expect(indentAfter("let f x =\n    x + 1")).toBe(4);
  expect(indentAfter("let x = 1")).toBe(0);
  expect(indentAfter("type Shape =")).toBe(4);
});

test("functions, match rules and lists fold", () => {
  const code = "let f x =\n    match x with\n    | 1 ->\n        let y = 2\n        y\n    | _ -> 0\n\nlet xs = [\n    1\n    2\n]\n";
  const state = EditorState.create({ doc: code, extensions: [fsharp()] });
  ensureSyntaxTree(state, code.length, 5000);
  const s = state.update({}).state;
  expect(foldable(s, 0, s.doc.line(1).to)).toEqual({ from: s.doc.line(1).to, to: s.doc.line(6).to });
  expect(foldable(s, s.doc.line(3).from, s.doc.line(3).to)).toEqual({ from: s.doc.line(3).to, to: s.doc.line(5).to });
  expect(foldable(s, s.doc.line(8).from, s.doc.line(8).to)).not.toBeNull();
});
