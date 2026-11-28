// Functions offered after the name of a core module and a dot, as in `List.ma`.

const collection = [
  "append", "average", "averageBy", "choose", "chunkBySize", "collect", "compareWith", "concat",
  "contains", "countBy", "distinct", "distinctBy", "empty", "exactlyOne", "except", "exists",
  "exists2", "filter", "find", "findBack", "findIndex", "findIndexBack", "fold", "fold2",
  "foldBack", "foldBack2", "forall", "forall2", "groupBy", "head", "indexed", "init", "isEmpty",
  "item", "iter", "iter2", "iteri", "iteri2", "last", "length", "map", "map2", "map3", "mapFold",
  "mapFoldBack", "mapi", "mapi2", "max", "maxBy", "min", "minBy", "pairwise", "partition",
  "permute", "pick", "reduce", "reduceBack", "replicate", "rev", "scan", "scanBack", "singleton",
  "skip", "skipWhile", "sort", "sortBy", "sortByDescending", "sortDescending", "sortWith",
  "splitAt", "splitInto", "sum", "sumBy", "tail", "take", "takeWhile", "transpose", "truncate",
  "tryExactlyOne", "tryFind", "tryFindBack", "tryFindIndex", "tryFindIndexBack", "tryHead",
  "tryItem", "tryLast", "tryPick", "unfold", "unzip", "unzip3", "where", "windowed", "zip", "zip3",
  "allPairs", "insertAt", "removeAt", "updateAt",
];

export const moduleMembers: { [module: string]: string[] } = {
  List: [...collection, "ofArray", "ofSeq", "toArray", "toSeq", "cons"],
  Seq: [
    ...collection, "cache", "cast", "delay", "initInfinite", "ofArray", "ofList", "toArray",
    "toList", "readonly", "takeWhile",
  ],
  Array: [
    ...collection, "blit", "copy", "create", "fill", "get", "ofList", "ofSeq", "set", "sub",
    "toList", "toSeq", "zeroCreate", "sortInPlace", "sortInPlaceBy",
  ],
  Map: [
    "add", "change", "containsKey", "count", "empty", "exists", "filter", "find", "findKey",
    "fold", "foldBack", "forall", "isEmpty", "iter", "keys", "map", "ofArray", "ofList", "ofSeq",
    "partition", "pick", "remove", "toArray", "toList", "toSeq", "tryFind", "tryFindKey",
    "tryPick", "values",
  ],
  Set: [
    "add", "contains", "count", "difference", "empty", "exists", "filter", "fold", "forall",
    "intersect", "isEmpty", "isSubset", "isSuperset", "iter", "map", "maxElement", "minElement",
    "ofArray", "ofList", "ofSeq", "partition", "remove", "singleton", "toArray", "toList", "toSeq",
    "union", "unionMany",
  ],
  String: [
    "collect", "concat", "exists", "filter", "forall", "init", "iter", "iteri", "length", "map",
    "mapi", "replicate", "Join", "Concat", "IsNullOrEmpty", "IsNullOrWhiteSpace", "Format",
    "Empty",
  ],
  Option: [
    "bind", "contains", "count", "defaultValue", "defaultWith", "exists", "filter", "flatten",
    "fold", "forall", "get", "isNone", "isSome", "iter", "map", "map2", "orElse", "orElseWith",
    "toArray", "toList", "toObj", "ofObj", "toNullable", "ofNullable",
  ],
  Result: ["bind", "map", "mapError", "isOk", "isError", "defaultValue", "defaultWith", "toOption"],
};
