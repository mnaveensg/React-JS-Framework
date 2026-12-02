// Local ESLint rule (flat config, no package needed): every exported controller entry point in a `*.controller.js`
// / `*.controller.ts` file must either be built with `controllerHandler(...)` or contain its own try/catch that
// logs the error with `logger.error(...)`. `controllerHandler` already does both, so wrapped handlers are exempt.
// Understands both ESM (`export const x = ...`, used by the TypeScript template) and CommonJS
// (`module.exports = { x }`, `module.exports.x = ...`, `exports.x = ...`, used by the JavaScript template).

const WRAPPER_NAME = 'controllerHandler';
const SKIP_KEYS = new Set(['parent', 'loc', 'range', 'start', 'end', 'leadingComments', 'trailingComments']);

const isLoggerErrorCall = (node) =>
  node.type === 'CallExpression' &&
  node.callee.type === 'MemberExpression' &&
  !node.callee.computed &&
  node.callee.object.type === 'Identifier' &&
  node.callee.object.name === 'logger' &&
  node.callee.property.type === 'Identifier' &&
  node.callee.property.name === 'error';

const containsLoggerErrorCall = (node) => {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(containsLoggerErrorCall);
  if (isLoggerErrorCall(node)) return true;
  return Object.keys(node).some((key) => !SKIP_KEYS.has(key) && containsLoggerErrorCall(node[key]));
};

const hasLoggingTryCatch = (functionNode) =>
  functionNode.body?.type === 'BlockStatement' &&
  functionNode.body.body.some(
    (statement) => statement.type === 'TryStatement' && statement.handler && containsLoggerErrorCall(statement.handler.body),
  );

const isControllerHandlerCall = (node) =>
  node?.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === WRAPPER_NAME;

const isFunctionNode = (node) =>
  node?.type === 'FunctionDeclaration' || node?.type === 'FunctionExpression' || node?.type === 'ArrowFunctionExpression';

// `module.exports` / `module.exports.x` / `exports.x`, as produced by CommonJS sources.
const isModuleExportsObject = (node) =>
  node?.type === 'MemberExpression' &&
  !node.computed &&
  node.object.type === 'Identifier' &&
  node.object.name === 'module' &&
  node.property.type === 'Identifier' &&
  node.property.name === 'exports';

const exportsMemberName = (node) => {
  if (!node || node.type !== 'MemberExpression' || node.computed || node.property.type !== 'Identifier') return undefined;
  if (isModuleExportsObject(node.object)) return node.property.name; // module.exports.x
  if (node.object.type === 'Identifier' && node.object.name === 'exports') return node.property.name; // exports.x
  return undefined;
};

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Controller entry points must use controllerHandler(...) or include a try/catch that logs the error via logger.error(...).',
    },
    schema: [],
    messages: {
      missingHandling:
        'Controller functions must be wrapped in controllerHandler(...) or contain a try/catch block that logs the error with logger.error(...), so failures never pass through silently.',
    },
  },
  create(context) {
    const report = (node) => context.report({ node, messageId: 'missingHandling' });

    const checkResolved = (node) => {
      if (isFunctionNode(node) && !isControllerHandlerCall(node) && !hasLoggingTryCatch(node)) {
        report(node);
      }
    };

    return {
      Program(program) {
        // Top-level `const name = ...` declarations, used to resolve shorthand/identifier exports below.
        // Destructured declarators (`const { x } = require(...)`) are skipped on purpose: `x` was defined and
        // already linted in its own file, so re-exporting it here is not this rule's concern.
        const declarations = new Map();
        for (const statement of program.body) {
          if (statement.type !== 'VariableDeclaration') continue;
          for (const declarator of statement.declarations) {
            if (declarator.id.type === 'Identifier' && declarator.init) {
              declarations.set(declarator.id.name, declarator.init);
            }
          }
        }
        const resolve = (node) => (node?.type === 'Identifier' ? declarations.get(node.name) : node);

        for (const statement of program.body) {
          // ESM: export const x = ...; export function x() {}
          if (statement.type === 'ExportNamedDeclaration') {
            if (statement.declaration?.type === 'FunctionDeclaration') {
              checkResolved(statement.declaration);
            } else if (statement.declaration?.type === 'VariableDeclaration') {
              for (const declarator of statement.declaration.declarations) {
                if (declarator.init) checkResolved(resolve(declarator.init));
              }
            }
            continue;
          }

          if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'AssignmentExpression') continue;
          const { left, right } = statement.expression;

          // module.exports.x = ...  /  exports.x = ...
          const memberName = exportsMemberName(left);
          if (memberName) {
            checkResolved(resolve(right));
            continue;
          }

          // module.exports = { x, y: someFn };
          if (isModuleExportsObject(left) && right.type === 'ObjectExpression') {
            for (const property of right.properties) {
              if (property.type !== 'Property') continue;
              checkResolved(resolve(property.value));
            }
          }
        }
      },
    };
  },
};

export default { rules: { 'require-controller-error-handling': rule } };
