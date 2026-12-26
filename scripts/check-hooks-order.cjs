#!/usr/bin/env node
/**
 * Dev-only Rules of Hooks order checker.
 * Scans React components and custom hooks in pages/, components/, and contexts/
 * for any use* hook call placed after an early return, inside an if/else,
 * ternary, logical expression, loop, switch, or non-component nested function.
 *
 * Exits 0 and prints "OK" when no violations are found.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const HOOK_RE = /^use[A-Z0-9]/;
const TARGET_DIRS = ['pages', 'components', 'contexts'];

const isComponentLikeName = (name) => typeof name === 'string' && /^[A-Z]/.test(name);
const isHookLikeName = (name) => typeof name === 'string' && HOOK_RE.test(name);

const collectFiles = (dir) => {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
};

const files = TARGET_DIRS.flatMap(collectFiles);
const violations = [];

const statementAlwaysReturns = (stmt) => {
  if (ts.isReturnStatement(stmt)) return true;
  if (ts.isBlock(stmt)) return stmt.statements.some(statementAlwaysReturns);
  return false;
};

const reasonOr = (seenReturn, line, fallback) =>
  seenReturn ? `after early return at line ${line}` : fallback;

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);

  const checkComponentBody = (block, funcName) => {
    let seenReturn = false;
    let firstReturnLine = 0;

    const visit = (node, reason) => {
      if (!node) return;
      if (ts.isCallExpression(node) && reason) {
        let callee = '';
        if (ts.isIdentifier(node.expression)) callee = node.expression.text;
        else if (ts.isPropertyAccessExpression(node.expression)) callee = node.expression.name.text;
        if (HOOK_RE.test(callee)) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          violations.push({ file, line, funcName, callee, reason });
        }
      }
      if (ts.isConditionalExpression(node)) {
        visit(node.condition, reason);
        visit(node.whenTrue, reason || 'inside ternary branch');
        visit(node.whenFalse, reason || 'inside ternary branch');
        return;
      }
      if (ts.isBinaryExpression(node)) {
        const op = node.operatorToken.kind;
        if (
          op === ts.SyntaxKind.AmpersandAmpersandToken ||
          op === ts.SyntaxKind.BarBarToken ||
          op === ts.SyntaxKind.QuestionQuestionToken
        ) {
          visit(node.left, reason);
          visit(node.right, reason || 'inside short-circuit expression');
          return;
        }
      }
      if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) {
        let nName = node.name ? node.name.text : '';
        if (!nName && ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) {
          nName = node.parent.name.text;
        }
        if (isComponentLikeName(nName) || isHookLikeName(nName)) return;
        ts.forEachChild(node, (ch) => visit(ch, 'inside nested function'));
        return;
      }
      ts.forEachChild(node, (ch) => visit(ch, reason));
    };

    for (const stmt of block.statements) {
      if (ts.isReturnStatement(stmt)) {
        if (stmt.expression) {
          visit(stmt.expression, seenReturn ? `after early return at line ${firstReturnLine}` : 'inside return expression');
        }
        if (!seenReturn) {
          seenReturn = true;
          firstReturnLine = sf.getLineAndCharacterOfPosition(stmt.getStart()).line + 1;
        }
        continue;
      }
      if (ts.isIfStatement(stmt)) {
        visit(stmt.expression, seenReturn ? `after early return at line ${firstReturnLine}` : null);
        visit(stmt.thenStatement, reasonOr(seenReturn, firstReturnLine, 'inside if branch'));
        if (stmt.elseStatement) {
          visit(stmt.elseStatement, reasonOr(seenReturn, firstReturnLine, 'inside else branch'));
        }
        if (statementAlwaysReturns(stmt.thenStatement) && !seenReturn) {
          seenReturn = true;
          firstReturnLine = sf.getLineAndCharacterOfPosition(stmt.getStart()).line + 1;
        }
        continue;
      }
      if (
        ts.isForStatement(stmt) ||
        ts.isForInStatement(stmt) ||
        ts.isForOfStatement(stmt) ||
        ts.isWhileStatement(stmt) ||
        ts.isDoStatement(stmt) ||
        ts.isSwitchStatement(stmt)
      ) {
        visit(stmt, reasonOr(seenReturn, firstReturnLine, 'inside loop or switch'));
        continue;
      }
      visit(stmt, seenReturn ? `after early return at line ${firstReturnLine}` : null);
    }
  };

  const reasonOr = (seenReturn, line, fallback) =>
    seenReturn ? `after early return at line ${line}` : fallback;

  const walk = (node) => {
    if (ts.isFunctionDeclaration(node) && node.body && (isComponentLikeName(node.name?.text) || isHookLikeName(node.name?.text))) {
      checkComponentBody(node.body, node.name.text);
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const fn = node.initializer;
      if ((ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && ts.isBlock(fn.body)) {
        if (isComponentLikeName(node.name.text) || isHookLikeName(node.name.text)) {
          checkComponentBody(fn.body, node.name.text);
        }
      }
    }
    ts.forEachChild(node, walk);
  };

  walk(sf);
}

if (violations.length > 0) {
  console.error(`FAIL: ${violations.length} hook order violation(s) found:`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line} (${v.funcName}) ${v.callee} — ${v.reason}`);
  }
  process.exit(1);
}

console.log(`OK (${files.length} files checked, 0 violations)`);
