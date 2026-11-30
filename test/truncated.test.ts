import { expect, test } from "bun:test";
import { fsharpLanguage } from "../dist/index.js";

const program = `module Greeter

(* Says "hello \\" there" (* nested "quote" *) to someone *)
let greet name =
    // printf "a comment"
    let letter = 'a'
    match name with
    | "" -> """triple "quoted" text"""
    | other -> sprintf $"Hi {other}\\n" + @"C:\\path"

[<Literal>]
let Total = 1.5e3
`;

// The editor parses a file that ends wherever the student is typing.
test("a program cut off at any point parses", () => {
  for (let end = 0; end <= program.length; end++) {
    const text = program.slice(0, end);
    expect(fsharpLanguage.parser.parse(text).length).toBe(end);
  }
});

for (const text of ['(* "', '(* "a', '(* "a\\', '(* "a\\"', '(* (* "', 'let x = 1 (* "', '(* "a" *', 'let f =\n  (* "']) {
  test(`an unfinished comment parses: ${JSON.stringify(text)}`, () => {
    expect(fsharpLanguage.parser.parse(text).length).toBe(text.length);
  });
}
