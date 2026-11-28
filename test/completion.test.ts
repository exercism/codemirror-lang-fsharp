// These tests put the cursor at the `‸` in each snippet of code and ask every
// completion source the language provides what it would offer there.

import { expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree } from "@codemirror/language";
import { CompletionContext } from "@codemirror/autocomplete";
import type { CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { fsharp } from "../dist/index.js";

async function labelsAt(code: string, explicit = false) {
  const pos = code.indexOf("‸");
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  // A new state parses for a short time and then stops, which on a busy machine
  // leaves the tree unfinished. This finishes the parse, and the empty
  // transaction hands the finished tree to the state.
  const created = EditorState.create({ doc, extensions: [fsharp()] });
  ensureSyntaxTree(created, doc.length, 5000);
  const state = created.update({}).state;
  const context = new CompletionContext(state, pos, explicit);
  const sources = state.languageDataAt<CompletionSource>("autocomplete", pos);
  const labels: string[] = [];
  for (const source of sources) {
    const result = (await source(context)) as CompletionResult | null;
    if (result) for (const option of result.options) labels.push(option.label);
  }
  return labels;
}

async function offers(code: string, ...names: string[]) {
  const labels = await labelsAt(code);
  for (const name of names) expect(labels).toContain(name);
}

async function withholds(code: string, ...names: string[]) {
  const labels = await labelsAt(code);
  for (const name of names) expect(labels).not.toContain(name);
}

test("keywords, built-in functions and snippets are offered", async () => {
  await offers("let x = m‸", "match", "module", "printfn", "List");
  const labels = await labelsAt("l‸");
  expect(labels.filter((l) => l == "let").length).toBeGreaterThan(1);
});

test("functions of a core module are offered after its name and a dot", async () => {
  await offers("let x = List.m‸", "map", "mapi", "max");
  await offers("let x = Seq.f‸", "filter", "fold");
  await offers("let x = Map.‸", "add", "tryFind");
  await offers("let x = String.‸", "concat", "Join");
  await offers("let x = Option.d‸", "defaultValue");
  await withholds("let x = List.m‸", "match", "printfn");
});

test("names declared earlier in the file are offered", async () => {
  await offers("let total = 1\nlet square x = x * x\nlet y = t‸", "total", "square");
  await offers("type Shape =\n    | Circle of float\n    | Square of float\n\nlet s = C‸", "Shape", "Circle", "Square");
  await offers("type Person = { Name: string }\nlet p: P‸", "Person");
  await offers("module Helpers =\n    let a = 1\n\nlet b = H‸", "Helpers");
});

test("names declared later are not offered", async () => {
  await withholds("let y = t‸\nlet total = 1", "total");
});

test("parameters are offered inside their function only", async () => {
  await offers("let add first second =\n    f‸", "first", "second");
  await withholds("let add first second = first + second\nlet z = f‸", "first", "second");
  await offers("let f = fun value -> v‸", "value");
  await offers("let rec loop acc n =\n    if n = 0 then acc else l‸", "loop", "acc");
  await withholds("let notRec n =\n    n‸", "notRec");
});

test("pattern variables are offered in their rule", async () => {
  const code = "let f x =\n    match x with\n    | Some inner when i‸ -> 1\n    | other -> 0";
  await offers(code, "inner");
  await withholds(code, "other");
  await offers("let f x =\n    match x with\n    | (first, rest) -> f‸", "first", "rest");
  await offers("let f xs =\n    for item in xs do\n        printfn \"%d\" i‸", "item");
});

test("local lets are offered later in their block only", async () => {
  await offers("let f () =\n    let local = 1\n    l‸", "local");
  await withholds("let f () =\n    let local = 1\n    local\nlet g = l‸", "local");
});

test("nothing is offered in strings or comments", async () => {
  expect(await labelsAt('let total = 1\nlet s = "t‸"')).toEqual([]);
  expect(await labelsAt("let total = 1\n// t‸")).toEqual([]);
  expect(await labelsAt("let total = 1\n(* t‸ *)")).toEqual([]);
});
