import {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource,
  ifNotIn,
  snippetCompletion as snip,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { SyntaxNode } from "@lezer/common";
import { moduleMembers } from "./modules";
import { completeWords } from "./complete-words";

// Nodes where no completion is offered.
const dontComplete = ["StringLiteral", "InterpolatedString", "Char", "LineComment", "BlockComment"];

const keywords = (
  "abstract and as assert base begin class default delegate do done downcast downto elif else end " +
  "exception extern false finally fixed for fun function global if in inherit inline interface internal " +
  "lazy let match member module mutable namespace new not null of open or override private public rec " +
  "return static struct then to true try type upcast use val void when while with yield"
)
  .split(" ")
  .map((label): Completion => ({ label, type: "keyword" }));

const functions = (
  "printfn printf sprintf failwith failwithf invalidArg raise ignore id fst snd not string int int64 " +
  "float decimal char byte bool abs max min sqrt pown floor ceil round truncate sign hash compare box " +
  "unbox typeof nameof defaultArg isNull seq async"
)
  .split(" ")
  .map((label): Completion => ({ label, type: "function" }));

const types = (
  "int int64 float decimal string char bool byte unit obj option list array seq Map Set Result " +
  "Some None Ok Error"
)
  .split(" ")
  .map((label): Completion => ({ label, type: /^(Some|None|Ok|Error)$/.test(label) ? "constant" : "type" }));

const modules = Object.keys(moduleMembers).map((label): Completion => ({ label, type: "namespace" }));

export const snippets: readonly Completion[] = [
  snip("let ${name} ${args} =\n\t${}", { label: "let", detail: "function", type: "keyword" }),
  snip("let rec ${name} ${args} =\n\t${}", { label: "let rec", detail: "recursive function", type: "keyword" }),
  snip("fun ${x} -> ${}", { label: "fun", detail: "lambda", type: "keyword" }),
  snip("match ${value} with\n| ${pattern} -> ${}", { label: "match", detail: "expression", type: "keyword" }),
  snip("if ${condition} then\n\t${}\nelse\n\t${}", { label: "if", detail: "/ then / else", type: "keyword" }),
  snip("for ${x} in ${xs} do\n\t${}", { label: "for", detail: "loop", type: "keyword" }),
  snip("type ${Name} =\n\t{ ${Field}: ${Type} }", { label: "type", detail: "record", type: "keyword" }),
  snip("type ${Name} =\n\t| ${First}\n\t| ${Second}", { label: "type", detail: "discriminated union", type: "keyword" }),
  snip("module ${Name} =\n\t${}", { label: "module", detail: "definition", type: "keyword" }),
];

const globals = [...keywords, ...functions, ...types, ...modules, ...snippets];

const fromGlobals = completeWords(globals);

// Keywords, built-in functions and types, core modules and snippets.
export const globalCompletion: CompletionSource = ifNotIn(dontComplete, (context) => {
  if (context.matchBefore(/\.[\w']*$/)) return null;
  return fromGlobals(context);
});

// Functions of a core module after its name and a dot, as in `List.ma`.
export function moduleMemberCompletion(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/\b(List|Seq|Array|Map|Set|String|Option|Result)\.[\w']*$/);
  if (!match) return null;
  if (dontComplete.includes(syntaxTree(context.state).resolveInner(context.pos, -1).name)) return null;
  const dot = match.text.indexOf(".");
  const members = moduleMembers[match.text.slice(0, dot)];
  return {
    from: match.from + dot + 1,
    options: members.map((label) => ({ label, type: "function" })),
    validFor: /^[\w']*$/,
  };
}

type Defined = { [name: string]: Completion };

function add(found: Defined, name: string, type: string) {
  if (!name || name.startsWith("_") || found[name]) return;
  found[name] = { label: name, type };
}

function text(context: CompletionContext, node: SyntaxNode) {
  return context.state.sliceDoc(node.from, node.to);
}

// Adds every name bound by a pattern. Capitalised names in a match pattern are
// usually union cases, which the type declaration already offers.
function addPattern(context: CompletionContext, found: Defined, node: SyntaxNode, type: string, skipCapitals = false) {
  if (node.name == "VariableDefinition") {
    const name = text(context, node);
    if (!(skipCapitals && /^[A-Z]/.test(name))) add(found, name, type);
    return;
  }
  // Names inside a type annotation or a literal bind nothing.
  if (node.name == "TypeName" || node.name == "ReturnType" || node.name == "TypeArguments") return;
  for (let child = node.firstChild; child; child = child.nextSibling)
    addPattern(context, found, child, type, skipCapitals);
}

const patternNodes = new Set([
  "VariableDefinition", "ParenthesizedPattern", "ListPattern", "ArrayPattern", "RecordPattern",
  "OptionalParameter", "AttributedPattern", "OperatorDefinition", "Unit",
]);

// Splits a binding into the pattern it defines and its parameters, as in
// `let add x y =`, where `add` is defined and `x` and `y` are parameters.
function bindingParts(binding: SyntaxNode) {
  const head: SyntaxNode[] = [];
  const params: SyntaxNode[] = [];
  let inHead = true;
  for (let child = binding.firstChild; child; child = child.nextSibling) {
    if (child.name == "=" || child.name == "ReturnType") break;
    if (child.name == ",") continue;
    if (!patternNodes.has(child.name) && child.name != "ActivePatternDefinition") continue;
    if (inHead) {
      head.push(child);
      inHead = child.nextSibling?.name == ",";
    } else params.push(child);
  }
  return { head, params };
}

function addBindingNames(context: CompletionContext, found: Defined, binding: SyntaxNode) {
  const { head, params } = bindingParts(binding);
  for (const node of head) {
    if (node.name == "ActivePatternDefinition") {
      for (const c of node.getChildren("UnionCaseDefinition")) add(found, text(context, c), "constant");
    } else addPattern(context, found, node, params.length ? "function" : "variable");
  }
}

function addDeclaration(context: CompletionContext, found: Defined, node: SyntaxNode) {
  switch (node.name) {
    case "LetDeclaration":
      for (const binding of node.getChildren("Binding")) addBindingNames(context, found, binding);
      break;
    case "TypeDeclaration":
      node.cursor().iterate((n) => {
        if (n.name == "TypeDefinition") add(found, text(context, n.node), "type");
        else if (n.name == "UnionCaseDefinition") add(found, text(context, n.node), "constant");
        else if (n.name == "Block") return false;
      });
      break;
    case "ExceptionDeclaration":
      for (const c of node.getChildren("UnionCaseDefinition")) add(found, text(context, c), "constant");
      break;
    case "ModuleDeclaration":
      for (const c of node.getChildren("ModuleName")) add(found, text(context, c), "namespace");
      break;
  }
}

function contains(outer: SyntaxNode, inner: SyntaxNode) {
  for (let node: SyntaxNode | null = inner; node; node = node.parent)
    if (node.from == outer.from && node.to == outer.to && node.name == outer.name) return true;
  return false;
}

// Names declared in the file that are in scope at the cursor.
export function localCompletionSource(context: CompletionContext): CompletionResult | null {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (dontComplete.includes(inner.name)) return null;
  const word = context.matchBefore(/[\w']*$/);
  if (context.matchBefore(/\.[\w']*$/)) return null;
  if (!word || (word.from == word.to && !context.explicit)) return null;

  const found: Defined = {};
  const pos = context.pos;
  for (let node: SyntaxNode | null = inner; node; node = node.parent) {
    switch (node.name) {
      case "Binding": {
        const block = node.getChild("Block");
        if (block && pos >= block.from) {
          for (const param of bindingParts(node).params) addPattern(context, found, param, "variable");
          if (node.parent?.getChild("rec")) {
            for (const binding of node.parent.getChildren("Binding")) addBindingNames(context, found, binding);
          }
        }
        break;
      }
      case "LetDeclaration": {
        // In `let x = 1 in x + 1`, `x` is in scope after `in`.
        const inKeyword = node.getChild("in");
        if (inKeyword && pos >= inKeyword.to) addDeclaration(context, found, node);
        break;
      }
      case "LambdaExpression": {
        const block = node.getChild("Block");
        if (block && pos >= block.from)
          for (let c = node.firstChild; c; c = c.nextSibling) if (patternNodes.has(c.name)) addPattern(context, found, c, "variable");
        break;
      }
      case "MatchRule": {
        const arrow = node.getChild("->");
        const guard = node.getChild("Guard");
        if ((arrow && pos >= arrow.to) || (guard && pos >= guard.from)) {
          for (let c = node.firstChild; c && c.name != "Guard" && c.name != "->"; c = c.nextSibling)
            addPattern(context, found, c, "variable", true);
        }
        break;
      }
      case "ForExpression": {
        const doKeyword = node.getChild("do") ?? node.getChild("->");
        if (doKeyword && pos >= doKeyword.to)
          for (let c = node.firstChild; c && c.name != "in" && c.name != "="; c = c.nextSibling)
            addPattern(context, found, c, "variable");
        break;
      }
      case "MemberDeclaration": {
        const block = node.getChild("Block");
        if (block && pos >= block.from) {
          for (let c = node.firstChild; c && c.name != "="; c = c.nextSibling)
            if (c.name == "VariableDefinition" || patternNodes.has(c.name)) addPattern(context, found, c, "variable");
        }
        break;
      }
      case "Program":
      case "Block":
      case "TypeBody":
      case "ParenthesizedExpression":
      case "ListExpression":
      case "ArrayExpression":
      case "RecordExpression": {
        // Declarations before the cursor in the same block.
        // The declaration that holds the cursor isn't in scope yet.
        for (let c = node.firstChild; c && c.to <= pos; c = c.nextSibling)
          if (!contains(c, inner)) addDeclaration(context, found, c);
        break;
      }
      case "TypeDeclaration":
        // A type's own name and cases are in scope in its members.
        addDeclaration(context, found, node);
        break;
    }
  }

  const options = Object.values(found);
  if (!options.length) return null;
  return { from: word.from, options, validFor: /^[\w']*$/ };
}
