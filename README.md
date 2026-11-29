# F# language support for CodeMirror

![NPM Version](https://img.shields.io/npm/v/@exercism/codemirror-lang-fsharp)

This package gives the CodeMirror 6 editor a Lezer grammar for F#, with highlighting, indentation, folding and autocompletion.
Exercism uses it in the in-browser editor for the F# track.

⚠️ Keep the versions of these dependencies as they are, so that the package works on the Exercism website:

```json
"@codemirror/language": "^6.10.1",
"@lezer/highlight": "^1.2.0",
"@lezer/lr": "^1.4.0"
```

## Install

- NPM: `npm install @exercism/codemirror-lang-fsharp`
- Yarn: `yarn add @exercism/codemirror-lang-fsharp`
- Bun: `bun add @exercism/codemirror-lang-fsharp`

## Usage

```js
import { EditorView, basicSetup } from "codemirror";
import { fsharp } from "@exercism/codemirror-lang-fsharp";

new EditorView({
  extensions: [basicSetup, fsharp()],
  parent: document.body,
});
```

## What it does

- It highlights keywords, strings, numbers, comments, definitions, function calls, types, union cases, record fields, attributes and operators.
- It indents a new line after a line that opens a block, such as a line that ends in `=`, `->`, `then`, `else`, `do` or `with`, and folds blocks, types, lists, records and block comments.
- Its autocompletion offers:
  - keywords, common functions such as `printfn` and `failwith`, built-in types, and snippets for a function, `let rec`, a lambda, `match`, `if`/`then`/`else`, `for`, a record type, a discriminated union and a module.
  - the functions of `List`, `Seq`, `Array`, `Map`, `Set`, `String`, `Option` and `Result` after the module name and a dot, as in `List.map`.
  - the names declared in the file that are in scope at the cursor: `let` bindings, parameters, lambda parameters, the variables bound by a match rule or a `for` loop, types, union cases, exceptions and modules.

Autocompletion is switched off inside strings and comments.

## How the grammar reads indentation

F# uses the offside rule: indentation decides where a block ends.
The layout tokenizer in `src/tokens.ts` adds three invisible tokens for the grammar to use. One opens a block, one separates its items, and one closes it.

- The file is a block at column 0, so a line at the left margin starts a new declaration.
- The `=` of a `let`, `type` or `module`, the `->` of a lambda or match rule, and `then`, `else`, `do`, `try` and `finally` open a block at the column of the next token.
- A line at that column starts the next item, unless it starts with an operator such as `|>` or a word such as `else`, `with` or `and`. Those lines carry on the line above.
- A line further left closes the block. A `|` may sit to the left of the block it belongs to, as in `let f = function` followed by its rules.
- A block also closes in front of a closing bracket, or a keyword that can't go inside it. That is how `if a then b else c` works on one line.
- Inside brackets, a line at the column of the first item starts a new item, as in a list written one item per line.

The same file reads nested block comments, numbers (so that `1..10` is a range), and the angle brackets of type arguments such as `List<int>`.

## Prerequisites

- [Bun](https://bun.sh/)

## Setup

Run `bun install` to install all dependencies.

## Developing

To help with development, run `bun run dev`.
This starts a [Vite](https://vite.dev/) dev server (usually at http://localhost:5173/) that renders `index.html` with some sample F# code.

The grammar is in `src/syntax.grammar`, the external tokenizers are in `src/tokens.ts`, the highlighting is in `src/highlight.ts`, and the completion is in `src/complete.ts` and `src/modules.ts`.

## Building

Run `bun run prepare` to build the package into `dist/`.
It runs Rollup under Bun's runtime, because one of the Rollup plugins doesn't load in recent versions of Node.

## Testing

Run `bun run test`. It builds the package and then runs the tests in `test/`.

- `test/cases/*.txt` hold the grammar tests, in [Lezer's test format](https://lezer.codemirror.net/docs/guide/#running-the-grammar).
- `test/completion.test.ts` checks what the completion offers at a given position.
- `test/editor.test.ts` checks the highlighting, indentation and folding.

## Publishing

To publish a new version, set `version` in `package.json` and commit it.
Then push a tag made of `v` followed by that version, for example `v1.0.0`.
The tag starts the Publish workflow, which builds and tests the package and publishes it to npm.
If the tag differs from `version`, the workflow stops before it publishes.
