/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Client-Side C# Lexer, Recursive-Descent Parser, and Step-by-Step Interpreter
   Zero external dependencies — runs 100% offline over file://
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var MAX_EXECUTION_STEPS = 500;

    var KEYWORDS = new Set([
        'using', 'namespace', 'class', 'struct',
        'public', 'private', 'protected', 'internal', 'static', 'readonly', 'const',
        'void', 'int', 'string', 'bool', 'double', 'float', 'char', 'long', 'var', 'object',
        'new', 'null', 'true', 'false', 'this',
        'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue'
    ]);

    var BUILTIN_TYPES = new Set([
        'void', 'int', 'string', 'bool', 'double', 'float', 'char', 'long', 'var', 'object'
    ]);

    var MODIFIERS = new Set([
        'public', 'private', 'protected', 'internal', 'static', 'readonly', 'const'
    ]);

    var HEAP_ADDR_POOL = [
        0x01A4, 0x02F8, 0x03C0, 0x041C, 0x0588, 0x0640, 0x07B4, 0x08E0,
        0x0934, 0x0A78, 0x0BC4, 0x0C10, 0x0D6C, 0x0E28, 0x0F90, 0x1044
    ];

    function formatHex(num) {
        var hex = num.toString(16).toUpperCase();
        while (hex.length < 4) hex = '0' + hex;
        return '0x' + hex;
    }

    function CSharpError(kind, message, line) {
        this.name = kind || 'CSharpError';
        this.kind = kind || 'RuntimeError';
        this.message = message;
        this.line = line || 1;
    }

    /* ======================================================================
       1. LEXER (TOKENIZER)
       ====================================================================== */
    function tokenize(source) {
        var tokens = [];
        var i = 0;
        var len = source.length;
        var line = 1;
        var col = 1;

        function peek(offset) {
            return source[i + (offset || 0)];
        }
        function advance() {
            var ch = source[i++];
            if (ch === '\n') {
                line++;
                col = 1;
            } else {
                col++;
            }
            return ch;
        }

        while (i < len) {
            var ch = peek();

            // Whitespace
            if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
                advance();
                continue;
            }

            // Single-line comment
            if (ch === '/' && peek(1) === '/') {
                while (i < len && peek() !== '\n') advance();
                continue;
            }

            // Multi-line comment
            if (ch === '/' && peek(1) === '*') {
                var startLine = line;
                advance(); advance();
                var closed = false;
                while (i < len) {
                    if (peek() === '*' && peek(1) === '/') {
                        advance(); advance();
                        closed = true;
                        break;
                    }
                    advance();
                }
                if (!closed) {
                    throw new CSharpError('CompileError', 'Unterminated multi-line comment /* ... */', startLine);
                }
                continue;
            }

            var tokLine = line;
            var tokCol = col;

            // String literal
            if (ch === '"') {
                advance();
                var str = '';
                var terminated = false;
                while (i < len) {
                    var c = advance();
                    if (c === '"') {
                        terminated = true;
                        break;
                    }
                    if (c === '\n') {
                        throw new CSharpError('CompileError', 'Unterminated string literal', tokLine);
                    }
                    if (c === '\\') {
                        var esc = advance();
                        if (esc === 'n') str += '\n';
                        else if (esc === 't') str += '\t';
                        else if (esc === 'r') str += '\r';
                        else if (esc === '"') str += '"';
                        else if (esc === '\\') str += '\\';
                        else str += esc;
                    } else {
                        str += c;
                    }
                }
                if (!terminated) {
                    throw new CSharpError('CompileError', 'Unterminated string literal', tokLine);
                }
                tokens.push({ type: 'STRING', value: str, line: tokLine, col: tokCol });
                continue;
            }

            // Char literal
            if (ch === "'") {
                advance();
                var chVal = '';
                if (peek() === '\\') {
                    advance();
                    chVal = advance();
                } else {
                    chVal = advance();
                }
                if (peek() !== "'") {
                    throw new CSharpError('CompileError', 'Invalid character literal', tokLine);
                }
                advance();
                tokens.push({ type: 'STRING', value: chVal, line: tokLine, col: tokCol });
                continue;
            }

            // Number literal
            if (ch >= '0' && ch <= '9') {
                var numStr = '';
                while (i < len && ((peek() >= '0' && peek() <= '9') || peek() === '.')) {
                    numStr += advance();
                }
                tokens.push({ type: 'NUMBER', value: Number(numStr), line: tokLine, col: tokCol });
                continue;
            }

            // Identifier or keyword
            if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
                var ident = '';
                while (i < len && (
                    (peek() >= 'a' && peek() <= 'z') ||
                    (peek() >= 'A' && peek() <= 'Z') ||
                    (peek() >= '0' && peek() <= '9') ||
                    peek() === '_'
                )) {
                    ident += advance();
                }
                if (KEYWORDS.has(ident)) {
                    tokens.push({ type: 'KEYWORD', value: ident, line: tokLine, col: tokCol });
                } else {
                    tokens.push({ type: 'IDENT', value: ident, line: tokLine, col: tokCol });
                }
                continue;
            }

            // Multi-char operators
            var two = ch + (peek(1) || '');
            if (
                two === '==' || two === '!=' || two === '<=' || two === '>=' ||
                two === '&&' || two === '||' || two === '++' || two === '--' ||
                two === '+=' || two === '-=' || two === '*=' || two === '/='
            ) {
                advance(); advance();
                tokens.push({ type: 'OP', value: two, line: tokLine, col: tokCol });
                continue;
            }

            // Single-char punctuators / operators
            if ('{}()[];,.=<>+-*/%!:?'.indexOf(ch) !== -1) {
                advance();
                tokens.push({ type: 'PUNCT', value: ch, line: tokLine, col: tokCol });
                continue;
            }

            throw new CSharpError('CompileError', 'Unexpected character "' + ch + '"', tokLine);
        }

        tokens.push({ type: 'EOF', value: '', line: line, col: col });
        return tokens;
    }

    /* ======================================================================
       2. RECURSIVE-DESCENT PARSER (AST)
       ====================================================================== */
    function parse(tokens) {
        var pos = 0;

        function peek(offset) {
            var idx = pos + (offset || 0);
            return idx < tokens.length ? tokens[idx] : tokens[tokens.length - 1];
        }
        function advance() {
            return tokens[pos++];
        }
        function is(type, value) {
            var t = peek();
            if (t.type !== type) return false;
            if (value !== undefined && t.value !== value) return false;
            return true;
        }
        function match(type, value) {
            if (is(type, value)) return advance();
            return null;
        }
        function expect(type, value, msg) {
            var t = peek();
            if (t.type === type && (value === undefined || t.value === value)) {
                return advance();
            }
            var expectedStr = value !== undefined ? '"' + value + '"' : type;
            throw new CSharpError(
                'CompileError',
                msg || ('Expected ' + expectedStr + ' but found "' + (t.value || 'end of file') + '"'),
                t.line
            );
        }

        function parseProgram() {
            var classes = [];
            while (!is('EOF')) {
                if (is('KEYWORD', 'using')) {
                    parseUsing();
                } else if (is('KEYWORD', 'namespace')) {
                    advance();
                    parseQualifiedName();
                    expect('PUNCT', '{');
                    while (!is('PUNCT', '}') && !is('EOF')) {
                        classes.push(parseClass());
                    }
                    expect('PUNCT', '}');
                } else {
                    classes.push(parseClass());
                }
            }
            return { type: 'Program', classes: classes };
        }

        function parseUsing() {
            expect('KEYWORD', 'using');
            parseQualifiedName();
            expect('PUNCT', ';', 'Missing semicolon ";" after using directive');
        }

        function parseQualifiedName() {
            var parts = [expect('IDENT').value];
            while (match('PUNCT', '.')) {
                parts.push(expect('IDENT').value);
            }
            return parts.join('.');
        }

        function parseModifiers() {
            var mods = [];
            while (peek().type === 'KEYWORD' && MODIFIERS.has(peek().value)) {
                mods.push(advance().value);
            }
            return mods;
        }

        function parseType() {
            var t = peek();
            var baseName;
            if (t.type === 'KEYWORD' && BUILTIN_TYPES.has(t.value)) {
                baseName = advance().value;
            } else if (t.type === 'IDENT') {
                baseName = advance().value;
            } else {
                throw new CSharpError('CompileError', 'Expected type name, found "' + t.value + '"', t.line);
            }
            var isArray = false;
            if (is('PUNCT', '[') && peek(1).type === 'PUNCT' && peek(1).value === ']') {
                advance(); advance();
                isArray = true;
            }
            return { name: baseName, isArray: isArray };
        }

        function parseClass() {
            var mods = parseModifiers();
            var kw = expect('KEYWORD', 'class', 'Expected "class" declaration');
            var nameTok = expect('IDENT', undefined, 'Expected class name');
            expect('PUNCT', '{', 'Expected "{" to open class ' + nameTok.value);

            var fields = [];
            var constructors = [];
            var methods = [];

            while (!is('PUNCT', '}') && !is('EOF')) {
                var memberMods = parseModifiers();
                var startTok = peek();

                // Constructor: ClassName(...)
                if (startTok.type === 'IDENT' && startTok.value === nameTok.value && peek(1).type === 'PUNCT' && peek(1).value === '(') {
                    advance(); // class name
                    var ctorParams = parseParamList();
                    var ctorBody = parseBlock();
                    constructors.push({
                        type: 'Constructor',
                        modifiers: memberMods,
                        params: ctorParams,
                        body: ctorBody,
                        line: startTok.line
                    });
                    continue;
                }

                // Field or Method
                var memberType = parseType();
                var memberName = expect('IDENT', undefined, 'Expected field or method name');

                if (is('PUNCT', '(')) {
                    var params = parseParamList();
                    var body = parseBlock();
                    methods.push({
                        type: 'Method',
                        modifiers: memberMods,
                        isStatic: memberMods.indexOf('static') !== -1,
                        returnType: memberType,
                        name: memberName.value,
                        params: params,
                        body: body,
                        line: memberName.line
                    });
                } else {
                    var initExpr = null;
                    if (match('PUNCT', '=')) {
                        initExpr = parseExpression();
                    }
                    expect('PUNCT', ';', 'Missing semicolon ";" after field declaration "' + memberName.value + '"');
                    fields.push({
                        type: 'Field',
                        modifiers: memberMods,
                        isStatic: memberMods.indexOf('static') !== -1,
                        fieldType: memberType,
                        name: memberName.value,
                        init: initExpr,
                        line: memberName.line
                    });
                }
            }

            expect('PUNCT', '}', 'Expected "}" to close class ' + nameTok.value);
            return {
                type: 'ClassDecl',
                modifiers: mods,
                name: nameTok.value,
                fields: fields,
                constructors: constructors,
                methods: methods,
                line: kw.line
            };
        }

        function parseParamList() {
            expect('PUNCT', '(');
            var params = [];
            if (!is('PUNCT', ')')) {
                do {
                    var pType = parseType();
                    var pName = expect('IDENT', undefined, 'Expected parameter name');
                    params.push({ paramType: pType, name: pName.value, line: pName.line });
                } while (match('PUNCT', ','));
            }
            expect('PUNCT', ')');
            return params;
        }

        function parseBlock() {
            var openTok = expect('PUNCT', '{');
            var stmts = [];
            while (!is('PUNCT', '}') && !is('EOF')) {
                stmts.push(parseStatement());
            }
            expect('PUNCT', '}', 'Missing closing brace "}"');
            return { type: 'Block', statements: stmts, line: openTok.line };
        }

        function isVarDeclStart() {
            var t0 = peek(0);
            var t1 = peek(1);
            var t2 = peek(2);
            var t3 = peek(3);

            if (t0.type === 'KEYWORD' && BUILTIN_TYPES.has(t0.value) && t0.value !== 'void') {
                return true;
            }
            if (t0.type === 'IDENT') {
                if (t1.type === 'IDENT') return true;
                if (t1.type === 'PUNCT' && t1.value === '[' && t2.type === 'PUNCT' && t2.value === ']' && t3.type === 'IDENT') {
                    return true;
                }
            }
            return false;
        }

        function parseVarDecl(consumeSemicolon) {
            var startLine = peek().line;
            var varType = parseType();
            var declarators = [];
            do {
                var nameTok = expect('IDENT', undefined, 'Expected variable name');
                var init = null;
                if (match('PUNCT', '=')) {
                    init = parseExpression();
                }
                declarators.push({ name: nameTok.value, init: init, line: nameTok.line });
            } while (match('PUNCT', ','));

            if (consumeSemicolon) {
                expect('PUNCT', ';', 'Missing semicolon ";" after variable declaration');
            }
            return { type: 'VarDecl', varType: varType, declarators: declarators, line: startLine };
        }

        function parseStatement() {
            var t = peek();

            if (is('PUNCT', '{')) return parseBlock();
            if (is('PUNCT', ';')) {
                advance();
                return { type: 'EmptyStmt', line: t.line };
            }
            if (is('KEYWORD', 'if')) return parseIf();
            if (is('KEYWORD', 'while')) return parseWhile();
            if (is('KEYWORD', 'do')) return parseDoWhile();
            if (is('KEYWORD', 'for')) return parseFor();
            if (is('KEYWORD', 'return')) return parseReturn();
            if (is('KEYWORD', 'break')) {
                advance();
                expect('PUNCT', ';');
                return { type: 'BreakStmt', line: t.line };
            }
            if (is('KEYWORD', 'continue')) {
                advance();
                expect('PUNCT', ';');
                return { type: 'ContinueStmt', line: t.line };
            }
            if (isVarDeclStart()) {
                return parseVarDecl(true);
            }

            var expr = parseExpression();
            expect('PUNCT', ';', 'Missing semicolon ";" at end of statement');
            return { type: 'ExprStmt', expr: expr, line: t.line };
        }

        function parseIf() {
            var kw = expect('KEYWORD', 'if');
            expect('PUNCT', '(');
            var cond = parseExpression();
            expect('PUNCT', ')');
            var thenBranch = parseStatement();
            var elseBranch = null;
            if (match('KEYWORD', 'else')) {
                elseBranch = parseStatement();
            }
            return { type: 'IfStmt', cond: cond, thenBranch: thenBranch, elseBranch: elseBranch, line: kw.line };
        }

        function parseWhile() {
            var kw = expect('KEYWORD', 'while');
            expect('PUNCT', '(');
            var cond = parseExpression();
            expect('PUNCT', ')');
            var body = parseStatement();
            return { type: 'WhileStmt', cond: cond, body: body, line: kw.line };
        }

        function parseDoWhile() {
            var kw = expect('KEYWORD', 'do');
            var body = parseStatement();
            expect('KEYWORD', 'while');
            expect('PUNCT', '(');
            var cond = parseExpression();
            expect('PUNCT', ')');
            expect('PUNCT', ';');
            return { type: 'DoWhileStmt', body: body, cond: cond, line: kw.line };
        }

        function parseFor() {
            var kw = expect('KEYWORD', 'for');
            expect('PUNCT', '(');
            var init = null;
            if (!is('PUNCT', ';')) {
                if (isVarDeclStart()) {
                    init = parseVarDecl(false);
                } else {
                    init = { type: 'ExprStmt', expr: parseExpression(), line: peek().line };
                }
            }
            expect('PUNCT', ';');
            var cond = null;
            if (!is('PUNCT', ';')) {
                cond = parseExpression();
            }
            expect('PUNCT', ';');
            var update = null;
            if (!is('PUNCT', ')')) {
                update = parseExpression();
            }
            expect('PUNCT', ')');
            var body = parseStatement();
            return { type: 'ForStmt', init: init, cond: cond, update: update, body: body, line: kw.line };
        }

        function parseReturn() {
            var kw = expect('KEYWORD', 'return');
            var value = null;
            if (!is('PUNCT', ';')) {
                value = parseExpression();
            }
            expect('PUNCT', ';', 'Missing semicolon ";" after return statement');
            return { type: 'ReturnStmt', value: value, line: kw.line };
        }

        /* --- Expressions --- */
        function parseExpression() {
            return parseAssignment();
        }

        function parseAssignment() {
            var left = parseTernary();
            var t = peek();
            if (
                (t.type === 'PUNCT' && t.value === '=') ||
                (t.type === 'OP' && (t.value === '+=' || t.value === '-=' || t.value === '*=' || t.value === '/='))
            ) {
                var op = advance().value;
                var right = parseAssignment(); // Right-associative for head = tail = newNode!
                return { type: 'AssignExpr', op: op, left: left, right: right, line: t.line };
            }
            return left;
        }

        function parseTernary() {
            var cond = parseLogicalOr();
            if (match('PUNCT', '?')) {
                var line = cond.line;
                var thenExpr = parseExpression();
                expect('PUNCT', ':');
                var elseExpr = parseTernary();
                return { type: 'TernaryExpr', cond: cond, thenExpr: thenExpr, elseExpr: elseExpr, line: line };
            }
            return cond;
        }

        function parseLogicalOr() {
            var left = parseLogicalAnd();
            while (is('OP', '||')) {
                var op = advance();
                var right = parseLogicalAnd();
                left = { type: 'BinaryExpr', op: '||', left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseLogicalAnd() {
            var left = parseEquality();
            while (is('OP', '&&')) {
                var op = advance();
                var right = parseEquality();
                left = { type: 'BinaryExpr', op: '&&', left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseEquality() {
            var left = parseRelational();
            while (is('OP', '==') || is('OP', '!=')) {
                var op = advance();
                var right = parseRelational();
                left = { type: 'BinaryExpr', op: op.value, left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseRelational() {
            var left = parseAdditive();
            while (is('PUNCT', '<') || is('PUNCT', '>') || is('OP', '<=') || is('OP', '>=')) {
                var op = advance();
                var right = parseAdditive();
                left = { type: 'BinaryExpr', op: op.value, left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseAdditive() {
            var left = parseMultiplicative();
            while (is('PUNCT', '+') || is('PUNCT', '-')) {
                var op = advance();
                var right = parseMultiplicative();
                left = { type: 'BinaryExpr', op: op.value, left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseMultiplicative() {
            var left = parseUnary();
            while (is('PUNCT', '*') || is('PUNCT', '/') || is('PUNCT', '%')) {
                var op = advance();
                var right = parseUnary();
                left = { type: 'BinaryExpr', op: op.value, left: left, right: right, line: op.line };
            }
            return left;
        }

        function parseUnary() {
            var t = peek();
            if (
                (t.type === 'PUNCT' && (t.value === '!' || t.value === '-' || t.value === '+')) ||
                (t.type === 'OP' && (t.value === '++' || t.value === '--'))
            ) {
                advance();
                var arg = parseUnary();
                return { type: 'UnaryExpr', op: t.value, prefix: true, arg: arg, line: t.line };
            }
            return parsePostfix();
        }

        function parsePostfix() {
            var expr = parsePrimary();
            while (true) {
                if (match('PUNCT', '.')) {
                    var prop = expect('IDENT', undefined, 'Expected member name after "."');
                    expr = { type: 'MemberExpr', object: expr, property: prop.value, line: prop.line };
                } else if (match('PUNCT', '[')) {
                    var idxLine = peek().line;
                    var indexExpr = parseExpression();
                    expect('PUNCT', ']');
                    expr = { type: 'IndexExpr', object: expr, index: indexExpr, line: idxLine };
                } else if (match('PUNCT', '(')) {
                    var callLine = expr.line;
                    var args = [];
                    if (!is('PUNCT', ')')) {
                        do {
                            args.push(parseExpression());
                        } while (match('PUNCT', ','));
                    }
                    expect('PUNCT', ')');
                    expr = { type: 'CallExpr', callee: expr, args: args, line: callLine };
                } else if (is('OP', '++') || is('OP', '--')) {
                    var op = advance();
                    expr = { type: 'UnaryExpr', op: op.value, prefix: false, arg: expr, line: op.line };
                } else {
                    break;
                }
            }
            return expr;
        }

        function parsePrimary() {
            var t = peek();

            if (t.type === 'NUMBER') {
                advance();
                return { type: 'Literal', value: t.value, line: t.line };
            }
            if (t.type === 'STRING') {
                advance();
                return { type: 'Literal', value: t.value, line: t.line };
            }
            if (t.type === 'KEYWORD' && t.value === 'true') {
                advance();
                return { type: 'Literal', value: true, line: t.line };
            }
            if (t.type === 'KEYWORD' && t.value === 'false') {
                advance();
                return { type: 'Literal', value: false, line: t.line };
            }
            if (t.type === 'KEYWORD' && t.value === 'null') {
                advance();
                return { type: 'Literal', value: null, line: t.line };
            }
            if (t.type === 'KEYWORD' && t.value === 'this') {
                advance();
                return { type: 'ThisExpr', line: t.line };
            }
            if (t.type === 'KEYWORD' && t.value === 'new') {
                return parseNewExpr();
            }
            if (match('PUNCT', '(')) {
                var inner = parseExpression();
                expect('PUNCT', ')');
                return inner;
            }
            if (is('PUNCT', '{')) {
                return parseArrayInitLiteral(null, null);
            }
            if (t.type === 'IDENT') {
                advance();
                return { type: 'Identifier', name: t.value, line: t.line };
            }

            throw new CSharpError('CompileError', 'Unexpected token "' + (t.value || t.type) + '" in expression', t.line);
        }

        function parseNewExpr() {
            var kw = expect('KEYWORD', 'new');
            var t = peek();
            var typeName;
            if (t.type === 'KEYWORD' && BUILTIN_TYPES.has(t.value)) {
                typeName = advance().value;
            } else if (t.type === 'IDENT') {
                typeName = advance().value;
            } else {
                throw new CSharpError('CompileError', 'Expected type name after "new"', t.line);
            }

            // Array allocation: new string[6] { ... } or new string[] { ... } or new string[6]
            if (match('PUNCT', '[')) {
                var sizeExpr = null;
                if (!is('PUNCT', ']')) {
                    sizeExpr = parseExpression();
                }
                expect('PUNCT', ']');
                var initElems = null;
                if (is('PUNCT', '{')) {
                    initElems = parseArrayInitElements();
                }
                return {
                    type: 'NewArrayExpr',
                    elemType: typeName,
                    sizeExpr: sizeExpr,
                    elements: initElems,
                    line: kw.line
                };
            }

            // Object allocation: new Node("Sword")
            expect('PUNCT', '(', 'Expected "(" for constructor call on ' + typeName);
            var args = [];
            if (!is('PUNCT', ')')) {
                do {
                    args.push(parseExpression());
                } while (match('PUNCT', ','));
            }
            expect('PUNCT', ')');
            return { type: 'NewObjectExpr', className: typeName, args: args, line: kw.line };
        }

        function parseArrayInitElements() {
            expect('PUNCT', '{');
            var elems = [];
            if (!is('PUNCT', '}')) {
                do {
                    if (is('PUNCT', '}')) break; // trailing comma tolerance
                    elems.push(parseExpression());
                } while (match('PUNCT', ','));
            }
            expect('PUNCT', '}');
            return elems;
        }

        function parseArrayInitLiteral(elemType, sizeExpr) {
            var startLine = peek().line;
            var elems = parseArrayInitElements();
            return { type: 'NewArrayExpr', elemType: elemType || 'object', sizeExpr: sizeExpr, elements: elems, line: startLine };
        }

        return parseProgram();
    }

    /* ======================================================================
       3. STEP-BY-STEP INTERPRETER WITH INSTRUMENTATION & CYCLE GUARD
       ====================================================================== */
    function defaultValueForType(typeObj) {
        if (!typeObj) return null;
        if (typeObj.isArray) return null;
        if (typeObj.name === 'int' || typeObj.name === 'double' || typeObj.name === 'float' || typeObj.name === 'long') return 0;
        if (typeObj.name === 'bool') return false;
        return null;
    }

    function formatValueShort(val) {
        if (val === null || val === undefined) return 'null';
        if (typeof val === 'string') return '"' + val + '"';
        if (typeof val === 'number' || typeof val === 'boolean') return String(val);
        if (val.__type === 'array') return val.elemType + '[' + val.elements.length + ']@' + val.__addr;
        if (val.__type === 'instance') {
            var label = val.fields.Item || val.fields.Action || val.fields.Unit;
            if (label !== undefined) return val.className + '("' + label + '")@' + val.__addr;
            return val.className + '@' + val.__addr;
        }
        return String(val);
    }

    function createRunner(source, moduleId) {
        var ast = null;
        try {
            var tokens = tokenize(source);
            ast = parse(tokens);
        } catch (err) {
            return {
                compileError: err instanceof CSharpError ? err : new CSharpError('CompileError', err.message, 1),
                isDone: function () { return true; }
            };
        }

        // Index classes
        var classMap = {};
        for (var c = 0; c < ast.classes.length; c++) {
            classMap[ast.classes[c].name] = ast.classes[c];
        }

        // Locate Program.Main (or any class with static Main)
        var mainClass = classMap.Program || null;
        var mainMethod = null;
        if (mainClass) {
            mainMethod = mainClass.methods.find(function (m) { return m.name === 'Main'; }) || null;
        }
        if (!mainMethod) {
            for (var cname in classMap) {
                var found = classMap[cname].methods.find(function (m) { return m.name === 'Main'; });
                if (found) {
                    mainClass = classMap[cname];
                    mainMethod = found;
                    break;
                }
            }
        }
        if (!mainMethod) {
            return {
                compileError: new CSharpError('CompileError', 'No "static void Main()" entry point found in Program class.', 1),
                isDone: function () { return true; }
            };
        }

        // Runtime State
        var heapAllocIndex = 0;
        var containerAddrCounter = 0x0080;
        var allNodes = []; // Every Node/ActionNode/TurnNode ever allocated
        var primaryInstance = null;
        var primaryArray = null;
        var lastSyncedArray = null;
        var lastRenderedHead = null;
        var lastPoppedNode = null;
        var lastDequeuedNode = null;
        var bridgeCalls = [];
        var methodCallCounts = {};
        var loopDepth = 0;
        var stepCount = 0;
        var finished = false;
        var haltedWithError = null;

        var metrics = {
            totalOps: 0,
            arrayShifts: 0,
            pointerHops: 0,
            pointerRewires: 0,
            allocations: 0,
            comparisons: 0,
            loopIterations: 0,
            stepsExecuted: 0
        };

        // Call stack of frames: { thisObj, scopes: [ { varName: val } ], methodName }
        var callStack = [];

        function nextNodeAddr() {
            if (heapAllocIndex < HEAP_ADDR_POOL.length) {
                return formatHex(HEAP_ADDR_POOL[heapAllocIndex++]);
            }
            var addr = 0x1100 + (heapAllocIndex - HEAP_ADDR_POOL.length) * 0x24;
            heapAllocIndex++;
            return formatHex(addr);
        }

        function isNodeClass(className) {
            return className === 'Node' || className === 'ActionNode' || className === 'TurnNode' || /Node$/i.test(className);
        }

        function isContainerClass(className) {
            return className === 'InventoryArray' || className === 'LinkedList' || className === 'UndoStack' || className === 'TurnQueue';
        }

        function getCurrentFrame() {
            return callStack.length > 0 ? callStack[callStack.length - 1] : null;
        }

        function pushScope() {
            var frame = getCurrentFrame();
            if (frame) frame.scopes.push({});
        }
        function popScope() {
            var frame = getCurrentFrame();
            if (frame && frame.scopes.length > 1) frame.scopes.pop();
        }

        function declareVar(name, val) {
            var frame = getCurrentFrame();
            frame.scopes[frame.scopes.length - 1][name] = val;
        }

        function lookupVar(name, line) {
            var frame = getCurrentFrame();
            if (frame) {
                for (var s = frame.scopes.length - 1; s >= 0; s--) {
                    if (Object.prototype.hasOwnProperty.call(frame.scopes[s], name)) {
                        return { kind: 'local', scope: frame.scopes[s], name: name, value: frame.scopes[s][name] };
                    }
                }
                if (frame.thisObj && Object.prototype.hasOwnProperty.call(frame.thisObj.fields, name)) {
                    return { kind: 'field', obj: frame.thisObj, name: name, value: frame.thisObj.fields[name] };
                }
            }
            if (name === 'Game') return { kind: 'builtin', name: 'Game', value: { __type: 'builtin', name: 'Game' } };
            if (name === 'Console') return { kind: 'builtin', name: 'Console', value: { __type: 'builtin', name: 'Console' } };
            if (classMap[name]) return { kind: 'class', name: name, value: { __type: 'classRef', className: name } };

            throw new CSharpError('RuntimeError', 'Undefined identifier "' + name + '"', line);
        }

        function computeComplexity() {
            if (metrics.arrayShifts > 0) return { label: 'O(N)', tone: 'on' };
            if (moduleId === 'linkedlist') {
                if (metrics.pointerHops > 0 && metrics.pointerRewires > 0) return { label: 'O(N) / O(1)', tone: 'mixed' };
                if (metrics.pointerHops > 0) return { label: 'O(N)', tone: 'on' };
                if (metrics.pointerRewires > 0 || metrics.allocations > 0) return { label: 'O(1)', tone: 'o1' };
            }
            if (metrics.pointerHops > 0 || metrics.loopIterations > 0) return { label: 'O(N)', tone: 'on' };
            if (metrics.totalOps > 0) return { label: 'O(1)', tone: 'o1' };
            return { label: '—', tone: 'neutral' };
        }

        function collectActiveLocals() {
            var frame = getCurrentFrame();
            var out = {};
            if (!frame) return out;
            for (var s = 0; s < frame.scopes.length; s++) {
                var sc = frame.scopes[s];
                for (var k in sc) {
                    if (Object.prototype.hasOwnProperty.call(sc, k)) {
                        out[k] = formatValueShort(sc[k]);
                    }
                }
            }
            return out;
        }

        function collectLocalPointerLabels() {
            var labelsByAddr = {};
            function addLabel(addr, label) {
                if (!addr) return;
                if (!labelsByAddr[addr]) labelsByAddr[addr] = [];
                if (labelsByAddr[addr].indexOf(label) === -1) labelsByAddr[addr].push(label);
            }

            // Container pointers (Head, head, tail, top)
            if (primaryInstance && primaryInstance.fields) {
                var f = primaryInstance.fields;
                if (f.Head && f.Head.__addr) addLabel(f.Head.__addr, 'Head');
                if (f.head && f.head.__addr) addLabel(f.head.__addr, 'Head');
                if (f.tail && f.tail.__addr) addLabel(f.tail.__addr, 'Tail');
                if (f.top && f.top.__addr) addLabel(f.top.__addr, 'Top');
            }

            // Current frame local pointers (current, newNode, etc.)
            var frame = getCurrentFrame();
            if (frame) {
                for (var s = 0; s < frame.scopes.length; s++) {
                    var sc = frame.scopes[s];
                    for (var k in sc) {
                        var v = sc[k];
                        if (v && v.__type === 'instance' && isNodeClass(v.className)) {
                            addLabel(v.__addr, k);
                        }
                    }
                }
            }
            return labelsByAddr;
        }

        function getNodeDataField(node) {
            if (!node || !node.fields) return 'Item';
            if (Object.prototype.hasOwnProperty.call(node.fields, 'Item')) return 'Item';
            if (Object.prototype.hasOwnProperty.call(node.fields, 'Action')) return 'Action';
            if (Object.prototype.hasOwnProperty.call(node.fields, 'Unit')) return 'Unit';
            var keys = Object.keys(node.fields);
            for (var i = 0; i < keys.length; i++) {
                if (keys[i] !== 'Next' && keys[i] !== 'next') return keys[i];
            }
            return 'Item';
        }

        function captureMemorySnapshot(highlight) {
            highlight = highlight || {};
            var locals = collectActiveLocals();

            // ARRAY VIEW
            if (moduleId === 'arrays') {
                var arr = lastSyncedArray || primaryArray;
                var sizeVal = (primaryInstance && primaryInstance.fields && typeof primaryInstance.fields.Size === 'number')
                    ? primaryInstance.fields.Size
                    : 4;
                if (!arr) {
                    return {
                        kind: 'array',
                        label: 'InventoryArray.Items',
                        capacity: 6,
                        size: sizeVal,
                        baseAddr: 0x00A1,
                        slots: [0, 1, 2, 3, 4, 5].map(function (idx) {
                            return { index: idx, addr: formatHex(0x00A1 + idx * 4), value: null, state: 'empty' };
                        }),
                        shiftArrow: null,
                        activeVars: locals
                    };
                }
                var slots = arr.elements.map(function (val, idx) {
                    var state = val === null ? 'empty' : 'idle';
                    if (highlight.writeIndex === idx) state = highlight.isShift ? 'shifted' : 'written';
                    else if (highlight.readIndex === idx) state = 'source';
                    return {
                        index: idx,
                        addr: formatHex(arr.baseAddr + idx * 4),
                        value: val,
                        state: state
                    };
                });
                return {
                    kind: 'array',
                    label: 'InventoryArray.Items',
                    capacity: arr.elements.length,
                    size: sizeVal,
                    baseAddr: arr.baseAddr,
                    slots: slots,
                    shiftArrow: highlight.shiftArrow || null,
                    activeVars: locals
                };
            }

            // LINKED STRUCTURES (Linked List, Stack, Queue)
            var labelsByAddr = collectLocalPointerLabels();
            var startNode = null;
            if (primaryInstance && primaryInstance.fields) {
                if (moduleId === 'linkedlist') startNode = primaryInstance.fields.Head || null;
                else if (moduleId === 'stacks') startNode = primaryInstance.fields.top || null;
                else if (moduleId === 'queues') startNode = primaryInstance.fields.head || null;
            }
            if (!startNode && lastRenderedHead) startNode = lastRenderedHead;

            var chainNodes = [];
            var visited = new Set();
            var cycleDetected = false;
            var cycleFromAddr = null;
            var cycleToAddr = null;

            var curr = startNode;
            while (curr && curr.__type === 'instance') {
                if (visited.has(curr.__addr)) {
                    cycleDetected = true;
                    cycleToAddr = curr.__addr;
                    break;
                }
                visited.add(curr.__addr);
                var dataKey = getNodeDataField(curr);
                var nextNode = curr.fields.Next || null;
                var nextAddr = (nextNode && nextNode.__addr) ? nextNode.__addr : null;

                if (nextAddr && visited.has(nextAddr)) {
                    cycleDetected = true;
                    cycleFromAddr = curr.__addr;
                    cycleToAddr = nextAddr;
                }

                chainNodes.push({
                    addr: curr.__addr,
                    className: curr.className,
                    value: curr.fields[dataKey],
                    nextAddr: nextAddr,
                    badges: labelsByAddr[curr.__addr] ? labelsByAddr[curr.__addr].slice() : [],
                    highlight: highlight.addr === curr.__addr ? highlight.kind : (highlight.targetAddr === curr.__addr ? 'target' : null)
                });

                if (cycleDetected) break;
                curr = nextNode;
                if (chainNodes.length >= 25) {
                    cycleDetected = true;
                    break;
                }
            }

            // Find detached / newly allocated nodes still alive in local variables (like newNode before wiring!)
            var detachedNodes = [];
            var frame = getCurrentFrame();
            var seenDetached = new Set();
            if (frame) {
                for (var s = 0; s < frame.scopes.length; s++) {
                    var sc = frame.scopes[s];
                    for (var k in sc) {
                        var v = sc[k];
                        if (v && v.__type === 'instance' && isNodeClass(v.className) && !visited.has(v.__addr) && !seenDetached.has(v.__addr)) {
                            seenDetached.add(v.__addr);
                            var dk = getNodeDataField(v);
                            var nn = v.fields.Next || null;
                            detachedNodes.push({
                                addr: v.__addr,
                                className: v.className,
                                value: v.fields[dk],
                                nextAddr: nn && nn.__addr ? nn.__addr : null,
                                badges: labelsByAddr[v.__addr] ? labelsByAddr[v.__addr].slice() : [k],
                                highlight: highlight.addr === v.__addr ? highlight.kind : 'detached'
                            });
                        }
                    }
                }
            }

            return {
                kind: moduleId === 'stacks' ? 'stack' : (moduleId === 'queues' ? 'queue' : 'linkedlist'),
                nodes: chainNodes,
                detachedNodes: detachedNodes,
                poppedNode: lastPoppedNode,
                dequeuedNode: lastDequeuedNode,
                cycleDetected: cycleDetected,
                cycleFromAddr: cycleFromAddr,
                cycleToAddr: cycleToAddr,
                activeVars: locals
            };
        }

        function makeStep(line, kind, message, highlight, gameEvent) {
            stepCount++;
            metrics.stepsExecuted = stepCount;
            if (stepCount > MAX_EXECUTION_STEPS) {
                throw new CSharpError(
                    'InfiniteLoopError',
                    'Execution halted after ' + MAX_EXECUTION_STEPS + ' steps! Possible infinite loop or circular Next pointer detected.',
                    line
                );
            }
            var comp = computeComplexity();
            return {
                stepNumber: stepCount,
                line: line,
                kind: kind,
                message: message,
                metrics: Object.assign({}, metrics, { complexity: comp.label, complexityTone: comp.tone }),
                memoryState: captureMemorySnapshot(highlight),
                gameEvent: gameEvent || null
            };
        }

        /* --- Generator-Based Execution --- */
        function* instantiateClass(className, argValues, line) {
            var cls = classMap[className];
            if (!cls) {
                throw new CSharpError('RuntimeError', 'Unknown class "' + className + '"', line);
            }

            var isNode = isNodeClass(className);
            var addr = isNode ? nextNodeAddr() : formatHex(containerAddrCounter += 0x10);
            var instance = {
                __type: 'instance',
                __addr: addr,
                className: className,
                fields: {}
            };

            if (isNode) {
                allNodes.push(instance);
                metrics.allocations++;
                metrics.totalOps++;
            }
            if (!primaryInstance && isContainerClass(className)) {
                primaryInstance = instance;
            }

            // Initialize fields with defaults, then evaluate initializers
            callStack.push({ thisObj: instance, scopes: [{}], methodName: className + '.<init>' });
            for (var i = 0; i < cls.fields.length; i++) {
                var f = cls.fields[i];
                if (f.init) {
                    var initVal = yield* evalExpr(f.init);
                    instance.fields[f.name] = initVal;
                } else {
                    instance.fields[f.name] = defaultValueForType(f.fieldType);
                }
            }
            callStack.pop();

            // Run matching constructor if present
            var ctor = cls.constructors.find(function (ct) { return ct.params.length === argValues.length; });
            if (ctor) {
                var ctorScope = {};
                for (var p = 0; p < ctor.params.length; p++) {
                    ctorScope[ctor.params[p].name] = argValues[p];
                }
                callStack.push({ thisObj: instance, scopes: [ctorScope], methodName: className + '.ctor' });
                yield* execBlock(ctor.body, true);
                callStack.pop();
            } else if (argValues.length > 0) {
                throw new CSharpError('RuntimeError', 'No constructor on "' + className + '" takes ' + argValues.length + ' argument(s).', line);
            }

            if (isNode) {
                var dk = getNodeDataField(instance);
                yield makeStep(
                    line,
                    'alloc',
                    'Allocated ' + className + '(' + formatValueShort(instance.fields[dk]) + ') at heap address ' + addr,
                    { addr: addr, kind: 'alloc' },
                    { type: 'node_alloc', addr: addr, value: instance.fields[dk], className: className }
                );
            }

            return instance;
        }

        function* evalExpr(node) {
            if (!node) return null;

            switch (node.type) {
                case 'Literal':
                    return node.value;

                case 'ThisExpr': {
                    var frame = getCurrentFrame();
                    return frame ? frame.thisObj : null;
                }

                case 'Identifier': {
                    var res = lookupVar(node.name, node.line);
                    return res.value;
                }

                case 'NewArrayExpr': {
                    var elements = [];
                    var size = 0;
                    if (node.sizeExpr) {
                        size = yield* evalExpr(node.sizeExpr);
                        if (typeof size !== 'number' || size < 0 || size > 64) {
                            throw new CSharpError('RuntimeError', 'Invalid array capacity: ' + size, node.line);
                        }
                    }
                    if (node.elements) {
                        for (var ei = 0; ei < node.elements.length; ei++) {
                            elements.push(yield* evalExpr(node.elements[ei]));
                        }
                        if (node.sizeExpr && elements.length !== size) {
                            while (elements.length < size) elements.push(defaultValueForType({ name: node.elemType, isArray: false }));
                        }
                    } else {
                        for (var si = 0; si < size; si++) {
                            elements.push(defaultValueForType({ name: node.elemType, isArray: false }));
                        }
                    }
                    var baseAddr = 0x00A1;
                    var arrObj = {
                        __type: 'array',
                        __addr: formatHex(baseAddr),
                        baseAddr: baseAddr,
                        elemType: node.elemType,
                        elements: elements
                    };
                    if (!primaryArray) primaryArray = arrObj;
                    metrics.allocations++;
                    return arrObj;
                }

                case 'NewObjectExpr': {
                    var args = [];
                    for (var a = 0; a < node.args.length; a++) {
                        args.push(yield* evalExpr(node.args[a]));
                    }
                    return yield* instantiateClass(node.className, args, node.line);
                }

                case 'MemberExpr': {
                    var obj = yield* evalExpr(node.object);
                    if (obj === null || obj === undefined) {
                        throw new CSharpError(
                            'NullReferenceException',
                            'Cannot read member ".' + node.property + '" on a null reference.',
                            node.line
                        );
                    }
                    if (obj.__type === 'array' && node.property === 'Length') {
                        return obj.elements.length;
                    }
                    if (typeof obj === 'string' && node.property === 'Length') {
                        return obj.length;
                    }
                    if (obj.__type === 'instance') {
                        if (Object.prototype.hasOwnProperty.call(obj.fields, node.property)) {
                            return obj.fields[node.property];
                        }
                        throw new CSharpError('RuntimeError', 'Field "' + node.property + '" not found on ' + obj.className, node.line);
                    }
                    throw new CSharpError('RuntimeError', 'Cannot access ".' + node.property + '" on ' + formatValueShort(obj), node.line);
                }

                case 'IndexExpr': {
                    var targetArr = yield* evalExpr(node.object);
                    if (targetArr === null || targetArr === undefined) {
                        throw new CSharpError('NullReferenceException', 'Cannot index into a null array.', node.line);
                    }
                    if (targetArr.__type !== 'array') {
                        throw new CSharpError('RuntimeError', 'Target is not an array.', node.line);
                    }
                    var idx = yield* evalExpr(node.index);
                    if (typeof idx !== 'number' || idx < 0 || idx >= targetArr.elements.length) {
                        throw new CSharpError(
                            'IndexOutOfRangeException',
                            'Array index [' + idx + '] is out of bounds (Length = ' + targetArr.elements.length + ').',
                            node.line
                        );
                    }
                    return targetArr.elements[idx];
                }

                case 'UnaryExpr': {
                    if (node.op === '!') return !(yield* evalExpr(node.arg));
                    if (node.op === '-') return -(yield* evalExpr(node.arg));
                    if (node.op === '+') return +(yield* evalExpr(node.arg));
                    if (node.op === '++' || node.op === '--') {
                        var delta = node.op === '++' ? 1 : -1;
                        var oldVal = yield* evalExpr(node.arg);
                        var newVal = oldVal + delta;
                        yield* writeLValue(node.arg, newVal, node.line, null);
                        return node.prefix ? newVal : oldVal;
                    }
                    return null;
                }

                case 'BinaryExpr': {
                    // Short-circuit && and ||
                    if (node.op === '&&') {
                        metrics.comparisons++;
                        var lAnd = yield* evalExpr(node.left);
                        if (!lAnd) return false;
                        return !!(yield* evalExpr(node.right));
                    }
                    if (node.op === '||') {
                        metrics.comparisons++;
                        var lOr = yield* evalExpr(node.left);
                        if (lOr) return true;
                        return !!(yield* evalExpr(node.right));
                    }

                    var l = yield* evalExpr(node.left);
                    var r = yield* evalExpr(node.right);
                    switch (node.op) {
                        case '+': return l + r;
                        case '-': return l - r;
                        case '*': return l * r;
                        case '/':
                            if (r === 0) throw new CSharpError('DivideByZeroException', 'Attempted to divide by zero.', node.line);
                            return (typeof l === 'number' && typeof r === 'number' && Number.isInteger(l) && Number.isInteger(r))
                                ? Math.trunc(l / r)
                                : l / r;
                        case '%': return l % r;
                        case '==': metrics.comparisons++; return l === r;
                        case '!=': metrics.comparisons++; return l !== r;
                        case '<': metrics.comparisons++; return l < r;
                        case '<=': metrics.comparisons++; return l <= r;
                        case '>': metrics.comparisons++; return l > r;
                        case '>=': metrics.comparisons++; return l >= r;
                    }
                    return null;
                }

                case 'TernaryExpr': {
                    var cnd = yield* evalExpr(node.cond);
                    return cnd ? (yield* evalExpr(node.thenExpr)) : (yield* evalExpr(node.elseExpr));
                }

                case 'AssignExpr': {
                    var rhsVal = yield* evalExpr(node.right);
                    var finalVal = rhsVal;
                    if (node.op !== '=') {
                        var curVal = yield* evalExpr(node.left);
                        if (node.op === '+=') finalVal = curVal + rhsVal;
                        else if (node.op === '-=') finalVal = curVal - rhsVal;
                        else if (node.op === '*=') finalVal = curVal * rhsVal;
                        else if (node.op === '/=') finalVal = curVal / rhsVal;
                    }

                    // Detect array shift source index (e.g. Items[i] = Items[i - 1])
                    var meta = {};
                    if (node.left.type === 'IndexExpr' && node.right.type === 'IndexExpr') {
                        meta.sourceIndex = yield* evalExpr(node.right.index);
                        meta.isShift = true;
                    }
                    // Detect pointer hop (e.g. current = current.Next)
                    if (
                        node.left.type === 'Identifier' &&
                        node.right.type === 'MemberExpr' &&
                        (node.right.property === 'Next' || node.right.property === 'next')
                    ) {
                        meta.isPointerHop = true;
                    }

                    yield* writeLValue(node.left, finalVal, node.line, meta);
                    return finalVal;
                }

                case 'CallExpr':
                    return yield* evalCall(node);
            }
            return null;
        }

        function* writeLValue(lhs, value, line, meta) {
            meta = meta || {};

            if (lhs.type === 'Identifier') {
                var target = lookupVar(lhs.name, line);
                if (target.kind === 'local') {
                    var prevLocal = target.scope[lhs.name];
                    target.scope[lhs.name] = value;
                    if (meta.isPointerHop) {
                        metrics.pointerHops++;
                        metrics.totalOps++;
                        yield makeStep(
                            line,
                            'pointer_hop',
                            'Pointer hop: ' + lhs.name + ' advanced from ' + formatValueShort(prevLocal) + ' → ' + formatValueShort(value),
                            { addr: value && value.__addr ? value.__addr : null, kind: 'cursor' },
                            { type: 'pointer_hop', fromAddr: prevLocal && prevLocal.__addr, toAddr: value && value.__addr, value: value && value.fields ? value.fields[getNodeDataField(value)] : null }
                        );
                    }
                    return;
                }
                if (target.kind === 'field') {
                    yield* writeObjectField(target.obj, lhs.name, value, line);
                    return;
                }
                throw new CSharpError('RuntimeError', 'Cannot assign to "' + lhs.name + '"', line);
            }

            if (lhs.type === 'MemberExpr') {
                var obj = yield* evalExpr(lhs.object);
                if (obj === null || obj === undefined) {
                    throw new CSharpError(
                        'NullReferenceException',
                        'Cannot assign to ".' + lhs.property + '" on a null reference.',
                        line
                    );
                }
                if (obj.__type !== 'instance') {
                    throw new CSharpError('RuntimeError', 'Cannot assign property ".' + lhs.property + '" on non-object.', line);
                }
                yield* writeObjectField(obj, lhs.property, value, line);
                return;
            }

            if (lhs.type === 'IndexExpr') {
                var arr = yield* evalExpr(lhs.object);
                if (arr === null || arr === undefined) {
                    throw new CSharpError('NullReferenceException', 'Cannot write into a null array.', line);
                }
                if (arr.__type !== 'array') {
                    throw new CSharpError('RuntimeError', 'Target is not an array.', line);
                }
                var idx = yield* evalExpr(lhs.index);
                if (typeof idx !== 'number' || idx < 0 || idx >= arr.elements.length) {
                    throw new CSharpError(
                        'IndexOutOfRangeException',
                        'Array index [' + idx + '] is out of bounds (Length = ' + arr.elements.length + ').',
                        line
                    );
                }
                var oldSlotVal = arr.elements[idx];
                arr.elements[idx] = value;
                metrics.totalOps++;

                var isShift = !!(meta.isShift || (loopDepth > 0 && typeof meta.sourceIndex === 'number'));
                if (isShift) {
                    metrics.arrayShifts++;
                    var srcIdx = meta.sourceIndex;
                    yield makeStep(
                        line,
                        'array_shift',
                        'Array shift: Items[' + idx + '] (' + formatHex(arr.baseAddr + idx * 4) + ') ← Items[' + srcIdx + '] (' + formatValueShort(value) + ')',
                        {
                            writeIndex: idx,
                            readIndex: srcIdx,
                            isShift: true,
                            shiftArrow: { from: srcIdx, to: idx, value: value }
                        },
                        { type: 'array_shift', fromIndex: srcIdx, toIndex: idx, item: value, items: arr.elements.slice() }
                    );
                } else {
                    yield makeStep(
                        line,
                        'array_write',
                        'Array write: Items[' + idx + '] (' + formatHex(arr.baseAddr + idx * 4) + ') = ' + formatValueShort(value) + ' (was ' + formatValueShort(oldSlotVal) + ')',
                        { writeIndex: idx, isShift: false },
                        { type: 'array_insert', index: idx, item: value, items: arr.elements.slice() }
                    );
                }
                return;
            }

            throw new CSharpError('CompileError', 'Invalid assignment target.', line);
        }

        function* writeObjectField(obj, fieldName, value, line) {
            var prevVal = obj.fields[fieldName];
            obj.fields[fieldName] = value;

            var isPointerField = (
                fieldName === 'Next' || fieldName === 'next' ||
                fieldName === 'Head' || fieldName === 'head' ||
                fieldName === 'Tail' || fieldName === 'tail' ||
                fieldName === 'Top' || fieldName === 'top'
            );

            var frame = getCurrentFrame();
            var isInCtor = !!(frame && frame.methodName && frame.methodName.indexOf('.ctor') !== -1);

            if (isPointerField && !isInCtor) {
                metrics.pointerRewires++;
                metrics.totalOps++;

                // Track detached/popped/dequeued nodes for stack/queue visuals
                if (moduleId === 'stacks' && fieldName === 'top' && prevVal && prevVal.__type === 'instance' && prevVal.fields.Next === value) {
                    lastPoppedNode = {
                        addr: prevVal.__addr,
                        value: prevVal.fields[getNodeDataField(prevVal)]
                    };
                }
                if (moduleId === 'queues' && fieldName === 'head' && prevVal && prevVal.__type === 'instance' && prevVal.fields.Next === value) {
                    lastDequeuedNode = {
                        addr: prevVal.__addr,
                        value: prevVal.fields[getNodeDataField(prevVal)]
                    };
                }

                var ownerLabel = isNodeClass(obj.className)
                    ? obj.className + '(' + formatValueShort(obj.fields[getNodeDataField(obj)]) + ')@' + obj.__addr
                    : obj.className;

                var gameEv = null;
                if (moduleId === 'linkedlist') {
                    gameEv = { type: 'pointer_rewire', ownerAddr: obj.__addr, field: fieldName, targetAddr: value && value.__addr, targetVal: value && value.fields ? value.fields[getNodeDataField(value)] : null };
                } else if (moduleId === 'stacks' && fieldName === 'top') {
                    if (value && (!prevVal || value.fields.Next === prevVal)) {
                        gameEv = { type: 'stack_push', action: value.fields[getNodeDataField(value)] };
                    } else if (prevVal) {
                        gameEv = { type: 'stack_pop', action: prevVal.fields[getNodeDataField(prevVal)] };
                    }
                } else if (moduleId === 'queues' && (fieldName === 'tail' || fieldName === 'head')) {
                    if (fieldName === 'tail' && value) {
                        gameEv = { type: 'queue_enqueue', unit: value.fields[getNodeDataField(value)] };
                    } else if (fieldName === 'head' && prevVal && prevVal.fields.Next === value) {
                        gameEv = { type: 'queue_dequeue', unit: prevVal.fields[getNodeDataField(prevVal)] };
                    }
                }

                yield makeStep(
                    line,
                    'pointer_write',
                    'Pointer rewire: ' + ownerLabel + '.' + fieldName + ' = ' + formatValueShort(value),
                    {
                        addr: obj.__addr,
                        targetAddr: value && value.__addr ? value.__addr : null,
                        kind: 'rewire'
                    },
                    gameEv
                );
            } else if (fieldName === 'Size') {
                yield makeStep(
                    line,
                    'var',
                    obj.className + '.Size updated: ' + prevVal + ' → ' + value,
                    {},
                    null
                );
            }
        }

        function* evalCall(callNode) {
            var callee = callNode.callee;
            var args = [];
            for (var i = 0; i < callNode.args.length; i++) {
                args.push(yield* evalExpr(callNode.args[i]));
            }

            // Built-in Game.* or Console.* or instance method call
            if (callee.type === 'MemberExpr') {
                var obj = yield* evalExpr(callee.object);
                var methodName = callee.property;

                if (obj === null || obj === undefined) {
                    throw new CSharpError(
                        'NullReferenceException',
                        'Cannot invoke ".' + methodName + '()" on a null reference.',
                        callNode.line
                    );
                }

                // Game.* Bridge API
                if (obj.__type === 'builtin' && obj.name === 'Game') {
                    return yield* invokeGameBridge(methodName, args, callNode.line);
                }

                // Console.WriteLine
                if (obj.__type === 'builtin' && obj.name === 'Console') {
                    if (methodName === 'WriteLine' || methodName === 'Write') {
                        var text = args.map(function (a) { return a === null ? 'null' : String(a); }).join(' ');
                        yield makeStep(callNode.line, 'console', 'Console: ' + text, {}, null);
                        return null;
                    }
                    throw new CSharpError('RuntimeError', 'Unknown Console method "' + methodName + '"', callNode.line);
                }

                // Static class method call
                if (obj.__type === 'classRef') {
                    var clsDef = classMap[obj.className];
                    var sm = clsDef && clsDef.methods.find(function (m) { return m.name === methodName; });
                    if (!sm) throw new CSharpError('RuntimeError', 'Method "' + methodName + '" not found on class ' + obj.className, callNode.line);
                    return yield* invokeMethod(null, sm, args, callNode.line);
                }

                // Instance method call
                if (obj.__type === 'instance') {
                    var cls = classMap[obj.className];
                    var method = cls && cls.methods.find(function (m) { return m.name === methodName; });
                    if (!method) {
                        throw new CSharpError('RuntimeError', 'Method "' + methodName + '" does not exist on ' + obj.className, callNode.line);
                    }
                    return yield* invokeMethod(obj, method, args, callNode.line);
                }

                throw new CSharpError('RuntimeError', 'Cannot call method "' + methodName + '" on ' + formatValueShort(obj), callNode.line);
            }

            // Implicit this.Method(...)
            if (callee.type === 'Identifier') {
                var frame = getCurrentFrame();
                if (frame && frame.thisObj) {
                    var thisCls = classMap[frame.thisObj.className];
                    var m = thisCls && thisCls.methods.find(function (mt) { return mt.name === callee.name; });
                    if (m) return yield* invokeMethod(frame.thisObj, m, args, callNode.line);
                }
                throw new CSharpError('RuntimeError', 'Unknown method "' + callee.name + '()"', callNode.line);
            }

            throw new CSharpError('RuntimeError', 'Invalid function call expression.', callNode.line);
        }

        function* invokeGameBridge(methodName, args, line) {
            bridgeCalls.push({ method: methodName, args: args.slice(), line: line });

            if (methodName === 'SyncInventory') {
                var arr = args[0];
                if (!arr || arr.__type !== 'array') {
                    throw new CSharpError('NullReferenceException', 'Game.SyncInventory() requires a valid string[] array argument.', line);
                }
                lastSyncedArray = arr;
                var itemsCopy = arr.elements.slice();
                yield makeStep(
                    line,
                    'game_bridge',
                    'Game.SyncInventory([' + itemsCopy.map(function (x) { return x === null ? 'null' : '"' + x + '"'; }).join(', ') + '])',
                    {},
                    { type: 'sync_inventory', items: itemsCopy }
                );
                return null;
            }

            if (methodName === 'RenderLinkedList') {
                var head = args[0];
                lastRenderedHead = head;
                var chain = CQ.collectChain(head, 'Item', 'Next', 30);
                if (chain.hasCycle) {
                    throw new CSharpError(
                        'InfiniteLoopError',
                        'Circular Next pointer detected in Game.RenderLinkedList()! A node points back to an earlier node in the list.',
                        line
                    );
                }
                var itemNames = chain.items.map(function (n) { return n.value; });
                yield makeStep(
                    line,
                    'game_bridge',
                    'Game.RenderLinkedList(' + (itemNames.length ? itemNames.join(' → ') + ' → null' : 'null') + ')',
                    {},
                    { type: 'render_linked_list', items: itemNames }
                );
                return null;
            }

            if (methodName === 'RewindAction') {
                var action = args[0];
                yield makeStep(
                    line,
                    'game_bridge',
                    'Game.RewindAction(' + formatValueShort(action) + ')',
                    {},
                    { type: 'rewind_action', action: action }
                );
                return null;
            }

            if (methodName === 'ExecuteTurn') {
                var unit = args[0];
                yield makeStep(
                    line,
                    'game_bridge',
                    'Game.ExecuteTurn(' + formatValueShort(unit) + ')',
                    {},
                    { type: 'execute_turn', unit: unit }
                );
                return null;
            }

            throw new CSharpError('RuntimeError', 'Unknown Game bridge method "Game.' + methodName + '()".', line);
        }

        function* invokeMethod(thisObj, method, args, callLine) {
            if (args.length !== method.params.length) {
                throw new CSharpError(
                    'RuntimeError',
                    'Method "' + method.name + '" expects ' + method.params.length + ' argument(s), got ' + args.length + '.',
                    callLine
                );
            }
            methodCallCounts[method.name] = (methodCallCounts[method.name] || 0) + 1;

            var paramScope = {};
            for (var p = 0; p < method.params.length; p++) {
                paramScope[method.params[p].name] = args[p];
            }

            var argStr = args.map(formatValueShort).join(', ');
            yield makeStep(
                callLine,
                'call',
                'Call ' + (thisObj ? thisObj.className + '.' : '') + method.name + '(' + argStr + ')',
                {},
                null
            );

            callStack.push({ thisObj: thisObj, scopes: [paramScope], methodName: method.name });
            var signal = yield* execBlock(method.body, false);
            callStack.pop();

            if (signal && signal.type === 'return') {
                return signal.value;
            }
            return null;
        }

        function* execBlock(block, silent) {
            pushScope();
            for (var i = 0; i < block.statements.length; i++) {
                var sig = yield* execStmt(block.statements[i], silent);
                if (sig) {
                    popScope();
                    return sig;
                }
            }
            popScope();
            return null;
        }

        function* execStmt(stmt, silent) {
            if (!stmt || stmt.type === 'EmptyStmt') return null;

            switch (stmt.type) {
                case 'Block':
                    return yield* execBlock(stmt, silent);

                case 'VarDecl': {
                    for (var d = 0; d < stmt.declarators.length; d++) {
                        var decl = stmt.declarators[d];
                        var val = decl.init ? (yield* evalExpr(decl.init)) : defaultValueForType(stmt.varType);
                        declareVar(decl.name, val);
                        if (!silent) {
                            yield makeStep(
                                stmt.line,
                                'var',
                                'Declare ' + stmt.varType.name + (stmt.varType.isArray ? '[]' : '') + ' ' + decl.name + ' = ' + formatValueShort(val),
                                val && val.__addr ? { addr: val.__addr, kind: 'cursor' } : {},
                                null
                            );
                        }
                    }
                    return null;
                }

                case 'ExprStmt': {
                    var expr = stmt.expr;
                    var prevStep = stepCount;
                    yield* evalExpr(expr);
                    // Ensure statements that didn't already yield a granular step still highlight cleanly
                    if (!silent && stepCount === prevStep) {
                        yield makeStep(stmt.line, 'step', 'Executed statement on line ' + stmt.line, {}, null);
                    }
                    return null;
                }

                case 'IfStmt': {
                    var condVal = yield* evalExpr(stmt.cond);
                    if (!silent) {
                        yield makeStep(stmt.line, 'condition', 'if condition evaluated to ' + Boolean(condVal), {}, null);
                    }
                    if (condVal) {
                        return yield* execStmt(stmt.thenBranch, silent);
                    } else if (stmt.elseBranch) {
                        return yield* execStmt(stmt.elseBranch, silent);
                    }
                    return null;
                }

                case 'WhileStmt': {
                    loopDepth++;
                    try {
                        while (true) {
                            var wCond = yield* evalExpr(stmt.cond);
                            if (!silent) {
                                yield makeStep(stmt.line, 'condition', 'while loop check → ' + Boolean(wCond), {}, null);
                            }
                            if (!wCond) break;
                            metrics.loopIterations++;
                            var wSig = yield* execStmt(stmt.body, silent);
                            if (wSig) {
                                if (wSig.type === 'break') break;
                                if (wSig.type === 'continue') continue;
                                return wSig;
                            }
                        }
                    } finally {
                        loopDepth--;
                    }
                    return null;
                }

                case 'DoWhileStmt': {
                    loopDepth++;
                    try {
                        do {
                            metrics.loopIterations++;
                            var dSig = yield* execStmt(stmt.body, silent);
                            if (dSig) {
                                if (dSig.type === 'break') break;
                                if (dSig.type === 'continue') {
                                    // fall through to cond
                                } else {
                                    return dSig;
                                }
                            }
                            var dCond = yield* evalExpr(stmt.cond);
                            if (!silent) {
                                yield makeStep(stmt.line, 'condition', 'do-while check → ' + Boolean(dCond), {}, null);
                            }
                        } while (dCond);
                    } finally {
                        loopDepth--;
                    }
                    return null;
                }

                case 'ForStmt': {
                    pushScope();
                    loopDepth++;
                    try {
                        if (stmt.init) {
                            if (stmt.init.type === 'VarDecl') {
                                yield* execStmt(stmt.init, true);
                            } else {
                                yield* evalExpr(stmt.init.expr);
                            }
                        }
                        while (true) {
                            var fCond = stmt.cond ? (yield* evalExpr(stmt.cond)) : true;
                            if (!silent) {
                                yield makeStep(stmt.line, 'condition', 'for loop check → ' + Boolean(fCond), {}, null);
                            }
                            if (!fCond) break;
                            metrics.loopIterations++;
                            var fSig = yield* execStmt(stmt.body, silent);
                            if (fSig) {
                                if (fSig.type === 'break') break;
                                if (fSig.type === 'return') return fSig;
                            }
                            if (stmt.update) {
                                yield* evalExpr(stmt.update);
                            }
                        }
                    } finally {
                        loopDepth--;
                        popScope();
                    }
                    return null;
                }

                case 'ReturnStmt': {
                    var retVal = stmt.value ? (yield* evalExpr(stmt.value)) : null;
                    if (!silent) {
                        yield makeStep(
                            stmt.line,
                            'return',
                            stmt.value ? ('Return ' + formatValueShort(retVal)) : 'Return (void)',
                            {},
                            null
                        );
                    }
                    return { type: 'return', value: retVal };
                }

                case 'BreakStmt':
                    return { type: 'break' };

                case 'ContinueStmt':
                    return { type: 'continue' };
            }
            return null;
        }

        function* runMainGenerator() {
            callStack.push({ thisObj: null, scopes: [{}], methodName: 'Main' });
            yield makeStep(mainMethod.line, 'call', 'Starting static void Main()...', {}, { type: 'run_start' });
            yield* execBlock(mainMethod.body, false);
            callStack.pop();
            finished = true;
            var comp = computeComplexity();
            yield {
                stepNumber: stepCount,
                line: mainMethod.line,
                kind: 'complete',
                message: 'Main() completed cleanly in ' + metrics.totalOps + ' ops (' + comp.label + ').',
                metrics: Object.assign({}, metrics, { complexity: comp.label, complexityTone: comp.tone }),
                memoryState: captureMemorySnapshot({}),
                gameEvent: { type: 'run_complete' }
            };
        }

        var gen = runMainGenerator();

        return {
            compileError: null,
            step: function () {
                if (finished || haltedWithError) {
                    return { done: true, value: null };
                }
                try {
                    var res = gen.next();
                    if (res.done) finished = true;
                    return res;
                } catch (err) {
                    finished = true;
                    haltedWithError = err instanceof CSharpError
                        ? err
                        : new CSharpError('RuntimeError', err.message || String(err), 1);
                    var comp = computeComplexity();
                    return {
                        done: true,
                        error: haltedWithError,
                        value: {
                            stepNumber: stepCount,
                            line: haltedWithError.line,
                            kind: 'error',
                            errorKind: haltedWithError.kind,
                            message: haltedWithError.kind + ' (Line ' + haltedWithError.line + '): ' + haltedWithError.message,
                            metrics: Object.assign({}, metrics, { complexity: comp.label, complexityTone: comp.tone }),
                            memoryState: captureMemorySnapshot({}),
                            gameEvent: { type: 'error', message: haltedWithError.message }
                        }
                    };
                }
            },
            isDone: function () {
                return finished;
            },
            getResult: function () {
                return {
                    error: haltedWithError,
                    metrics: Object.assign({}, metrics, {
                        complexity: computeComplexity().label,
                        complexityTone: computeComplexity().tone
                    }),
                    primaryInstance: primaryInstance,
                    primaryArray: primaryArray,
                    lastSyncedArray: lastSyncedArray,
                    lastRenderedHead: lastRenderedHead,
                    bridgeCalls: bridgeCalls,
                    methodCallCounts: methodCallCounts,
                    memoryState: captureMemorySnapshot({})
                };
            }
        };
    }

    CQ.CSharpEngine = {
        tokenize: tokenize,
        parse: parse,
        createRunner: createRunner,
        MAX_EXECUTION_STEPS: MAX_EXECUTION_STEPS
    };
})(window.CodeQuest);
