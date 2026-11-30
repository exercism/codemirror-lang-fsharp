// External tokenizers for the F# grammar.
//
// F# uses the offside rule. A block (the body of a `let`, a match arm, the
// branch of an `if`) starts at the column of its first token, and ends when a
// later line starts to the left of that column. Two lines of a block that start
// at the same column are separate items. The context tracker keeps a stack of
// the open blocks and brackets with their columns, and the `layout` tokenizer
// emits zero-width tokens that the grammar uses to delimit blocks.

import { ExternalTokenizer, ContextTracker, InputStream } from "@lezer/lr";
import {
  BlockComment,
  blockStart,
  blockSep,
  blockEnd,
  Number as NumberToken,
  typeArgsOpen,
  typeArgsClose,
  ParenL,
  ParenR,
  BracketL,
  BracketR,
  BraceL,
  BraceR,
  ArrayL,
  ArrayR,
  AnonL,
  AnonR,
  IndexL,
  bar,
  then,
  _if,
  elif,
  _else,
  _with,
  _in,
  and,
  _do,
  done,
  to,
  downto,
} from "./syntax.grammar.terms";

const enum Kind {
  Top,
  Block,
  Bracket,
}

class Context {
  readonly hash: number;
  constructor(
    readonly parent: Context | null,
    readonly kind: Kind,
    readonly column: number,
    // Whether the block's first token is on the same line as the token that
    // opened it, as in `let f = function`.
    readonly sameLine = false,
  ) {
    this.hash = parent
      ? (parent.hash * 31 + column * 8 + kind * 2 + (sameLine ? 1 : 0) + 1) | 0
      : column;
  }
}

const top = new Context(null, Kind.Top, 0);

const newline = 10,
  carriageReturn = 13,
  space = 32,
  tab = 9,
  bom = 0xfeff,
  parenOpen = 40,
  parenClose = 41,
  star = 42,
  slash = 47,
  quote = 34,
  pipe = 124,
  bracketClose = 93,
  braceClose = 125,
  lessThan = 60,
  greaterThan = 62,
  dot = 46,
  underscore = 95,
  apostrophe = 39;

function isWordChar(ch: number) {
  return (
    (ch >= 97 && ch <= 122) ||
    (ch >= 65 && ch <= 90) ||
    (ch >= 48 && ch <= 57) ||
    ch == underscore ||
    ch == apostrophe ||
    (ch >= 0xa1 && ch != bom)
  );
}

function isLetter(ch: number) {
  return (ch >= 97 && ch <= 122) || (ch >= 65 && ch <= 90);
}

function isDigit(ch: number) {
  return ch >= 48 && ch <= 57;
}

const opChars = new Set("!%&*+-./<=>?@^|~$:".split("").map((c) => c.charCodeAt(0)));

function isOpChar(ch: number) {
  return opChars.has(ch);
}

// Skips a block comment that starts at `off`, which may nest. Returns the
// offset after it, or -1 if there is no block comment there. `(*)` is the
// multiplication operator in brackets, not a comment.
function skipBlockComment(input: InputStream, off: number): number {
  if (input.peek(off) != parenOpen || input.peek(off + 1) != star || input.peek(off + 2) == parenClose)
    return -1;
  let depth = 1;
  off += 2;
  for (;;) {
    const ch = input.peek(off);
    if (ch < 0) return off;
    if (ch == parenOpen && input.peek(off + 1) == star && input.peek(off + 2) != parenClose) {
      depth++;
      off += 2;
    } else if (ch == star && input.peek(off + 1) == parenClose) {
      off += 2;
      if (--depth == 0) return off;
    } else if (ch == quote) {
      off++;
      while (input.peek(off) >= 0 && input.peek(off) != quote) {
        if (input.peek(off) == 92 && input.peek(off + 1) >= 0) off++;
        off++;
      }
      // The file can end inside the string.
      if (input.peek(off) >= 0) off++;
    } else {
      off++;
    }
  }
}

interface Ahead {
  // Offset of the next real token from the current position.
  offset: number;
  // Whether a line break comes before it.
  newLine: boolean;
  // Its column, when it is the first token on its line.
  column: number;
}

// Looks past whitespace and comments to the next token.
function lookAhead(input: InputStream, start = 0): Ahead {
  let off = start,
    newLine = false,
    column = 0;
  for (;;) {
    const ch = input.peek(off);
    if (ch == newline) {
      newLine = true;
      column = 0;
      off++;
    } else if (ch == space || ch == tab) {
      column++;
      off++;
    } else if (ch == carriageReturn || ch == bom) {
      off++;
    } else if (ch == slash && input.peek(off + 1) == slash) {
      while (input.peek(off) >= 0 && input.peek(off) != newline) off++;
    } else {
      const end = skipBlockComment(input, off);
      if (end < 0) break;
      for (let i = off; i < end; i++) {
        if (input.peek(i) == newline) {
          newLine = true;
          column = 0;
        } else column++;
      }
      off = end;
    }
  }
  return { offset: off, newLine, column };
}

// The column of the token at `off`, counted from the start of its line.
function columnAt(input: InputStream, off: number): number {
  let column = 0;
  for (let i = off - 1; ; i--) {
    const ch = input.peek(i);
    if (ch < 0 || ch == newline) return column;
    if (ch != bom && ch != carriageReturn) column++;
  }
}

function tokenColumn(input: InputStream, start: number): number {
  const ahead = lookAhead(input, start);
  return ahead.newLine ? ahead.column : columnAt(input, ahead.offset);
}

function wordAt(input: InputStream, off: number): string {
  let word = "";
  for (let ch = input.peek(off); isWordChar(ch); ch = input.peek(++off)) word += String.fromCharCode(ch);
  // `do!` and `let!` are words of their own.
  if (input.peek(off) == 33 && input.peek(off + 1) != 61) word += "!";
  return word;
}

function operatorAt(input: InputStream, off: number): string {
  let op = "";
  for (let ch = input.peek(off); isOpChar(ch); ch = input.peek(++off)) op += String.fromCharCode(ch);
  return op;
}

// Keywords that end an open block when the block can't take them, such as the
// `else` after `if a then b`.
const closingWords: { [word: string]: number } = {
  then,
  elif,
  else: _else,
  with: _with,
  in: _in,
  and,
  do: _do,
  done,
  to,
  downto,
};

// Words that continue the item above them when they start a line, so the line
// gets no blockSep.
const continuingWords = new Set(["then", "else", "elif", "with", "and", "done", "end", "in", "do", "to", "downto", "of", "when", "or", "finally"]);

function isClosingBracket(input: InputStream, off: number) {
  const ch = input.peek(off);
  if (ch == parenClose || ch == bracketClose || ch == braceClose) return true;
  return ch == pipe && (input.peek(off + 1) == bracketClose || input.peek(off + 1) == braceClose);
}

function isBar(input: InputStream, off: number) {
  return input.peek(off) == pipe && !isOpChar(input.peek(off + 1)) && !isClosingBracket(input, off);
}

// Whether a line that starts with the token at `off` continues the line above.
function continuesLine(input: InputStream, off: number): boolean {
  const ch = input.peek(off);
  if (isClosingBracket(input, off) || ch == 44 /* , */) return true;
  if (isLetter(ch)) return continuingWords.has(wordAt(input, off));
  const op = operatorAt(input, off);
  if (!op) return false;
  const next = input.peek(off + op.length);
  // `@"` and `$"` start strings.
  if ((op == "@" || op == "$" || op == "$@" || op == "@$") && next == quote) return false;
  // `!x`, `-1` and `?x` start a new expression.
  if (op == "!" || op == "?" || op == "~~~") return false;
  if ((op == "-" || op == "+") && next != space) return false;
  return true;
}

export const layout = new ExternalTokenizer(
  (input, stack) => {
    const context: Context = stack.context;
    const ahead = lookAhead(input);
    const off = ahead.offset;
    const atEnd = input.peek(off) < 0;

    if (context.kind == Kind.Block && stack.canShift(blockEnd)) {
      if (atEnd) return input.acceptToken(blockEnd);
      if (ahead.newLine && ahead.column < context.column) {
        // A `|` may sit to the left of the block it continues, as in
        // `let f = function` followed by its rules on the next lines.
        const undentedBar =
          isBar(input, off) &&
          stack.canShift(bar) &&
          context.parent != null &&
          (ahead.column > context.parent.column || (context.sameLine && ahead.column == context.parent.column));
        if (!undentedBar) return input.acceptToken(blockEnd);
      }
      // A block may start at the column of its parent, as a union type does
      // when its `|` lines sit under the `type`. Any other line at that column
      // ends the block.
      if (
        ahead.newLine &&
        context.parent && context.parent.kind != Kind.Bracket &&
        context.column == context.parent.column &&
        ahead.column == context.column &&
        !isBar(input, off)
      )
        return input.acceptToken(blockEnd);
      if (isClosingBracket(input, off)) return input.acceptToken(blockEnd);
      if (isBar(input, off) && !stack.canShift(bar)) return input.acceptToken(blockEnd);
      if (isLetter(input.peek(off))) {
        const term = closingWords[wordAt(input, off)];
        if (term != null && !stack.canShift(term)) return input.acceptToken(blockEnd);
      }
    }

    if (
      ahead.newLine &&
      !atEnd &&
      ahead.column == context.column &&
      stack.canShift(blockSep) &&
      !continuesLine(input, off)
    )
      return input.acceptToken(blockSep);

    // `else if` on one line continues the `if` chain, like `elif`.
    if (stack.canShift(blockStart) && !(wordAt(input, off) == "if" && stack.canShift(_if)))
      input.acceptToken(blockStart);
  },
  { contextual: true },
);

export const comments = new ExternalTokenizer((input) => {
  const end = skipBlockComment(input, 0);
  if (end > 0) input.acceptToken(BlockComment, end);
});

export const numbers = new ExternalTokenizer((input) => {
  if (!isDigit(input.next)) return;
  let off = 0;
  const ch1 = input.peek(1);
  if (input.next == 48 && (ch1 == 120 || ch1 == 88 || ch1 == 111 || ch1 == 79 || ch1 == 98 || ch1 == 66)) {
    // 0x1F, 0o17, 0b101
    off = 2;
    while (isWordChar(input.peek(off)) && input.peek(off) != apostrophe) off++;
    return input.acceptToken(NumberToken, off);
  }
  while (isDigit(input.peek(off)) || input.peek(off) == underscore) off++;
  // `1.5` and `1.` are floats, but `1..10` is a range.
  if (input.peek(off) == dot && input.peek(off + 1) != dot && !isLetter(input.peek(off + 1))) {
    off++;
    while (isDigit(input.peek(off)) || input.peek(off) == underscore) off++;
  }
  const e = input.peek(off);
  if (e == 101 || e == 69) {
    let o = off + 1;
    if (input.peek(o) == 43 || input.peek(o) == 45) o++;
    if (isDigit(input.peek(o))) {
      off = o;
      while (isDigit(input.peek(off))) off++;
    }
  }
  // Suffixes such as `L`, `uy`, `m` and `f`.
  while (isLetter(input.peek(off))) off++;
  input.acceptToken(NumberToken, off);
});

// Characters that may appear between the angle brackets of a type argument
// list, as in `Map<string, int list>` or `Func<int -> int>`.
function isTypeArgChar(ch: number) {
  return isWordChar(ch) || ch == space || ch == 44 || ch == dot || ch == star || ch == 45 || ch == 91 || ch == 93 || ch == 40 || ch == 41 || ch == 35 || ch == 58 || ch == 94;
}

export const angles = new ExternalTokenizer((input, stack) => {
  if (input.next == greaterThan) {
    if (stack.canShift(typeArgsClose)) input.acceptToken(typeArgsClose, 1);
    return;
  }
  if (input.next != lessThan || !stack.canShift(typeArgsOpen)) return;
  // A type argument list follows a name with no space, as in `List<int>`.
  if (!isWordChar(input.peek(-1))) return;
  let depth = 1;
  for (let off = 1; ; off++) {
    const ch = input.peek(off);
    if (ch == lessThan) depth++;
    else if (ch == greaterThan) {
      if (input.peek(off - 1) == 45) continue; // the `>` of `->`
      if (--depth == 0) return input.acceptToken(typeArgsOpen, 1);
    } else if (!isTypeArgChar(ch)) return;
  }
}, { contextual: true });

const openers = new Map<number, number>([
  [ParenL, 1],
  [BracketL, 1],
  [BraceL, 1],
  [ArrayL, 2],
  [AnonL, 2],
  [IndexL, 2],
]);

const closers = new Set([ParenR, BracketR, BraceR, ArrayR, AnonR]);

export const trackLayout = new ContextTracker<Context>({
  start: top,
  shift(context, term, stack, input) {
    if (term == blockStart) {
      const ahead = lookAhead(input, 0);
      const column = ahead.newLine ? ahead.column : columnAt(input, ahead.offset);
      return new Context(context, Kind.Block, column, !ahead.newLine);
    }
    if (term == blockEnd) return context.kind == Kind.Block && context.parent ? context.parent : context;
    const length = openers.get(term);
    if (length != null) return new Context(context, Kind.Bracket, tokenColumn(input, length));
    if (closers.has(term)) {
      let cx = context;
      while (cx.kind == Kind.Block && cx.parent) cx = cx.parent;
      return cx.kind == Kind.Bracket && cx.parent ? cx.parent : cx;
    }
    return context;
  },
  hash: (context) => context.hash,
});
