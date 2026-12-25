/**
 * TypeScript-AST checks for the repository code-quality guard.
 *
 * Why: parser-backed checks keep callable contracts and maintainability limits
 * deterministic while the filesystem traversal remains small and reviewable.
 */
export {
  findAstDocumentationViolations,
} from "./code-quality-ast-documentation.mjs";
export {
  MAX_FUNCTION_ARGS,
  MAX_FUNCTION_COMPLEXITY,
  findArityViolations,
  findComplexityViolations,
  findSyntaxViolations,
} from "./code-quality-ast-metrics.mjs";
export { isAstFile } from "./code-quality-ast-shared.mjs";
