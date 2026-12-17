/* ==========================================================================
   CodeQuest: C# Data Structures Edition (V2.5 — Record-and-Tween Engine)
   Client-Side C# Lexer, Recursive-Descent Parser, Step Interpreter,
   Dynamic Runtime Type Introspection, and VisuAlgo Animation Frame Recorder
   Zero external dependencies — runs 100% offline over file://
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var MAX_EXECUTION_STEPS = 500;
    var MAX_RECURSION_DEPTH = 64;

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

        function peek(offset) { return source[i + (offset || 0)]; }
        function advance() {
            var ch = source[i++];
            if (ch === '\n') { line++; col = 1; } else { col++; }
            return ch;
        }

        while (i < len) {
            var ch = peek();
            if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { advance(); continue; }
            if (ch === '/' && peek(1) === '/') { while (i < len && peek() !== '\n') advance(); continue; }
            if (ch === '/' && peek(1) === '*') {
                var startLine = line;
                advance(); advance();
                var closed = false;
                while (i < len) {
                    if (peek() === '*' && peek(1) === '/') { advance(); advance(); closed = true; break; }
                    advance();
                }
                if (!closed) throw new CSharpError('CompileError', 'Unterminated multi-line comment /* ... */', startLine);
                continue;
            }

            var tokLine = line;
            var tokCol = col;

            if (ch === '"') {
                advance();
                var str = '';
                var terminated = false;
                while (i < len) {
                    var c = advance();
                    if (c === '"') { terminated = true; break; }
                    if (c === '\n') throw new CSharpError('CompileError', 'Unterminated string literal', tokLine);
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
                if (!terminated) throw new CSharpError('CompileError', 'Unterminated string literal', tokLine);
                tokens.push({ type: 'STRING', value: str, line: tokLine, col: tokCol });
                continue;
            }

            if (ch === "'") {
                advance();
                var chVal = peek() === '\\' ? (advance(), advance()) : advance();
                if (peek() !== "'") throw new CSharpError('CompileError', 'Invalid character literal', tokLine);
                advance();
                tokens.push({ type: 'STRING', value: chVal, line: tokLine, col: tokCol });
                continue;
            }

            if (ch >= '0' && ch <= '9') {
                var numStr = '';
                while (i < len && ((peek() >= '0' && peek() <= '9') || peek() === '.')) numStr += advance();
                tokens.push({ type: 'NUMBER', value: Number(numStr), line: tokLine, col: tokCol });
                continue;
            }

            if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
                var ident = '';
                while (i < len && (
                    (peek() >= 'a' && peek() <= 'z') ||
                    (peek() >= 'A' && peek() <= 'Z') ||
                    (peek() >= '0' && peek() <= '9') ||
                    peek() === '_'
                )) ident += advance();
                tokens.push({ type: KEYWORDS.has(ident) ? 'KEYWORD' : 'IDENT', value: ident, line: tokLine, col: tokCol });
                continue;
            }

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
        function peek(offset) { var idx = pos + (offset || 0); return idx < tokens.length ? tokens[idx] : tokens[tokens.length - 1]; }
        function advance() { return tokens[pos++]; }
        function is(type, value) { var t = peek(); return t.type === type && (value === undefined || t.value === value); }
        function match(type, value) { return is(type, value) ? advance() : null; }
        function expect(type, value, msg) {
            var t = peek();
            if (t.type === type && (value === undefined || t.value === value)) return advance();
            var exp = value !== undefined ? '"' + value + '"' : type;
            throw new CSharpError('CompileError', msg || ('Expected ' + exp + ' but found "' + (t.value || 'end of file') + '"'), t.line);
        }

        function parseProgram() {
            var classes = [];
            while (!is('EOF')) {
                if (is('KEYWORD', 'using')) {
                    expect('KEYWORD', 'using'); parseQualifiedName(); expect('PUNCT', ';', 'Missing ";" after using directive');
                } else if (is('KEYWORD', 'namespace')) {
                    advance(); parseQualifiedName(); expect('PUNCT', '{');
                    while (!is('PUNCT', '}') && !is('EOF')) classes.push(parseClass());
                    expect('PUNCT', '}');
                } else {
                    classes.push(parseClass());
                }
            }
            return { type: 'Program', classes: classes };
        }

        function parseQualifiedName() {
            var parts = [expect('IDENT').value];
            while (match('PUNCT', '.')) parts.push(expect('IDENT').value);
            return parts.join('.');
        }

        function parseModifiers() {
            var mods = [];
            while (peek().type === 'KEYWORD' && MODIFIERS.has(peek().value)) mods.push(advance().value);
            return mods;
        }

        function parseType() {
            var t = peek();
            var baseName;
            if (t.type === 'KEYWORD' && BUILTIN_TYPES.has(t.value)) baseName = advance().value;
            else if (t.type === 'IDENT') baseName = advance().value;
            else throw new CSharpError('CompileError', 'Expected type name, found "' + t.value + '"', t.line);
            var isArray = false;
            if (is('PUNCT', '[') && peek(1).type === 'PUNCT' && peek(1).value === ']') {
                advance(); advance(); isArray = true;
            }
            return { name: baseName, isArray: isArray };
        }

        function parseClass() {
            var mods = parseModifiers();
            var kw = expect('KEYWORD', 'class', 'Expected "class" declaration');
            var nameTok = expect('IDENT', undefined, 'Expected class name');
            expect('PUNCT', '{', 'Expected "{" to open class ' + nameTok.value);

            var fields = [], constructors = [], methods = [];
            while (!is('PUNCT', '}') && !is('EOF')) {
                var memberMods = parseModifiers();
                var startTok = peek();

                if (startTok.type === 'IDENT' && startTok.value === nameTok.value && peek(1).type === 'PUNCT' && peek(1).value === '(') {
                    advance();
                    constructors.push({ type: 'Constructor', modifiers: memberMods, params: parseParamList(), body: parseBlock(), line: startTok.line });
                    continue;
                }

                var memberType = parseType();
                var memberName = expect('IDENT', undefined, 'Expected field or method name');

                if (is('PUNCT', '(')) {
                    methods.push({
                        type: 'Method', modifiers: memberMods, isStatic: memberMods.indexOf('static') !== -1,
                        returnType: memberType, name: memberName.value, params: parseParamList(), body: parseBlock(), line: memberName.line
                    });
                } else {
                    var initExpr = match('PUNCT', '=') ? parseExpression() : null;
                    expect('PUNCT', ';', 'Missing ";" after field "' + memberName.value + '"');
                    fields.push({
                        type: 'Field', modifiers: memberMods, isStatic: memberMods.indexOf('static') !== -1,
                        fieldType: memberType, name: memberName.value, init: initExpr, line: memberName.line
                    });
                }
            }
            expect('PUNCT', '}', 'Expected "}" to close class ' + nameTok.value);
            return { type: 'ClassDecl', modifiers: mods, name: nameTok.value, fields: fields, constructors: constructors, methods: methods, line: kw.line };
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
            while (!is('PUNCT', '}') && !is('EOF')) stmts.push(parseStatement());
            expect('PUNCT', '}', 'Missing closing brace "}"');
            return { type: 'Block', statements: stmts, line: openTok.line };
        }

        function isVarDeclStart() {
            var t0 = peek(0), t1 = peek(1), t2 = peek(2), t3 = peek(3);
            if (t0.type === 'KEYWORD' && BUILTIN_TYPES.has(t0.value) && t0.value !== 'void') return true;
            if (t0.type === 'IDENT') {
                if (t1.type === 'IDENT') return true;
                if (t1.type === 'PUNCT' && t1.value === '[' && t2.type === 'PUNCT' && t2.value === ']' && t3.type === 'IDENT') return true;
            }
            return false;
        }

        function parseVarDecl(consumeSemicolon) {
            var startLine = peek().line;
            var varType = parseType();
            var declarators = [];
            do {
                var nameTok = expect('IDENT', undefined, 'Expected variable name');
                var init = match('PUNCT', '=') ? parseExpression() : null;
                declarators.push({ name: nameTok.value, init: init, line: nameTok.line });
            } while (match('PUNCT', ','));
            if (consumeSemicolon) expect('PUNCT', ';', 'Missing ";" after variable declaration');
            return { type: 'VarDecl', varType: varType, declarators: declarators, line: startLine };
        }

        function parseStatement() {
            var t = peek();
            if (is('PUNCT', '{')) return parseBlock();
            if (is('PUNCT', ';')) { advance(); return { type: 'EmptyStmt', line: t.line }; }
            if (is('KEYWORD', 'if')) return parseIf();
            if (is('KEYWORD', 'while')) return parseWhile();
            if (is('KEYWORD', 'do')) return parseDoWhile();
            if (is('KEYWORD', 'for')) return parseFor();
            if (is('KEYWORD', 'return')) return parseReturn();
            if (is('KEYWORD', 'break')) { advance(); expect('PUNCT', ';'); return { type: 'BreakStmt', line: t.line }; }
            if (is('KEYWORD', 'continue')) { advance(); expect('PUNCT', ';'); return { type: 'ContinueStmt', line: t.line }; }
            if (isVarDeclStart()) return parseVarDecl(true);
            var expr = parseExpression();
            expect('PUNCT', ';', 'Missing ";" at end of statement');
            return { type: 'ExprStmt', expr: expr, line: t.line };
        }

        function parseIf() {
            var kw = expect('KEYWORD', 'if');
            expect('PUNCT', '('); var cond = parseExpression(); expect('PUNCT', ')');
            var thenBranch = parseStatement();
            var elseBranch = match('KEYWORD', 'else') ? parseStatement() : null;
            return { type: 'IfStmt', cond: cond, thenBranch: thenBranch, elseBranch: elseBranch, line: kw.line };
        }

        function parseWhile() {
            var kw = expect('KEYWORD', 'while');
            expect('PUNCT', '('); var cond = parseExpression(); expect('PUNCT', ')');
            return { type: 'WhileStmt', cond: cond, body: parseStatement(), line: kw.line };
        }

        function parseDoWhile() {
            var kw = expect('KEYWORD', 'do');
            var body = parseStatement();
            expect('KEYWORD', 'while'); expect('PUNCT', '('); var cond = parseExpression(); expect('PUNCT', ')'); expect('PUNCT', ';');
            return { type: 'DoWhileStmt', body: body, cond: cond, line: kw.line };
        }

        function parseFor() {
            var kw = expect('KEYWORD', 'for');
            expect('PUNCT', '(');
            var init = null;
            if (!is('PUNCT', ';')) init = isVarDeclStart() ? parseVarDecl(false) : { type: 'ExprStmt', expr: parseExpression(), line: peek().line };
            expect('PUNCT', ';');
            var cond = !is('PUNCT', ';') ? parseExpression() : null;
            expect('PUNCT', ';');
            var update = !is('PUNCT', ')') ? parseExpression() : null;
            expect('PUNCT', ')');
            return { type: 'ForStmt', init: init, cond: cond, update: update, body: parseStatement(), line: kw.line };
        }

        function parseReturn() {
            var kw = expect('KEYWORD', 'return');
            var value = !is('PUNCT', ';') ? parseExpression() : null;
            expect('PUNCT', ';', 'Missing ";" after return statement');
            return { type: 'ReturnStmt', value: value, line: kw.line };
        }

        function parseExpression() { return parseAssignment(); }

        function parseAssignment() {
            var left = parseTernary();
            var t = peek();
            if ((t.type === 'PUNCT' && t.value === '=') || (t.type === 'OP' && (t.value === '+=' || t.value === '-=' || t.value === '*=' || t.value === '/='))) {
                var op = advance().value;
                return { type: 'AssignExpr', op: op, left: left, right: parseAssignment(), line: t.line };
            }
            return left;
        }

        function parseTernary() {
            var cond = parseLogicalOr();
            if (match('PUNCT', '?')) {
                var thenExpr = parseExpression(); expect('PUNCT', ':');
                return { type: 'TernaryExpr', cond: cond, thenExpr: thenExpr, elseExpr: parseTernary(), line: cond.line };
            }
            return cond;
        }

        function parseLogicalOr() {
            var left = parseLogicalAnd();
            while (is('OP', '||')) { var op = advance(); left = { type: 'BinaryExpr', op: '||', left: left, right: parseLogicalAnd(), line: op.line }; }
            return left;
        }

        function parseLogicalAnd() {
            var left = parseEquality();
            while (is('OP', '&&')) { var op = advance(); left = { type: 'BinaryExpr', op: '&&', left: left, right: parseEquality(), line: op.line }; }
            return left;
        }

        function parseEquality() {
            var left = parseRelational();
            while (is('OP', '==') || is('OP', '!=')) { var op = advance(); left = { type: 'BinaryExpr', op: op.value, left: left, right: parseRelational(), line: op.line }; }
            return left;
        }

        function parseRelational() {
            var left = parseAdditive();
            while (is('PUNCT', '<') || is('PUNCT', '>') || is('OP', '<=') || is('OP', '>=')) {
                var op = advance(); left = { type: 'BinaryExpr', op: op.value, left: left, right: parseAdditive(), line: op.line };
            }
            return left;
        }

        function parseAdditive() {
            var left = parseMultiplicative();
            while (is('PUNCT', '+') || is('PUNCT', '-')) { var op = advance(); left = { type: 'BinaryExpr', op: op.value, left: left, right: parseMultiplicative(), line: op.line }; }
            return left;
        }

        function parseMultiplicative() {
            var left = parseUnary();
            while (is('PUNCT', '*') || is('PUNCT', '/') || is('PUNCT', '%')) { var op = advance(); left = { type: 'BinaryExpr', op: op.value, left: left, right: parseUnary(), line: op.line }; }
            return left;
        }

        function parseUnary() {
            var t = peek();
            if ((t.type === 'PUNCT' && (t.value === '!' || t.value === '-' || t.value === '+')) || (t.type === 'OP' && (t.value === '++' || t.value === '--'))) {
                advance(); return { type: 'UnaryExpr', op: t.value, prefix: true, arg: parseUnary(), line: t.line };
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
                    if (!is('PUNCT', ')')) { do { args.push(parseExpression()); } while (match('PUNCT', ',')); }
                    expect('PUNCT', ')');
                    expr = { type: 'CallExpr', callee: expr, args: args, line: callLine };
                } else if (is('OP', '++') || is('OP', '--')) {
                    var op = advance();
                    expr = { type: 'UnaryExpr', op: op.value, prefix: false, arg: expr, line: op.line };
                } else break;
            }
            return expr;
        }

        function parsePrimary() {
            var t = peek();
            if (t.type === 'NUMBER' || t.type === 'STRING') { advance(); return { type: 'Literal', value: t.value, line: t.line }; }
            if (t.type === 'KEYWORD' && t.value === 'true') { advance(); return { type: 'Literal', value: true, line: t.line }; }
            if (t.type === 'KEYWORD' && t.value === 'false') { advance(); return { type: 'Literal', value: false, line: t.line }; }
            if (t.type === 'KEYWORD' && t.value === 'null') { advance(); return { type: 'Literal', value: null, line: t.line }; }
            if (t.type === 'KEYWORD' && t.value === 'this') { advance(); return { type: 'ThisExpr', line: t.line }; }
            if (t.type === 'KEYWORD' && t.value === 'new') return parseNewExpr();
            if (match('PUNCT', '(')) { var inner = parseExpression(); expect('PUNCT', ')'); return inner; }
            if (is('PUNCT', '{')) return { type: 'NewArrayExpr', elemType: 'object', sizeExpr: null, elements: parseArrayInitElements(), line: t.line };
            if (t.type === 'IDENT') { advance(); return { type: 'Identifier', name: t.value, line: t.line }; }
            throw new CSharpError('CompileError', 'Unexpected token "' + (t.value || t.type) + '" in expression', t.line);
        }

        function parseNewExpr() {
            var kw = expect('KEYWORD', 'new');
            var t = peek();
            var typeName;
            if (t.type === 'KEYWORD' && BUILTIN_TYPES.has(t.value)) typeName = advance().value;
            else if (t.type === 'IDENT') typeName = advance().value;
            else throw new CSharpError('CompileError', 'Expected type name after "new"', t.line);

            if (match('PUNCT', '[')) {
                var sizeExpr = !is('PUNCT', ']') ? parseExpression() : null;
                expect('PUNCT', ']');
                var initElems = is('PUNCT', '{') ? parseArrayInitElements() : null;
                return { type: 'NewArrayExpr', elemType: typeName, sizeExpr: sizeExpr, elements: initElems, line: kw.line };
            }

            expect('PUNCT', '(', 'Expected "(" for constructor call on ' + typeName);
            var args = [];
            if (!is('PUNCT', ')')) { do { args.push(parseExpression()); } while (match('PUNCT', ',')); }
            expect('PUNCT', ')');
            return { type: 'NewObjectExpr', className: typeName, args: args, line: kw.line };
        }

        function parseArrayInitElements() {
            expect('PUNCT', '{');
            var elems = [];
            if (!is('PUNCT', '}')) {
                do { if (is('PUNCT', '}')) break; elems.push(parseExpression()); } while (match('PUNCT', ','));
            }
            expect('PUNCT', '}');
            return elems;
        }

        return parseProgram();
    }

    /* ======================================================================
       3. INTERPRETER & VISU-ALGO ANIMATION FRAME RECORDER
       ====================================================================== */
    function defaultValueForType(typeObj) {
        if (!typeObj || typeObj.isArray) return null;
        if (typeObj.name === 'int' || typeObj.name === 'double' || typeObj.name === 'float' || typeObj.name === 'long') return 0;
        if (typeObj.name === 'bool') return false;
        return null;
    }

    function getNodeDataField(node) { return CQ.detectNodeDataField ? CQ.detectNodeDataField(node) : 'Item'; }
    function getNodeNextField(node) { return CQ.detectNodeNextField ? CQ.detectNodeNextField(node) : 'Next'; }

    function formatValueShort(val) {
        if (val === null || val === undefined) return 'null';
        if (typeof val === 'string') return '"' + val + '"';
        if (typeof val === 'number' || typeof val === 'boolean') return String(val);
        if (val.__type === 'array') return val.elemType + '[' + val.elements.length + ']';
        if (val.__type === 'instance') {
            var df = getNodeDataField(val);
            if (val.fields && val.fields[df] !== undefined && typeof val.fields[df] !== 'object') {
                return val.className + '("' + val.fields[df] + '")';
            }
            return val.className + '@' + val.__addr;
        }
        return String(val);
    }

    function createRunner(source, moduleId) {
        var ast = null;
        try {
            ast = parse(tokenize(source));
        } catch (err) {
            return {
                compileError: err instanceof CSharpError ? err : new CSharpError('CompileError', err.message, 1),
                isDone: function () { return true; }
            };
        }

        var classMap = {};
        var nodeClassNames = new Set();
        var containerClassNames = new Set();

        for (var c = 0; c < ast.classes.length; c++) {
            var cls = ast.classes[c];
            classMap[cls.name] = cls;
            var hasNextField = cls.fields.some(function (f) {
                return f.name === 'Next' || f.name === 'next' || (f.fieldType && f.fieldType.name === cls.name);
            });
            if (hasNextField || /Node$/i.test(cls.name)) {
                nodeClassNames.add(cls.name);
            } else if (cls.name !== 'Program') {
                var hasContainerField = cls.fields.some(function (f) {
                    var fn = f.name.toLowerCase();
                    return fn === 'head' || fn === 'tail' || fn === 'top' || fn === 'items' || (f.fieldType && f.fieldType.isArray);
                });
                if (hasContainerField) containerClassNames.add(cls.name);
            }
        }

        var mainClass = classMap.Program || null;
        var mainMethod = mainClass ? (mainClass.methods.find(function (m) { return m.name === 'Main'; }) || null) : null;
        if (!mainMethod) {
            for (var cname in classMap) {
                var found = classMap[cname].methods.find(function (m) { return m.name === 'Main'; });
                if (found) { mainClass = classMap[cname]; mainMethod = found; break; }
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
        var allNodes = [];
        var primaryInstance = null;
        var primaryArray = null;
        var lastSyncedArray = null;
        var lastRenderedHead = null;
        var lastSyncedTarget = null;
        var detectedStructure = null;
        var lastPoppedNode = null;
        var lastDequeuedNode = null;
        var isSearchMod = (moduleId === 'linearsearch' || moduleId === 'binarysearch');
        var searchPhaseStarted = false;
        var dimmedIndices = new Set();
        var dimmedAddrs = new Set();
        var foundIndex = null;
        var foundAddr = null;
        var foundReport = null;
        var lastReadIndex = null;
        var lastReadNodeAddr = null;
        var vacatedSlots = new Set();        // Array indices vacated during right-shift
        var floatingNodeAddrs = new Set();   // Newly allocated linked nodes floating below chain until aligned
        var floatingAnchors = {};            // addr -> anchorAddr (e.g. current node) for positioning below chain
        var pendingCompareInfo = null;       // Rich comparison caption captured inside while/if condition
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
            stepsExecuted: 0,
            searchReads: 0,
            binaryMidJumps: 0,
            usedRecursion: false,
            maxRecursionDepth: 0
        };

        var callStack = [];

        function nextNodeAddr() {
            if (heapAllocIndex < HEAP_ADDR_POOL.length) return formatHex(HEAP_ADDR_POOL[heapAllocIndex++]);
            var addr = 0x1100 + (heapAllocIndex - HEAP_ADDR_POOL.length) * 0x24;
            heapAllocIndex++;
            return formatHex(addr);
        }

        function isNodeClass(className) { return nodeClassNames.has(className); }
        function isContainerClass(className) { return containerClassNames.has(className); }
        function isNodeInstance(val) { return !!(val && val.__type === 'instance' && isNodeClass(val.className)); }

        function unwrapContainerToTarget(val) {
            if (!val || val.__type !== 'instance' || !val.fields) return val;
            if (isNodeInstance(val)) return val;
            if (val.fields.Items && val.fields.Items.__type === 'array') return val.fields.Items;
            if (val.fields.items && val.fields.items.__type === 'array') return val.fields.items;
            if (val.fields.Head && isNodeInstance(val.fields.Head)) return val.fields.Head;
            if (val.fields.head && isNodeInstance(val.fields.head)) return val.fields.head;
            if (val.fields.top && isNodeInstance(val.fields.top)) return val.fields.top;
            if (val.fields.Top && isNodeInstance(val.fields.Top)) return val.fields.Top;
            var keys = Object.keys(val.fields);
            for (var i = 0; i < keys.length; i++) {
                var fv = val.fields[keys[i]];
                if (fv && (fv.__type === 'array' || isNodeInstance(fv))) return fv;
            }
            return val;
        }

        function getCurrentFrame() { return callStack.length > 0 ? callStack[callStack.length - 1] : null; }
        function pushScope() { var f = getCurrentFrame(); if (f) f.scopes.push({}); }
        function popScope() { var f = getCurrentFrame(); if (f && f.scopes.length > 1) f.scopes.pop(); }
        function declareVar(name, val) { var f = getCurrentFrame(); f.scopes[f.scopes.length - 1][name] = val; }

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

        function resolveActiveStructureKind() {
            if (detectedStructure) return detectedStructure;
            if (lastSyncedArray || primaryArray) return 'array';
            if (moduleId === 'stacks') return 'stack';
            if (moduleId === 'queues') return 'queue';
            if (allNodes.length > 0) return 'linkedlist';
            return (moduleId === 'arrays' || isSearchMod) ? 'array' : 'linkedlist';
        }

        function computeComplexity() {
            var structKind = resolveActiveStructureKind();
            if (moduleId === 'binarysearch') {
                if (structKind === 'linkedlist') {
                    if (metrics.pointerHops > 0 || metrics.totalOps > 0) return { label: 'O(N)', tone: 'on' };
                    return { label: 'O(?)', tone: 'neutral' };
                }
                if (metrics.binaryMidJumps > 0 || metrics.usedRecursion) return { label: 'O(log N)', tone: 'o1' };
                if (metrics.loopIterations > 0 || metrics.totalOps > 0) return { label: 'O(N)', tone: 'on' };
                return { label: 'O(?)', tone: 'neutral' };
            }
            if (moduleId === 'linearsearch') {
                if (metrics.totalOps > 0 || metrics.loopIterations > 0 || metrics.pointerHops > 0) return { label: 'O(N)', tone: 'on' };
                return { label: 'O(?)', tone: 'neutral' };
            }
            if (metrics.arrayShifts > 0) return { label: 'O(N)', tone: 'on' };
            if (metrics.pointerHops > 0 && metrics.pointerRewires > 0) return { label: 'O(N) / O(1)', tone: 'mixed' };
            if (metrics.pointerHops > 0 || metrics.loopIterations > 0) return { label: 'O(N)', tone: 'on' };
            if (metrics.pointerRewires > 0 || metrics.totalOps > 0) return { label: 'O(1)', tone: 'o1' };
            if (structKind === 'array' && metrics.allocations > 0) return { label: 'O(1)', tone: 'o1' };
            return { label: 'O(?)', tone: 'neutral' };
        }

        function buildEfficiencyTakeaway() {
            var structKind = resolveActiveStructureKind();
            if (moduleId === 'linearsearch') {
                if (structKind === 'linkedlist') {
                    return 'Linear Search (Linked List): Checked nodes sequentially via Next pointers (' +
                        metrics.pointerHops + ' hop(s), ' + metrics.comparisons + ' comparison(s)) → O(N) time, O(1) space.';
                }
                return 'Linear Search (Array): Scanned elements sequentially (' +
                    metrics.searchReads + ' read(s), ' + metrics.comparisons + ' comparison(s)) → O(N) time, O(1) space.';
            }
            if (moduleId === 'binarysearch') {
                if (structKind === 'linkedlist') {
                    return 'Binary Search (Linked List): Finding the middle node with slow/fast pointers cost ' +
                        metrics.pointerHops + ' traversal hop(s) — losing O(log N) speed and degrading to O(N) time!';
                }
                if (metrics.usedRecursion) {
                    return 'Recursive Binary Search (Array): O(1) index jumps halved the vault in ' +
                        metrics.binaryMidJumps + ' check(s) → O(log N) time, O(log N) call stack (peak depth ' + metrics.maxRecursionDepth + ').';
                }
                return 'Iterative Binary Search (Array): O(1) random access halved the search space in ' +
                    metrics.binaryMidJumps + ' mid jump(s) → true O(log N) time, O(1) extra space!';
            }
            if (structKind === 'array') {
                if (metrics.arrayShifts > 0) {
                    return 'Contiguous Array: ' + metrics.arrayShifts + ' element shift(s) kept memory packed → O(N) insertion, O(1) index access.';
                }
                return 'Contiguous Array: Direct index access ran in O(1), with 0 element shifts performed.';
            }
            if (structKind === 'stack') {
                return metrics.loopIterations === 0
                    ? 'LIFO Linked Stack: Push & Pop only rewired the top pointer (' + metrics.pointerRewires + ' rewires, 0 loops) → strict O(1) time.'
                    : 'Stack used ' + metrics.loopIterations + ' loop iteration(s) → O(N). Update only top for O(1)!';
            }
            if (structKind === 'queue') {
                return metrics.loopIterations === 0
                    ? 'FIFO Linked Queue: Dedicated head & tail pointers avoided traversal (' + metrics.pointerRewires + ' rewires, 0 loops) → strict O(1) time.'
                    : 'Queue traversed with ' + metrics.loopIterations + ' loop iteration(s) → O(N). Maintain tail for O(1)!';
            }
            if (moduleId === 'arrays') {
                return 'Dynamic Swap Detected (Linked List)! Zero array shifts—traded O(1) direct indexing for O(N) pointer traversal (' +
                    metrics.pointerHops + ' hop(s)) and O(1) pointer splice (' + metrics.pointerRewires + ' rewire(s)).';
            }
            return 'Linked Pointer Chain: ' + metrics.pointerHops + ' traversal hop(s) (O(N) search) + ' +
                metrics.pointerRewires + ' pointer rewire(s) (O(1) splice, 0 shifts).';
        }

        function extractFrameVar(frame, names) {
            if (!frame) return undefined;
            for (var s = frame.scopes.length - 1; s >= 0; s--) {
                var sc = frame.scopes[s];
                for (var i = 0; i < names.length; i++) {
                    if (Object.prototype.hasOwnProperty.call(sc, names[i])) return sc[names[i]];
                }
            }
            return undefined;
        }

        function extractBinaryBounds() {
            if (moduleId !== 'binarysearch') return null;
            for (var fi = callStack.length - 1; fi >= 0; fi--) {
                var fr = callStack[fi];
                var l = extractFrameVar(fr, ['left', 'low', 'l']);
                var r = extractFrameVar(fr, ['right', 'high', 'r']);
                var m = extractFrameVar(fr, ['mid', 'm', 'middle']);
                if (typeof l === 'number' && typeof r === 'number') {
                    return { left: l, right: r, mid: typeof m === 'number' ? m : null };
                }
            }
            return null;
        }

        function extractCallStackSnapshot() {
            var out = [];
            for (var i = 1; i < callStack.length; i++) {
                var fr = callStack[i];
                if (!fr || !fr.methodName || fr.methodName.indexOf('.') !== -1) continue;
                var l = extractFrameVar(fr, ['left', 'low']);
                var r = extractFrameVar(fr, ['right', 'high']);
                var m = extractFrameVar(fr, ['mid', 'middle']);
                var st = extractFrameVar(fr, ['start']);
                var en = extractFrameVar(fr, ['end']);
                var label = fr.methodName + '(';
                if (typeof l === 'number' && typeof r === 'number') {
                    label += 'L=' + l + ', R=' + r + ')';
                    if (typeof m === 'number') label += ' → mid=' + m;
                } else if (st !== undefined) {
                    label += 'start=' + formatValueShort(st) + ', end=' + formatValueShort(en) + ')';
                    if (isNodeInstance(m)) label += ' → mid=' + formatValueShort(m);
                } else {
                    label += ')';
                }
                out.push({
                    depth: out.length + 1,
                    method: fr.methodName,
                    label: label,
                    left: typeof l === 'number' ? l : null,
                    right: typeof r === 'number' ? r : null,
                    mid: typeof m === 'number' ? m : (isNodeInstance(m) ? m.fields[getNodeDataField(m)] : null),
                    isTop: i === callStack.length - 1
                });
            }
            return out;
        }

        function collectActiveLocals() {
            var frame = getCurrentFrame();
            var out = {};
            if (!frame) return out;
            for (var s = 0; s < frame.scopes.length; s++) {
                var sc = frame.scopes[s];
                for (var k in sc) {
                    if (Object.prototype.hasOwnProperty.call(sc, k)) out[k] = formatValueShort(sc[k]);
                }
            }
            return out;
        }

        function findCurrentCursorAddr() {
            var frame = getCurrentFrame();
            if (!frame) return null;
            for (var s = frame.scopes.length - 1; s >= 0; s--) {
                var sc = frame.scopes[s];
                if (sc.current && isNodeInstance(sc.current)) return sc.current.__addr;
                if (sc.cur && isNodeInstance(sc.cur)) return sc.cur.__addr;
                if (sc.curr && isNodeInstance(sc.curr)) return sc.curr.__addr;
            }
            return null;
        }

        function collectLocalPointerLabels() {
            var labelsByAddr = {};
            function addLabel(addr, label) {
                if (!addr) return;
                if (!labelsByAddr[addr]) labelsByAddr[addr] = [];
                if (labelsByAddr[addr].indexOf(label) === -1) labelsByAddr[addr].push(label);
            }
            if (primaryInstance && primaryInstance.fields) {
                var f = primaryInstance.fields;
                if (f.Head && f.Head.__addr) addLabel(f.Head.__addr, 'Head');
                if (f.head && f.head.__addr) addLabel(f.head.__addr, 'Head');
                if (f.tail && f.tail.__addr) addLabel(f.tail.__addr, 'Tail');
                if (f.Tail && f.Tail.__addr) addLabel(f.Tail.__addr, 'Tail');
                if (f.top && f.top.__addr) addLabel(f.top.__addr, 'Top');
                if (f.Top && f.Top.__addr) addLabel(f.Top.__addr, 'Top');
            }
            if (lastRenderedHead && lastRenderedHead.__addr) addLabel(lastRenderedHead.__addr, 'Head');
            for (var fi = 0; fi < callStack.length; fi++) {
                var frame = callStack[fi];
                for (var s = 0; s < frame.scopes.length; s++) {
                    var sc = frame.scopes[s];
                    for (var k in sc) {
                        var v = sc[k];
                        if (isNodeInstance(v)) addLabel(v.__addr, k);
                    }
                }
            }
            return labelsByAddr;
        }

        function findBestHeadNode() {
            if (lastRenderedHead && isNodeInstance(lastRenderedHead)) return lastRenderedHead;
            if (primaryInstance && primaryInstance.fields) {
                var f = primaryInstance.fields;
                if (f.Head && isNodeInstance(f.Head)) return f.Head;
                if (f.head && isNodeInstance(f.head)) return f.head;
                if (f.top && isNodeInstance(f.top)) return f.top;
                if (f.Top && isNodeInstance(f.Top)) return f.Top;
            }
            if (callStack.length > 0) {
                var mainFrame = callStack[0];
                var preferredNames = ['head', 'Head', 'root', 'first', 'top', 'Top'];
                for (var p = 0; p < preferredNames.length; p++) {
                    var pn = preferredNames[p];
                    for (var s = 0; s < mainFrame.scopes.length; s++) {
                        if (isNodeInstance(mainFrame.scopes[s][pn])) return mainFrame.scopes[s][pn];
                    }
                }
                for (var s2 = 0; s2 < mainFrame.scopes.length; s2++) {
                    var sc = mainFrame.scopes[s2];
                    for (var k in sc) { if (isNodeInstance(sc[k])) return sc[k]; }
                }
            }
            return allNodes.length > 0 ? allNodes[0] : null;
        }

        function captureMemorySnapshot(highlight) {
            highlight = highlight || {};
            var locals = collectActiveLocals();
            var structKind = resolveActiveStructureKind();
            var csFrames = (metrics.usedRecursion || callStack.length > 2) ? extractCallStackSnapshot() : [];

            if (structKind === 'array') {
                var arr = lastSyncedArray || primaryArray;
                var bounds = extractBinaryBounds();
                var discarded = [];
                var sizeVal = (primaryInstance && primaryInstance.fields && typeof primaryInstance.fields.Size === 'number')
                    ? primaryInstance.fields.Size
                    : (arr ? arr.elements.filter(function (x) { return x !== null; }).length : 4);
                if (!arr) {
                    return {
                        kind: 'array', label: 'InventoryArray.Items', capacity: 6, size: sizeVal, baseAddr: 0x00A1,
                        slots: [0, 1, 2, 3, 4, 5].map(function (idx) {
                            return { index: idx, addr: formatHex(0x00A1 + idx * 4), value: null, state: 'empty', vacated: false };
                        }),
                        vacatedIndices: [],
                        binaryBounds: bounds,
                        discardedIndices: [],
                        dimmedIndices: [],
                        foundIndex: foundIndex,
                        callStackFrames: csFrames,
                        activeVars: locals
                    };
                }
                var slots = arr.elements.map(function (val, idx) {
                    var isVacated = vacatedSlots.has(idx);
                    var isDiscarded = !!(bounds && (idx < bounds.left || idx > bounds.right));
                    if (isDiscarded) discarded.push(idx);
                    var isDimmed = dimmedIndices.has(idx);
                    var isFound = (foundIndex === idx);
                    var state = isFound ? 'found'
                        : isDiscarded ? 'discarded'
                        : isVacated ? 'vacated'
                        : isDimmed ? 'dimmed'
                        : (val === null ? 'empty' : 'idle');
                    if (!isFound && highlight.writeIndex === idx) state = highlight.isShift ? 'shifted' : 'written';
                    else if (!isFound && highlight.readIndex === idx) state = 'read';
                    else if (!isFound && bounds && bounds.mid === idx && highlight.kind === 'bs_mid') state = 'mid';
                    return {
                        index: idx,
                        addr: formatHex(arr.baseAddr + idx * 4),
                        value: val,
                        state: state,
                        vacated: isVacated,
                        discarded: isDiscarded,
                        dimmed: isDimmed,
                        found: isFound
                    };
                });
                return {
                    kind: 'array',
                    label: isSearchMod ? (moduleId === 'binarysearch' ? 'Sorted Array' : 'Search Array') : 'Contiguous Array',
                    capacity: arr.elements.length,
                    size: sizeVal,
                    baseAddr: arr.baseAddr,
                    slots: slots,
                    vacatedIndices: Array.from(vacatedSlots),
                    binaryBounds: bounds,
                    discardedIndices: discarded,
                    dimmedIndices: Array.from(dimmedIndices),
                    foundIndex: foundIndex,
                    callStackFrames: csFrames,
                    shiftArrow: highlight.shiftArrow || null,
                    activeVars: locals
                };
            }

            // LINKED STRUCTURES
            var labelsByAddr = collectLocalPointerLabels();
            var startNode = findBestHeadNode();
            var chainNodes = [];
            var visited = new Set();
            var cycleDetected = false;
            var cycleFromAddr = null;
            var cycleToAddr = null;

            // Detect active [start, end) range in Linked List Binary Search
            var curFrame = getCurrentFrame();
            var rangeStartObj = null;
            var rangeEndObj = null;
            var slowObj = extractFrameVar(curFrame, ['slow']);
            var fastObj = extractFrameVar(curFrame, ['fast']);
            for (var rfi = callStack.length - 1; rfi >= 1; rfi--) {
                var rSt = extractFrameVar(callStack[rfi], ['start']);
                var rEn = extractFrameVar(callStack[rfi], ['end']);
                if (isNodeInstance(rSt) || rEn !== undefined) {
                    rangeStartObj = isNodeInstance(rSt) ? rSt : null;
                    rangeEndObj = isNodeInstance(rEn) ? rEn : null;
                    break;
                }
            }
            var inRange = !rangeStartObj;

            var curr = startNode;
            while (curr && isNodeInstance(curr)) {
                if (visited.has(curr.__addr)) {
                    cycleDetected = true;
                    cycleToAddr = curr.__addr;
                    break;
                }
                visited.add(curr.__addr);
                if (rangeStartObj && curr.__addr === rangeStartObj.__addr) inRange = true;
                if (rangeEndObj && curr.__addr === rangeEndObj.__addr) inRange = false;

                var dataKey = getNodeDataField(curr);
                var nextKey = getNodeNextField(curr);
                var nextNode = curr.fields[nextKey] || null;
                var nextAddr = (nextNode && nextNode.__addr) ? nextNode.__addr : null;

                if (nextAddr && visited.has(nextAddr)) {
                    cycleDetected = true;
                    cycleFromAddr = curr.__addr;
                    cycleToAddr = nextAddr;
                }

                var isNodeFound = (foundAddr === curr.__addr);
                var isNodeDiscarded = !!(isSearchMod && rangeStartObj && !inRange);
                var isNodeDimmed = dimmedAddrs.has(curr.__addr);

                chainNodes.push({
                    addr: curr.__addr,
                    className: curr.className,
                    value: curr.fields[dataKey],
                    nextAddr: nextAddr,
                    badges: labelsByAddr[curr.__addr] ? labelsByAddr[curr.__addr].slice() : [],
                    floating: floatingNodeAddrs.has(curr.__addr),
                    anchorAddr: floatingAnchors[curr.__addr] || null,
                    discarded: isNodeDiscarded,
                    dimmed: isNodeDimmed,
                    found: isNodeFound,
                    highlight: isNodeFound ? 'found' : (highlight.addr === curr.__addr ? highlight.kind : (highlight.targetAddr === curr.__addr ? 'target' : null))
                });

                if (cycleDetected) break;
                curr = nextNode;
                if (chainNodes.length >= 25) { cycleDetected = true; break; }
            }

            // Detached / unlinked newly allocated nodes still alive in local variables
            var detachedNodes = [];
            var frame = getCurrentFrame();
            var seenDetached = new Set();
            if (frame) {
                for (var s = 0; s < frame.scopes.length; s++) {
                    var sc = frame.scopes[s];
                    for (var k in sc) {
                        var v = sc[k];
                        if (isNodeInstance(v) && !visited.has(v.__addr) && !seenDetached.has(v.__addr)) {
                            seenDetached.add(v.__addr);
                            var dk = getNodeDataField(v);
                            var nk = getNodeNextField(v);
                            var nn = v.fields[nk] || null;
                            detachedNodes.push({
                                addr: v.__addr,
                                className: v.className,
                                value: v.fields[dk],
                                nextAddr: nn && nn.__addr ? nn.__addr : null,
                                badges: labelsByAddr[v.__addr] ? labelsByAddr[v.__addr].slice() : [k],
                                floating: true,
                                anchorAddr: floatingAnchors[v.__addr] || findCurrentCursorAddr(),
                                highlight: highlight.addr === v.__addr ? highlight.kind : 'alloc'
                            });
                        }
                    }
                }
            }

            return {
                kind: structKind,
                nodes: chainNodes,
                detachedNodes: detachedNodes,
                cursorAddr: findCurrentCursorAddr(),
                slowAddr: isNodeInstance(slowObj) ? slowObj.__addr : null,
                fastAddr: isNodeInstance(fastObj) ? fastObj.__addr : null,
                foundAddr: foundAddr,
                callStackFrames: csFrames,
                poppedNode: lastPoppedNode,
                dequeuedNode: lastDequeuedNode,
                cycleDetected: cycleDetected,
                cycleFromAddr: cycleFromAddr,
                cycleToAddr: cycleToAddr,
                activeVars: locals
            };
        }

        function makeStep(line, kind, message, caption, highlight, tween, gameEvent, weight) {
            stepCount++;
            metrics.stepsExecuted = stepCount;
            if (stepCount > MAX_EXECUTION_STEPS) {
                throw new CSharpError(
                    'InfiniteLoopError',
                    'Execution halted after ' + MAX_EXECUTION_STEPS + ' steps! Check for an infinite loop or circular Next pointer.',
                    line
                );
            }
            var comp = computeComplexity();
            return {
                stepNumber: stepCount,
                line: line,
                kind: kind,
                message: message,
                caption: caption || message,
                weight: weight || 1.0,
                metrics: Object.assign({}, metrics, {
                    complexity: comp.label,
                    complexityTone: comp.tone,
                    structureKind: resolveActiveStructureKind(),
                    takeaway: buildEfficiencyTakeaway()
                }),
                memoryState: captureMemorySnapshot(highlight),
                tween: tween || null,
                gameEvent: gameEvent || null
            };
        }

        /* --- Generator-Based Execution --- */
        function* instantiateClass(className, argValues, line) {
            var cls = classMap[className];
            if (!cls) throw new CSharpError('RuntimeError', 'Unknown class "' + className + '"', line);

            var isNode = isNodeClass(className);
            var addr = isNode ? nextNodeAddr() : formatHex(containerAddrCounter += 0x10);
            var instance = { __type: 'instance', __addr: addr, className: className, fields: {} };

            if (isNode) {
                allNodes.push(instance);
                var isSearchSetup = isSearchMod && callStack.length <= 1;
                if (!isSearchSetup) {
                    metrics.allocations++;
                    metrics.totalOps++;
                }
                if (!detectedStructure && !primaryArray) {
                    detectedStructure = moduleId === 'stacks' ? 'stack' : (moduleId === 'queues' ? 'queue' : 'linkedlist');
                }
            }
            if (!primaryInstance && isContainerClass(className)) primaryInstance = instance;

            callStack.push({ thisObj: instance, scopes: [{}], methodName: className + '.<init>' });
            for (var i = 0; i < cls.fields.length; i++) {
                var f = cls.fields[i];
                instance.fields[f.name] = f.init ? (yield* evalExpr(f.init)) : defaultValueForType(f.fieldType);
            }
            callStack.pop();

            var ctor = cls.constructors.find(function (ct) { return ct.params.length === argValues.length; });
            if (ctor) {
                var ctorScope = {};
                for (var p = 0; p < ctor.params.length; p++) ctorScope[ctor.params[p].name] = argValues[p];
                callStack.push({ thisObj: instance, scopes: [ctorScope], methodName: className + '.ctor' });
                yield* execBlock(ctor.body, true);
                callStack.pop();
            } else if (argValues.length > 0) {
                throw new CSharpError('RuntimeError', 'No constructor on "' + className + '" takes ' + argValues.length + ' argument(s).', line);
            }

            if (isNode && !(isSearchMod && callStack.length <= 1)) {
                var dk = getNodeDataField(instance);
                var valStr = instance.fields[dk];
                var sKind = resolveActiveStructureKind();

                // In linked-list mode, newly allocated nodes float below the chain until wired!
                var anchor = findCurrentCursorAddr();
                if (sKind === 'linkedlist') {
                    floatingNodeAddrs.add(addr);
                    if (anchor) floatingAnchors[addr] = anchor;
                }

                // For Stacks/Queues, allocation happens right before Push/Enqueue wires it; keep allocation compact
                var w = (sKind === 'stack' || sKind === 'queue') ? 0.55 : 0.95;
                yield makeStep(
                    line,
                    'alloc',
                    'Allocated ' + className + '(' + formatValueShort(valStr) + ') @ ' + addr,
                    sKind === 'linkedlist'
                        ? ('Heap Alloc: Spawning ' + className + '("' + valStr + '") in heap (Next → null)')
                        : ('Allocating ' + className + '("' + valStr + '")'),
                    { addr: addr, kind: 'alloc' },
                    { type: 'node_alloc', addr: addr, value: valStr, className: className, anchorAddr: anchor },
                    { type: 'node_alloc', addr: addr, value: valStr, className: className },
                    w
                );
            }

            return instance;
        }

        function* evalExpr(node, opts) {
            if (!node) return null;
            opts = opts || {};

            switch (node.type) {
                case 'Literal': return node.value;
                case 'ThisExpr': { var fr = getCurrentFrame(); return fr ? fr.thisObj : null; }
                case 'Identifier': return lookupVar(node.name, node.line).value;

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
                        for (var ei = 0; ei < node.elements.length; ei++) elements.push(yield* evalExpr(node.elements[ei]));
                        if (node.sizeExpr && elements.length !== size) {
                            while (elements.length < size) elements.push(defaultValueForType({ name: node.elemType, isArray: false }));
                        }
                    } else {
                        for (var si = 0; si < size; si++) elements.push(defaultValueForType({ name: node.elemType, isArray: false }));
                    }
                    var arrObj = { __type: 'array', __addr: formatHex(0x00A1), baseAddr: 0x00A1, elemType: node.elemType, elements: elements };
                    if (!primaryArray) primaryArray = arrObj;
                    if (!detectedStructure) detectedStructure = 'array';
                    metrics.allocations++;
                    return arrObj;
                }

                case 'NewObjectExpr': {
                    var args = [];
                    for (var a = 0; a < node.args.length; a++) args.push(yield* evalExpr(node.args[a]));
                    return yield* instantiateClass(node.className, args, node.line);
                }

                case 'MemberExpr': {
                    var obj = yield* evalExpr(node.object);
                    if (obj === null || obj === undefined) {
                        throw new CSharpError('NullReferenceException', 'Cannot read member ".' + node.property + '" on a null reference.', node.line);
                    }
                    if (obj.__type === 'array' && node.property === 'Length') return obj.elements.length;
                    if (typeof obj === 'string' && node.property === 'Length') return obj.length;
                    if (obj.__type === 'instance') {
                        if (Object.prototype.hasOwnProperty.call(obj.fields, node.property)) return obj.fields[node.property];
                        throw new CSharpError('RuntimeError', 'Field "' + node.property + '" not found on ' + obj.className, node.line);
                    }
                    throw new CSharpError('RuntimeError', 'Cannot access ".' + node.property + '" on ' + formatValueShort(obj), node.line);
                }

                case 'IndexExpr': {
                    var targetArr = yield* evalExpr(node.object);
                    if (targetArr === null || targetArr === undefined) {
                        throw new CSharpError('NullReferenceException', 'Cannot index into a null array.', node.line);
                    }
                    if (targetArr.__type !== 'array') throw new CSharpError('RuntimeError', 'Target is not an array.', node.line);
                    var idx = yield* evalExpr(node.index);
                    if (typeof idx !== 'number' || idx < 0 || idx >= targetArr.elements.length) {
                        throw new CSharpError('IndexOutOfRangeException', 'Array index [' + idx + '] is out of bounds (Length = ' + targetArr.elements.length + ').', node.line);
                    }
                    var readVal = targetArr.elements[idx];
                    lastReadIndex = idx;
                    if (isSearchMod) {
                        metrics.searchReads++;
                        metrics.totalOps++;
                    }
                    if (!opts.suppressReadEvent) {
                        var readCap = isSearchMod
                            ? ('Scanning [' + idx + '] → ' + formatValueShort(readVal) + ' (Ops +1)')
                            : ('O(1) Index Read: Scanning slot [' + idx + '] → ' + formatValueShort(readVal));
                        yield makeStep(
                            node.line,
                            'array_read',
                            'O(1) Read: Items[' + idx + '] → ' + formatValueShort(readVal),
                            readCap,
                            { readIndex: idx },
                            { type: 'array_read', index: idx, value: readVal, opsPop: isSearchMod ? 'Ops +1' : 'O(1) Read' },
                            { type: 'array_read', index: idx, item: readVal },
                            isSearchMod ? 0.85 : 0.72
                        );
                    }
                    return readVal;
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

                    // Capture rich plain-English node/array comparison for VisuAlgo captions!
                    if (
                        (node.op === '==' || node.op === '!=' || node.op === '<' || node.op === '>') &&
                        (typeof l === 'string' || typeof l === 'number') &&
                        (typeof r === 'string' || typeof r === 'number')
                    ) {
                        if (node.left.type === 'MemberExpr') {
                            var objName = node.left.object.type === 'Identifier' ? node.left.object.name : 'node';
                            var matched = (l === r);
                            var lookedObj = node.left.object.type === 'Identifier' ? lookupVar(node.left.object.name, node.line).value : null;
                            var cmpAddr = isNodeInstance(lookedObj) ? lookedObj.__addr : findCurrentCursorAddr();
                            var dirHint = matched
                                ? 'Match found!'
                                : (node.op === '<' ? (l < r ? 'Target is larger → search right half' : 'Target is smaller → search left half')
                                : (node.op === '>' ? (l > r ? 'Target is smaller → search left half' : 'Target is larger → search right half')
                                : 'Not a match, advancing...'));
                            if (moduleId === 'linearsearch' && !matched && cmpAddr) dimmedAddrs.add(cmpAddr);
                            if (isSearchMod && matched && cmpAddr) foundAddr = cmpAddr;
                            pendingCompareInfo = {
                                addr: cmpAddr,
                                index: null,
                                matched: matched,
                                caption: 'Comparing ' + objName + '.' + node.left.property + ' (' + formatValueShort(l) + ') ' + node.op + ' ' + formatValueShort(r) + ' → ' + dirHint
                            };
                        } else if (node.left.type === 'IndexExpr' && typeof lastReadIndex === 'number') {
                            var arrMatched = (l === r);
                            var arrHint = arrMatched
                                ? 'Match found at index [' + lastReadIndex + ']!'
                                : (moduleId === 'binarysearch'
                                    ? (l < r ? (formatValueShort(l) + ' < ' + formatValueShort(r) + ' → Discard left half')
                                        : (formatValueShort(l) + ' > ' + formatValueShort(r) + ' → Discard right half'))
                                    : 'Not a match → dimming [' + lastReadIndex + ']');
                            if (moduleId === 'linearsearch' && !arrMatched) dimmedIndices.add(lastReadIndex);
                            if (isSearchMod && arrMatched) foundIndex = lastReadIndex;
                            pendingCompareInfo = {
                                addr: null,
                                index: lastReadIndex,
                                matched: arrMatched,
                                caption: 'Comparing [' + lastReadIndex + '] (' + formatValueShort(l) + ') ' + node.op + ' ' + formatValueShort(r) + ' → ' + arrHint
                            };
                        }
                    }

                    switch (node.op) {
                        case '+': return l + r;
                        case '-': return l - r;
                        case '*': return l * r;
                        case '/':
                            if (r === 0) throw new CSharpError('DivideByZeroException', 'Attempted to divide by zero.', node.line);
                            return (typeof l === 'number' && typeof r === 'number' && Number.isInteger(l) && Number.isInteger(r)) ? Math.trunc(l / r) : l / r;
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

                case 'TernaryExpr':
                    return (yield* evalExpr(node.cond)) ? (yield* evalExpr(node.thenExpr)) : (yield* evalExpr(node.elseExpr));

                case 'AssignExpr': {
                    var isArrayShiftExpr = (node.left.type === 'IndexExpr' && node.right.type === 'IndexExpr');
                    var rhsVal = yield* evalExpr(node.right, { suppressReadEvent: false });
                    var finalVal = rhsVal;
                    if (node.op !== '=') {
                        var curVal = yield* evalExpr(node.left, { suppressReadEvent: true });
                        if (node.op === '+=') finalVal = curVal + rhsVal;
                        else if (node.op === '-=') finalVal = curVal - rhsVal;
                        else if (node.op === '*=') finalVal = curVal * rhsVal;
                        else if (node.op === '/=') finalVal = curVal / rhsVal;
                    }

                    var meta = {};
                    if (isArrayShiftExpr) {
                        meta.sourceIndex = yield* evalExpr(node.right.index);
                        meta.isShift = true;
                    }
                    // Count single (.Next) AND chained (.Next.Next) pointer hops (e.g. fast = fast.Next.Next)!
                    if (node.left.type === 'Identifier' && node.right.type === 'MemberExpr') {
                        var hopCount = 0;
                        var probe = node.right;
                        while (probe && probe.type === 'MemberExpr' && (probe.property === 'Next' || probe.property === 'next')) {
                            hopCount++;
                            probe = probe.object;
                        }
                        if (hopCount > 0) {
                            meta.isPointerHop = true;
                            meta.hopCount = hopCount;
                        }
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
                        var hops = meta.hopCount || 1;
                        metrics.pointerHops += hops;
                        metrics.totalOps += hops;
                        var fromLbl = prevLocal && isNodeInstance(prevLocal) ? formatValueShort(prevLocal.fields[getNodeDataField(prevLocal)]) : 'null';
                        var toLbl = value && isNodeInstance(value) ? formatValueShort(value.fields[getNodeDataField(value)]) : 'null';
                        yield makeStep(
                            line,
                            'pointer_hop',
                            'Pointer hop: ' + lhs.name + ' moved ' + fromLbl + ' → ' + toLbl + ' (+' + hops + ' hop' + (hops > 1 ? 's' : '') + ')',
                            'Traversing: Gliding ' + lhs.name + ' from ' + fromLbl + ' → ' + toLbl + ' (Ops +' + hops + ')',
                            { addr: value && value.__addr ? value.__addr : null, kind: 'cursor' },
                            { type: 'll_hop', varName: lhs.name, fromAddr: prevLocal && prevLocal.__addr, toAddr: value && value.__addr, hops: hops },
                            { type: 'pointer_hop', varName: lhs.name, fromAddr: prevLocal && prevLocal.__addr, toAddr: value && value.__addr },
                            0.95
                        );
                    } else if (moduleId === 'binarysearch' && (lhs.name === 'left' || lhs.name === 'right' || lhs.name === 'low' || lhs.name === 'high')) {
                        var b = extractBinaryBounds();
                        if (b) {
                            yield makeStep(
                                line,
                                'bs_narrow',
                                'Narrowed bounds: ' + lhs.name + ' = ' + value + ' (L=' + b.left + ', R=' + b.right + ')',
                                'Halving search space → ' + lhs.name + ' = ' + value + ' (active range [' + b.left + '..' + b.right + '])',
                                {},
                                { type: 'bs_narrow', left: b.left, right: b.right, mid: b.mid, changed: lhs.name },
                                { type: 'bs_narrow', left: b.left, right: b.right, mid: b.mid },
                                0.95
                            );
                        }
                    } else if (moduleId === 'binarysearch' && (lhs.name === 'mid' || lhs.name === 'm') && typeof value === 'number') {
                        metrics.binaryMidJumps++;
                        var bm = extractBinaryBounds();
                        yield makeStep(
                            line,
                            'bs_mid',
                            'Binary Search mid = ' + value + ' (L=' + (bm ? bm.left : '?') + ', R=' + (bm ? bm.right : '?') + ')',
                            'O(1) Mid Jump: L=' + (bm ? bm.left : '?') + ', R=' + (bm ? bm.right : '?') + ' → Gliding M to [' + value + ']',
                            { kind: 'bs_mid' },
                            { type: 'bs_mid', left: bm ? bm.left : 0, right: bm ? bm.right : 0, mid: value },
                            { type: 'bs_mid', left: bm ? bm.left : 0, right: bm ? bm.right : 0, mid: value },
                            1.0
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
                    throw new CSharpError('NullReferenceException', 'Cannot assign to ".' + lhs.property + '" on a null reference.', line);
                }
                if (obj.__type !== 'instance') throw new CSharpError('RuntimeError', 'Cannot assign property ".' + lhs.property + '" on non-object.', line);
                yield* writeObjectField(obj, lhs.property, value, line);
                return;
            }

            if (lhs.type === 'IndexExpr') {
                var arr = yield* evalExpr(lhs.object);
                if (arr === null || arr === undefined) throw new CSharpError('NullReferenceException', 'Cannot write into a null array.', line);
                if (arr.__type !== 'array') throw new CSharpError('RuntimeError', 'Target is not an array.', line);
                var idx = yield* evalExpr(lhs.index);
                if (typeof idx !== 'number' || idx < 0 || idx >= arr.elements.length) {
                    throw new CSharpError('IndexOutOfRangeException', 'Array index [' + idx + '] is out of bounds (Length = ' + arr.elements.length + ').', line);
                }
                var oldSlotVal = arr.elements[idx];
                arr.elements[idx] = value;
                detectedStructure = 'array';
                metrics.totalOps++;

                var isShift = !!(meta.isShift || (loopDepth > 0 && typeof meta.sourceIndex === 'number'));
                if (isShift) {
                    metrics.arrayShifts++;
                    var srcIdx = meta.sourceIndex;
                    vacatedSlots.delete(idx);
                    vacatedSlots.add(srcIdx);
                    yield makeStep(
                        line,
                        'array_shift',
                        'Shift: Items[' + idx + '] ← Items[' + srcIdx + '] (' + formatValueShort(value) + ')',
                        'O(N) Shift: Lifting "' + value + '" from [' + srcIdx + '] → [' + idx + '], vacating [' + srcIdx + ']',
                        { writeIndex: idx, readIndex: srcIdx, isShift: true, shiftArrow: { from: srcIdx, to: idx, value: value } },
                        { type: 'array_shift', fromIndex: srcIdx, toIndex: idx, value: value },
                        { type: 'array_shift', fromIndex: srcIdx, toIndex: idx, item: value, items: arr.elements.slice() },
                        1.15
                    );
                } else {
                    vacatedSlots.delete(idx);
                    yield makeStep(
                        line,
                        'array_write',
                        'Insert: Items[' + idx + '] = ' + formatValueShort(value) + ' (was ' + formatValueShort(oldSlotVal) + ')',
                        'Inserting "' + value + '" into slot [' + idx + ']!',
                        { writeIndex: idx, isShift: false },
                        { type: 'array_insert', index: idx, value: value },
                        { type: 'array_insert', index: idx, item: value, items: arr.elements.slice() },
                        1.2
                    );
                }
                return;
            }

            throw new CSharpError('CompileError', 'Invalid assignment target.', line);
        }

        function* writeObjectField(obj, fieldName, value, line) {
            var prevVal = obj.fields[fieldName];
            obj.fields[fieldName] = value;

            var fnLow = fieldName.toLowerCase();
            var isPointerField = (fnLow === 'next' || fnLow === 'head' || fnLow === 'tail' || fnLow === 'top');

            var frame = getCurrentFrame();
            var isInCtor = !!(frame && frame.methodName && frame.methodName.indexOf('.ctor') !== -1);
            var isSearchMainSetup = isSearchMod && callStack.length <= 1;

            if (isPointerField && !isInCtor && !isSearchMainSetup) {
                metrics.pointerRewires++;
                metrics.totalOps++;

                if (isNodeInstance(obj) || isNodeInstance(value)) {
                    if (moduleId === 'stacks' && fnLow === 'top') detectedStructure = 'stack';
                    else if (moduleId === 'queues' && (fnLow === 'head' || fnLow === 'tail')) detectedStructure = 'queue';
                    else if (!detectedStructure || detectedStructure === 'array') detectedStructure = 'linkedlist';
                }

                var sKind = resolveActiveStructureKind();
                var nk = prevVal && isNodeInstance(prevVal) ? getNodeNextField(prevVal) : 'Next';
                var ownerVal = isNodeInstance(obj) ? obj.fields[getNodeDataField(obj)] : obj.className;
                var targetVal = isNodeInstance(value) ? value.fields[getNodeDataField(value)] : null;
                var prevAddr = isNodeInstance(prevVal) ? prevVal.__addr : null;
                var newAddr = isNodeInstance(value) ? value.__addr : null;

                // STACK PUSH / POP
                if (sKind === 'stack' && fnLow === 'top') {
                    if (isNodeInstance(value) && (!prevVal || value.fields[getNodeNextField(value)] === prevVal)) {
                        yield makeStep(
                            line, 'stack_push',
                            'Push: top → "' + targetVal + '"',
                            'Push O(1): Sliding "' + targetVal + '" onto top of stack',
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'stack_push', addr: newAddr, value: targetVal, prevTopAddr: prevAddr },
                            { type: 'stack_push', action: targetVal },
                            1.1
                        );
                        return;
                    }
                    if (isNodeInstance(prevVal) && prevVal.fields[nk] === value) {
                        var poppedVal = prevVal.fields[getNodeDataField(prevVal)];
                        lastPoppedNode = { addr: prevVal.__addr, value: poppedVal };
                        yield makeStep(
                            line, 'stack_pop',
                            'Pop: lifted "' + poppedVal + '", top → ' + (targetVal ? '"' + targetVal + '"' : 'null'),
                            'Pop O(1): Lifting "' + poppedVal + '" off top & gliding top → ' + (targetVal ? '"' + targetVal + '"' : 'null'),
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'stack_pop', poppedAddr: prevVal.__addr, poppedValue: poppedVal, newTopAddr: newAddr },
                            { type: 'stack_pop', action: poppedVal },
                            1.15
                        );
                        return;
                    }
                }

                // QUEUE ENQUEUE / DEQUEUE
                if (sKind === 'queue' && (fnLow === 'tail' || fnLow === 'head')) {
                    if (fnLow === 'tail' && isNodeInstance(value)) {
                        yield makeStep(
                            line, 'queue_enqueue',
                            'Enqueue: tail → "' + targetVal + '"',
                            'Enqueue O(1): Adding "' + targetVal + '" to back & gliding tail pointer',
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'queue_enqueue', addr: newAddr, value: targetVal, prevTailAddr: prevAddr },
                            { type: 'queue_enqueue', unit: targetVal },
                            1.05
                        );
                        return;
                    }
                    if (fnLow === 'head' && isNodeInstance(prevVal) && prevVal.fields[nk] === value) {
                        var deqVal = prevVal.fields[getNodeDataField(prevVal)];
                        lastDequeuedNode = { addr: prevVal.__addr, value: deqVal };
                        yield makeStep(
                            line, 'queue_dequeue',
                            'Dequeue: dispatched "' + deqVal + '", head → ' + (targetVal ? '"' + targetVal + '"' : 'null'),
                            'Dequeue O(1): Sliding "' + deqVal + '" out to arena & advancing head → ' + (targetVal ? '"' + targetVal + '"' : 'null'),
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'queue_dequeue', dequeuedAddr: prevVal.__addr, dequeuedValue: deqVal, newHeadAddr: newAddr },
                            { type: 'queue_dequeue', unit: deqVal },
                            1.15
                        );
                        return;
                    }
                    // Silent/minor pointer sync (e.g. head = tail = newNode first half or tail.Next before tail =)
                    yield makeStep(
                        line, 'pointer_write',
                        'Rewire: ' + ownerVal + '.' + fieldName + ' = ' + formatValueShort(value),
                        'Updating ' + ownerVal + '.' + fieldName + ' → ' + formatValueShort(value),
                        { addr: obj.__addr, targetAddr: newAddr, kind: 'rewire' },
                        { type: 'll_rewire_minor', fromAddr: obj.__addr, toAddr: newAddr },
                        null,
                        0.45
                    );
                    return;
                }

                // LINKED LIST POINTER REWIRING WITH FLOATING-NODE SPLICE SEQUENCE!
                var ownerIsFloating = isNodeInstance(obj) && floatingNodeAddrs.has(obj.__addr);
                var targetIsFloating = isNodeInstance(value) && floatingNodeAddrs.has(value.__addr);

                if (ownerIsFloating && fnLow === 'next' && newAddr) {
                    // Step 1 of Splice: newNode.Next = current.Next (draw SVG arrow from floating newNode up to successor!)
                    yield makeStep(
                        line, 'pointer_write',
                        'Rewire: ' + ownerVal + '.Next = "' + targetVal + '"',
                        'Pointer Rewire (1/2): Drawing "' + ownerVal + '".Next → "' + targetVal + '" (O(1))',
                        { addr: obj.__addr, targetAddr: newAddr, kind: 'rewire' },
                        { type: 'll_rewire_draw', fromAddr: obj.__addr, toAddr: newAddr, oldTargetAddr: prevAddr },
                        { type: 'pointer_rewire', ownerAddr: obj.__addr, field: fieldName, targetAddr: newAddr },
                        1.15
                    );
                    return;
                }

                if (targetIsFloating && (fnLow === 'next' || fnLow === 'head')) {
                    if (fnLow === 'next' && prevAddr) {
                        // Step 2 of Middle Splice: current.Next = newNode (detach old arrow to prevAddr & bend down to floating newNode!)
                        yield makeStep(
                            line, 'pointer_write',
                            'Rewire: ' + ownerVal + '.Next = "' + targetVal + '"',
                            'Pointer Rewire (2/2): Detaching old arrow & redirecting "' + ownerVal + '".Next → "' + targetVal + '" (O(1))',
                            { addr: obj.__addr, targetAddr: newAddr, kind: 'rewire' },
                            { type: 'll_rewire_splice', fromAddr: obj.__addr, oldTargetAddr: prevAddr, toAddr: newAddr },
                            { type: 'pointer_rewire', ownerAddr: obj.__addr, field: fieldName, targetAddr: newAddr, splicedItem: targetVal },
                            1.2
                        );
                        // Step 3 of Middle Splice: Smoothly slide newNode upward into horizontal chain alignment!
                        floatingNodeAddrs.delete(newAddr);
                        delete floatingAnchors[newAddr];
                        yield makeStep(
                            line, 'chain_align',
                            'Aligned "' + targetVal + '" into linked chain',
                            'Splice Complete: Smoothly aligning "' + targetVal + '" into the horizontal chain!',
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'll_align', addr: newAddr, value: targetVal },
                            { type: 'chain_align', item: targetVal },
                            1.15
                        );
                        return;
                    } else {
                        // Appending to Head or tail (prevAddr == null): settle cleanly into the horizontal chain
                        floatingNodeAddrs.delete(newAddr);
                        delete floatingAnchors[newAddr];
                        yield makeStep(
                            line, 'pointer_write',
                            'Link: ' + ownerVal + '.' + fieldName + ' = "' + targetVal + '"',
                            'Linking ' + ownerVal + '.' + fieldName + ' → "' + targetVal + '"',
                            { addr: newAddr, kind: 'rewire' },
                            { type: 'll_rewire_draw', fromAddr: isNodeInstance(obj) ? obj.__addr : null, toAddr: newAddr, oldTargetAddr: null },
                            { type: 'pointer_rewire', ownerAddr: obj.__addr, field: fieldName, targetAddr: newAddr },
                            0.75
                        );
                        return;
                    }
                }

                // General pointer assignment
                yield makeStep(
                    line, 'pointer_write',
                    'Rewire: ' + ownerVal + '.' + fieldName + ' = ' + formatValueShort(value),
                    'Rewiring ' + ownerVal + '.' + fieldName + ' → ' + formatValueShort(value),
                    { addr: obj.__addr, targetAddr: newAddr, kind: 'rewire' },
                    { type: 'll_rewire_draw', fromAddr: isNodeInstance(obj) ? obj.__addr : null, toAddr: newAddr, oldTargetAddr: prevAddr },
                    { type: 'pointer_rewire', ownerAddr: obj.__addr, field: fieldName, targetAddr: newAddr },
                    0.8
                );
            } else if (fieldName === 'Size') {
                yield makeStep(
                    line, 'var',
                    obj.className + '.Size updated: ' + prevVal + ' → ' + value,
                    'Updating Inventory Size: ' + prevVal + ' → ' + value,
                    {}, null, null, 0.5
                );
            }
        }

        function* evalCall(callNode) {
            var callee = callNode.callee;
            var args = [];
            for (var i = 0; i < callNode.args.length; i++) args.push(yield* evalExpr(callNode.args[i]));

            if (callee.type === 'MemberExpr') {
                var obj = yield* evalExpr(callee.object);
                var methodName = callee.property;
                if (obj === null || obj === undefined) {
                    throw new CSharpError('NullReferenceException', 'Cannot invoke ".' + methodName + '()" on a null reference.', callNode.line);
                }
                if (obj.__type === 'builtin' && obj.name === 'Game') return yield* invokeGameBridge(methodName, args, callNode.line);
                if (obj.__type === 'builtin' && obj.name === 'Console') {
                    if (methodName === 'WriteLine' || methodName === 'Write') {
                        var text = args.map(function (a) { return a === null ? 'null' : String(a); }).join(' ');
                        yield makeStep(callNode.line, 'console', 'Console: ' + text, 'Console.WriteLine: ' + text, {}, null, null, 0.5);
                        return null;
                    }
                    throw new CSharpError('RuntimeError', 'Unknown Console method "' + methodName + '"', callNode.line);
                }
                if (obj.__type === 'classRef') {
                    var clsDef = classMap[obj.className];
                    var sm = clsDef && clsDef.methods.find(function (m) { return m.name === methodName; });
                    if (!sm) throw new CSharpError('RuntimeError', 'Method "' + methodName + '" not found on class ' + obj.className, callNode.line);
                    return yield* invokeMethod(null, sm, args, callNode.line, obj.className);
                }
                if (obj.__type === 'instance') {
                    var cls = classMap[obj.className];
                    var method = cls && cls.methods.find(function (m) { return m.name === methodName; });
                    if (!method) throw new CSharpError('RuntimeError', 'Method "' + methodName + '" does not exist on ' + obj.className, callNode.line);
                    return yield* invokeMethod(obj, method, args, callNode.line, obj.className);
                }
                throw new CSharpError('RuntimeError', 'Cannot call method "' + methodName + '" on ' + formatValueShort(obj), callNode.line);
            }

            if (callee.type === 'Identifier') {
                var frame = getCurrentFrame();
                if (frame && frame.thisObj) {
                    var thisCls = classMap[frame.thisObj.className];
                    var m = thisCls && thisCls.methods.find(function (mt) { return mt.name === callee.name; });
                    if (m) return yield* invokeMethod(frame.thisObj, m, args, callNode.line, frame.thisObj.className);
                }
                var staticClsName = (frame && frame.ownerClass) ? frame.ownerClass : (mainClass ? mainClass.name : null);
                if (staticClsName && classMap[staticClsName]) {
                    var sm2 = classMap[staticClsName].methods.find(function (mt) { return mt.name === callee.name; });
                    if (sm2) return yield* invokeMethod(null, sm2, args, callNode.line, staticClsName);
                }
                throw new CSharpError('RuntimeError', 'Unknown method "' + callee.name + '()"', callNode.line);
            }
            throw new CSharpError('RuntimeError', 'Invalid function call expression.', callNode.line);
        }

        function* invokeGameBridge(methodName, args, line) {
            bridgeCalls.push({ method: methodName, args: args.slice(), line: line });

            if (methodName === 'SyncInventory' || methodName === 'Inspect') {
                var rawTarget = args[0];
                if (rawTarget === null || rawTarget === undefined) {
                    throw new CSharpError('NullReferenceException', 'Game.' + methodName + '() received null.', line);
                }
                var target = unwrapContainerToTarget(rawTarget);
                lastSyncedTarget = target;

                if (target.__type === 'array') {
                    detectedStructure = 'array';
                    lastSyncedArray = target;
                    var itemsCopy = target.elements.slice();
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.' + methodName + '([' + itemsCopy.map(function (x) { return x === null ? 'null' : '"' + x + '"'; }).join(', ') + '])',
                        'Syncing contiguous array into the hero\'s dungeon pouch!',
                        {}, { type: 'bridge_sync', mode: 'array' },
                        { type: 'sync_inventory', mode: 'array', items: itemsCopy },
                        1.0
                    );
                    return null;
                }

                if (target.__type === 'instance') {
                    var chain = CQ.collectChain(target, null, null, 30);
                    if (chain.hasCycle) {
                        throw new CSharpError('InfiniteLoopError', 'Circular Next pointer detected in Game.' + methodName + '()! A node points back to an earlier node.', line);
                    }
                    detectedStructure = 'linkedlist';
                    lastRenderedHead = target;
                    var itemNames = chain.items.map(function (n) { return n.value; });
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.' + methodName + '(' + (itemNames.length ? itemNames.join(' → ') + ' → null' : 'null') + ') · Linked Chain',
                        'Dynamic Introspection: Syncing linked pointer chain to dungeon!',
                        {}, { type: 'bridge_sync', mode: 'linked' },
                        { type: 'sync_inventory', mode: 'linked', items: itemNames },
                        1.0
                    );
                    return null;
                }

                if (methodName === 'Inspect') {
                    yield makeStep(line, 'game_bridge', 'Game.Inspect(' + formatValueShort(rawTarget) + ')', 'Inspecting ' + formatValueShort(rawTarget), {}, null, null, 0.7);
                    return null;
                }
                throw new CSharpError('RuntimeError', 'Game.SyncInventory() expects a string[] array or a linked Node/List reference.', line);
            }

            if (methodName === 'RenderLinkedList') {
                var rawHead = args[0];
                var head = rawHead ? unwrapContainerToTarget(rawHead) : null;
                detectedStructure = 'linkedlist';
                lastRenderedHead = head;
                lastSyncedTarget = head;
                var llChain = CQ.collectChain(head, null, null, 30);
                if (llChain.hasCycle) {
                    throw new CSharpError('InfiniteLoopError', 'Circular Next pointer detected in Game.RenderLinkedList()! A node points back to an earlier node.', line);
                }
                var llNames = llChain.items.map(function (n) { return n.value; });
                yield makeStep(
                    line, 'game_bridge',
                    'Game.RenderLinkedList(' + (llNames.length ? llNames.join(' → ') + ' → null' : 'null') + ')',
                    'Rendering synchronized linked quest chain in dungeon!',
                    {}, { type: 'bridge_sync', mode: 'linked' },
                    { type: 'render_linked_list', items: llNames },
                    1.0
                );
                return null;
            }

            if (methodName === 'RewindAction') {
                var action = args[0];
                yield makeStep(
                    line, 'game_bridge',
                    'Game.RewindAction(' + formatValueShort(action) + ')',
                    action ? ('Rewinding hero action: "' + action + '" in O(1) time!') : 'Game.RewindAction(null) — nothing to rewind!',
                    {}, { type: 'bridge_rewind', action: action },
                    { type: 'rewind_action', action: action },
                    1.15
                );
                return null;
            }

            if (methodName === 'HighlightSearch') {
                var hsRaw = args[0];
                if (hsRaw === null || hsRaw === undefined) {
                    throw new CSharpError('NullReferenceException', 'Game.HighlightSearch() received null.', line);
                }
                var hsTarget = unwrapContainerToTarget(hsRaw);
                lastSyncedTarget = hsTarget;
                if (hsTarget.__type === 'array') {
                    detectedStructure = 'array';
                    lastSyncedArray = hsTarget;
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.HighlightSearch(Array[' + hsTarget.elements.length + '])',
                        'Ready to search contiguous Array (' + hsTarget.elements.length + ' slots)',
                        {}, { type: 'bridge_sync', mode: 'array' },
                        { type: 'search_setup', mode: 'array', items: hsTarget.elements.slice() },
                        0.65
                    );
                    return null;
                }
                if (hsTarget.__type === 'instance') {
                    var hsChain = CQ.collectChain(hsTarget, null, null, 30);
                    if (hsChain.hasCycle) {
                        throw new CSharpError('InfiniteLoopError', 'Circular Next pointer detected in Game.HighlightSearch()!', line);
                    }
                    detectedStructure = 'linkedlist';
                    lastRenderedHead = hsTarget;
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.HighlightSearch(LinkedList · ' + hsChain.items.length + ' nodes)',
                        'Loaded ' + hsChain.items.length + '-node Linked List for searching',
                        {}, { type: 'bridge_sync', mode: 'linked' },
                        { type: 'search_setup', mode: 'linked', items: hsChain.items.map(function (n) { return n.value; }) },
                        0.65
                    );
                    return null;
                }
                return null;
            }

            if (methodName === 'ReportFound') {
                var targetArg = args[0];
                var reportedSteps = args.length > 1 ? args[1] : metrics.totalOps;
                if (targetArg === null || targetArg === undefined || (typeof targetArg === 'number' && targetArg < 0)) {
                    foundReport = { found: false, index: -1, node: null, steps: reportedSteps };
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.ReportFound(' + formatValueShort(targetArg) + ') — Target not found',
                        'Target not found (returned ' + formatValueShort(targetArg) + ')',
                        {}, { type: 'search_not_found' },
                        { type: 'search_not_found' },
                        0.9
                    );
                    return null;
                }

                if (typeof targetArg === 'number') {
                    foundIndex = targetArg;
                    var arrRef = lastSyncedArray || primaryArray;
                    var foundVal = (arrRef && arrRef.elements[targetArg] !== undefined) ? arrRef.elements[targetArg] : targetArg;
                    // Also map index -> node addr if linked list LinearSearchList returned 0-based position!
                    var headForIdx = findBestHeadNode();
                    if (resolveActiveStructureKind() === 'linkedlist' && headForIdx) {
                        var ch = CQ.collectChain(headForIdx, null, null, 30);
                        if (ch.items[targetArg]) {
                            foundAddr = ch.items[targetArg].addr;
                            foundVal = ch.items[targetArg].value;
                        }
                    }
                    foundReport = { found: true, index: targetArg, node: null, value: foundVal, steps: reportedSteps };
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.ReportFound(index=' + targetArg + ', value=' + formatValueShort(foundVal) + ')',
                        '★ Found ' + formatValueShort(foundVal) + ' at position [' + targetArg + '] in ' + metrics.totalOps + ' ops!',
                        { addr: foundAddr, readIndex: targetArg, kind: 'found' },
                        { type: 'search_found', index: targetArg, addr: foundAddr, value: foundVal },
                        { type: 'search_found', index: targetArg, addr: foundAddr, value: foundVal },
                        1.15
                    );
                    return null;
                }

                if (isNodeInstance(targetArg)) {
                    foundAddr = targetArg.__addr;
                    var nv = targetArg.fields[getNodeDataField(targetArg)];
                    foundReport = { found: true, index: null, node: targetArg, value: nv, steps: reportedSteps };
                    yield makeStep(
                        line, 'game_bridge',
                        'Game.ReportFound(' + targetArg.className + '(' + formatValueShort(nv) + '))',
                        '★ Found ' + targetArg.className + '(' + formatValueShort(nv) + ') in ' + metrics.totalOps + ' ops!',
                        { addr: foundAddr, kind: 'found' },
                        { type: 'search_found', addr: foundAddr, value: nv },
                        { type: 'search_found', addr: foundAddr, value: nv },
                        1.15
                    );
                    return null;
                }
                return null;
            }

            if (methodName === 'ReportNotFound') {
                var nfSteps = args.length > 0 ? args[0] : metrics.totalOps;
                foundReport = { found: false, index: -1, node: null, steps: nfSteps };
                yield makeStep(
                    line, 'game_bridge',
                    'Game.ReportNotFound(' + nfSteps + ')',
                    'Search finished: Target not found after ' + metrics.totalOps + ' ops.',
                    {}, { type: 'search_not_found' },
                    { type: 'search_not_found' },
                    0.9
                );
                return null;
            }

            if (methodName === 'ExecuteTurn') {
                var unit = args[0];
                yield makeStep(
                    line, 'game_bridge',
                    'Game.ExecuteTurn(' + formatValueShort(unit) + ')',
                    unit ? ('Executing combat turn for "' + unit + '" (FIFO O(1))!') : 'Game.ExecuteTurn(null) — no active unit!',
                    {}, { type: 'bridge_turn', unit: unit },
                    { type: 'execute_turn', unit: unit },
                    1.15
                );
                return null;
            }

            throw new CSharpError('RuntimeError', 'Unknown Game bridge method "Game.' + methodName + '()".', line);
        }

        function* invokeMethod(thisObj, method, args, callLine, ownerClass) {
            if (args.length !== method.params.length) {
                throw new CSharpError('RuntimeError', 'Method "' + method.name + '" expects ' + method.params.length + ' argument(s), got ' + args.length + '.', callLine);
            }
            if (callStack.length >= MAX_RECURSION_DEPTH) {
                throw new CSharpError(
                    'StackOverflowException',
                    'Maximum recursion depth of ' + MAX_RECURSION_DEPTH + ' frames exceeded in ' + method.name + '()! Check your base case (e.g., left > right or start == end).',
                    callLine
                );
            }
            var isRecursiveCall = callStack.some(function (f) { return f.methodName === method.name; });
            if (isRecursiveCall) {
                metrics.usedRecursion = true;
            }
            methodCallCounts[method.name] = (methodCallCounts[method.name] || 0) + 1;
            var paramScope = {};
            for (var p = 0; p < method.params.length; p++) paramScope[method.params[p].name] = args[p];

            var argStr = args.map(formatValueShort).join(', ');
            callStack.push({ thisObj: thisObj, ownerClass: ownerClass || (thisObj ? thisObj.className : null), scopes: [paramScope], methodName: method.name, callLine: callLine });
            var curDepth = callStack.length - 1;
            if (curDepth > metrics.maxRecursionDepth) metrics.maxRecursionDepth = curDepth;

            var callCap = isRecursiveCall
                ? ('Recurse (Depth ' + curDepth + '): Pushing ' + method.name + '(' + argStr + ') onto Call Stack')
                : ('Calling ' + method.name + '(' + argStr + ')');

            yield makeStep(
                callLine,
                isRecursiveCall ? 'call_push' : 'call',
                'Call ' + (thisObj ? thisObj.className + '.' : '') + method.name + '(' + argStr + ')',
                callCap,
                {},
                isRecursiveCall ? { type: 'call_push', method: method.name, depth: curDepth } : null,
                isRecursiveCall ? { type: 'bs_narrow', left: extractBinaryBounds() ? extractBinaryBounds().left : null, right: extractBinaryBounds() ? extractBinaryBounds().right : null } : null,
                isRecursiveCall ? 0.95 : 0.55
            );

            var signal = yield* execBlock(method.body, false);
            var retVal = (signal && signal.type === 'return') ? signal.value : null;
            callStack.pop();

            if (isRecursiveCall) {
                yield makeStep(
                    callLine,
                    'call_pop',
                    'Popped recursive frame ' + method.name + '() → ' + formatValueShort(retVal),
                    'Unwinding Call Stack: Popping ' + method.name + '() → returning ' + formatValueShort(retVal),
                    {},
                    { type: 'call_pop', method: method.name, returnValue: retVal },
                    null,
                    0.72
                );
            }

            return retVal;
        }

        function* execBlock(block, silent) {
            pushScope();
            for (var i = 0; i < block.statements.length; i++) {
                var sig = yield* execStmt(block.statements[i], silent);
                if (sig) { popScope(); return sig; }
            }
            popScope();
            return null;
        }

        function* execStmt(stmt, silent) {
            if (!stmt || stmt.type === 'EmptyStmt') return null;

            switch (stmt.type) {
                case 'Block': return yield* execBlock(stmt, silent);

                case 'VarDecl': {
                    for (var d = 0; d < stmt.declarators.length; d++) {
                        var decl = stmt.declarators[d];
                        var val = decl.init ? (yield* evalExpr(decl.init)) : defaultValueForType(stmt.varType);
                        declareVar(decl.name, val);
                        if (!silent && !(isSearchMod && callStack.length <= 1 && isNodeInstance(val))) {
                            var isCursorInit = isNodeInstance(val) && (decl.name === 'current' || decl.name === 'cur' || decl.name === 'curr' || decl.name === 'slow' || decl.name === 'fast');
                            var isMidInit = moduleId === 'binarysearch' && (decl.name === 'mid' || decl.name === 'm') && typeof val === 'number';
                            if (isMidInit) {
                                metrics.binaryMidJumps++;
                                var mb = extractBinaryBounds();
                                yield makeStep(
                                    stmt.line, 'bs_mid',
                                    'Binary Search mid = ' + val + ' (L=' + (mb ? mb.left : '?') + ', R=' + (mb ? mb.right : '?') + ')',
                                    'O(1) Mid Jump: L=' + (mb ? mb.left : '?') + ', R=' + (mb ? mb.right : '?') + ' → Gliding M to [' + val + ']',
                                    { kind: 'bs_mid' },
                                    { type: 'bs_mid', left: mb ? mb.left : 0, right: mb ? mb.right : 0, mid: val },
                                    { type: 'bs_mid', left: mb ? mb.left : 0, right: mb ? mb.right : 0, mid: val },
                                    1.0
                                );
                            } else {
                                yield makeStep(
                                    stmt.line,
                                    isCursorInit ? 'pointer_init' : 'var',
                                    'Var ' + decl.name + ' = ' + formatValueShort(val),
                                    isCursorInit
                                        ? ('Placing ' + decl.name + ' pointer onto ' + formatValueShort(val))
                                        : ('Initializing ' + decl.name + ' = ' + formatValueShort(val)),
                                    val && val.__addr ? { addr: val.__addr, kind: 'cursor' } : {},
                                    isCursorInit ? { type: 'll_cursor_init', varName: decl.name, addr: val.__addr } : null,
                                    isCursorInit ? { type: 'pointer_hop', varName: decl.name, fromAddr: null, toAddr: val.__addr } : null,
                                    isCursorInit ? 0.85 : 0.42
                                );
                            }
                        }
                    }
                    return null;
                }

                case 'ExprStmt': {
                    var prevStep = stepCount;
                    yield* evalExpr(stmt.expr);
                    if (!silent && stepCount === prevStep) {
                        yield makeStep(stmt.line, 'step', 'Executed line ' + stmt.line, 'Executed line ' + stmt.line, {}, null, null, 0.4);
                    }
                    return null;
                }

                case 'IfStmt': {
                    pendingCompareInfo = null;
                    var condVal = yield* evalExpr(stmt.cond);
                    var cmp = pendingCompareInfo;
                    pendingCompareInfo = null;
                    if (!silent) {
                        var cap = cmp ? cmp.caption : ('if condition evaluated to ' + Boolean(condVal));
                        var cmpTween = null;
                        if (cmp) {
                            cmpTween = cmp.addr
                                ? { type: 'll_compare', addr: cmp.addr, matched: cmp.matched }
                                : (typeof cmp.index === 'number' ? { type: 'array_compare', index: cmp.index, matched: cmp.matched } : null);
                        }
                        yield makeStep(
                            stmt.line, cmp ? 'compare' : 'condition', cap, cap,
                            cmp && cmp.addr ? { addr: cmp.addr, kind: 'cursor' } : (cmp && typeof cmp.index === 'number' ? { readIndex: cmp.index } : {}),
                            cmpTween,
                            cmp ? { type: 'dungeon_compare', addr: cmp.addr, index: cmp.index, matched: cmp.matched } : null,
                            cmp ? 0.85 : 0.42
                        );
                    }
                    if (condVal) return yield* execStmt(stmt.thenBranch, silent);
                    if (stmt.elseBranch) return yield* execStmt(stmt.elseBranch, silent);
                    return null;
                }

                case 'WhileStmt': {
                    loopDepth++;
                    try {
                        while (true) {
                            pendingCompareInfo = null;
                            var wCond = yield* evalExpr(stmt.cond);
                            var wCmp = pendingCompareInfo;
                            pendingCompareInfo = null;
                            if (!silent) {
                                var wCap = wCmp ? wCmp.caption : ('while check → ' + Boolean(wCond));
                                yield makeStep(
                                    stmt.line, wCmp ? 'compare' : 'condition', wCap, wCap,
                                    wCmp && wCmp.addr ? { addr: wCmp.addr, kind: 'cursor' } : {},
                                    wCmp ? { type: 'll_compare', addr: wCmp.addr, matched: wCmp.matched } : null,
                                    wCmp ? { type: 'dungeon_compare', addr: wCmp.addr, matched: wCmp.matched } : null,
                                    wCmp ? 0.95 : 0.5
                                );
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
                                if (dSig.type !== 'continue') return dSig;
                            }
                            var dCond = yield* evalExpr(stmt.cond);
                            if (!silent) yield makeStep(stmt.line, 'condition', 'do-while check → ' + Boolean(dCond), 'do-while check → ' + Boolean(dCond), {}, null, null, 0.45);
                        } while (dCond);
                    } finally { loopDepth--; }
                    return null;
                }

                case 'ForStmt': {
                    pushScope();
                    loopDepth++;
                    try {
                        if (stmt.init) {
                            if (stmt.init.type === 'VarDecl') yield* execStmt(stmt.init, true);
                            else yield* evalExpr(stmt.init.expr);
                        }
                        while (true) {
                            var fCond = stmt.cond ? (yield* evalExpr(stmt.cond)) : true;
                            if (!silent) {
                                var loopVars = collectActiveLocals();
                                var idxHint = loopVars.i !== undefined ? (' (i = ' + loopVars.i + ')') : '';
                                yield makeStep(
                                    stmt.line, 'condition',
                                    'for loop check' + idxHint + ' → ' + Boolean(fCond),
                                    'Loop Check' + idxHint + ' → ' + (fCond ? 'Continue shifting' : 'Loop finished'),
                                    {}, null, null, 0.45
                                );
                            }
                            if (!fCond) break;
                            metrics.loopIterations++;
                            var fSig = yield* execStmt(stmt.body, silent);
                            if (fSig) {
                                if (fSig.type === 'break') break;
                                if (fSig.type === 'return') return fSig;
                            }
                            if (stmt.update) yield* evalExpr(stmt.update);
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
                            stmt.line, 'return',
                            stmt.value ? ('Return ' + formatValueShort(retVal)) : 'Return',
                            stmt.value ? ('Returning ' + formatValueShort(retVal)) : 'Returning from method',
                            {}, null, null, 0.45
                        );
                    }
                    return { type: 'return', value: retVal };
                }

                case 'BreakStmt': return { type: 'break' };
                case 'ContinueStmt': return { type: 'continue' };
            }
            return null;
        }

        function* runMainGenerator() {
            callStack.push({ thisObj: null, scopes: [{}], methodName: 'Main' });
            yield makeStep(mainMethod.line, 'call', 'Running static void Main()...', 'Starting static void Main()', {}, null, { type: 'run_start' }, 0.45);
            yield* execBlock(mainMethod.body, false);
            var finalSnap = captureMemorySnapshot({});
            callStack.pop();
            finished = true;
            var comp = computeComplexity();
            yield {
                stepNumber: stepCount,
                line: mainMethod.line,
                kind: 'complete',
                weight: 0.6,
                message: 'Main() finished in ' + metrics.totalOps + ' ops (' + comp.label + ').',
                caption: 'Execution complete — ' + metrics.totalOps + ' ops (' + comp.label + ')',
                metrics: Object.assign({}, metrics, {
                    complexity: comp.label,
                    complexityTone: comp.tone,
                    structureKind: resolveActiveStructureKind(),
                    takeaway: buildEfficiencyTakeaway()
                }),
                memoryState: finalSnap,
                tween: { type: 'complete' },
                gameEvent: { type: 'run_complete' }
            };
        }

        var gen = runMainGenerator();

        return {
            compileError: null,
            step: function () {
                if (finished || haltedWithError) return { done: true, value: null };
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
                            weight: 0.8,
                            errorKind: haltedWithError.kind,
                            message: haltedWithError.kind + ' (Line ' + haltedWithError.line + '): ' + haltedWithError.message,
                            caption: '⚠ ' + haltedWithError.kind + ' (Line ' + haltedWithError.line + '): ' + haltedWithError.message,
                            metrics: Object.assign({}, metrics, {
                                complexity: comp.label,
                                complexityTone: comp.tone,
                                structureKind: resolveActiveStructureKind(),
                                takeaway: 'Execution halted due to ' + haltedWithError.kind + '.'
                            }),
                            memoryState: captureMemorySnapshot({}),
                            tween: { type: 'error' },
                            gameEvent: { type: 'error', message: haltedWithError.message }
                        }
                    };
                }
            },
            isDone: function () { return finished; },
            getResult: function () {
                var comp = computeComplexity();
                return {
                    error: haltedWithError,
                    metrics: Object.assign({}, metrics, {
                        complexity: comp.label,
                        complexityTone: comp.tone,
                        structureKind: resolveActiveStructureKind(),
                        takeaway: buildEfficiencyTakeaway()
                    }),
                    primaryInstance: primaryInstance,
                    primaryArray: primaryArray,
                    lastSyncedArray: lastSyncedArray,
                    lastRenderedHead: lastRenderedHead,
                    lastSyncedTarget: lastSyncedTarget,
                    foundReport: foundReport,
                    bridgeCalls: bridgeCalls,
                    methodCallCounts: methodCallCounts,
                    memoryState: captureMemorySnapshot({})
                };
            }
        };
    }

    /**
     * Record-and-Tween Phase 1: Synchronously record the complete ordered queue
     * of granular VisuAlgo Animation Frames (strictly bounded by MAX_EXECUTION_STEPS).
     */
    function recordTrace(source, moduleId) {
        var runner = createRunner(source, moduleId);
        if (runner.compileError) {
            return {
                compileError: runner.compileError,
                runtimeError: null,
                frames: [],
                result: null
            };
        }

        var frames = [];
        var guard = 0;
        while (!runner.isDone() && guard <= MAX_EXECUTION_STEPS + 20) {
            var res = runner.step();
            if (res && res.value) {
                res.value.frameIndex = frames.length;
                frames.push(res.value);
            }
            guard++;
        }

        var finalRes = runner.getResult();
        return {
            compileError: null,
            runtimeError: finalRes.error || null,
            frames: frames,
            result: finalRes
        };
    }

    CQ.CSharpEngine = {
        tokenize: tokenize,
        parse: parse,
        createRunner: createRunner,
        recordTrace: recordTrace,
        MAX_EXECUTION_STEPS: MAX_EXECUTION_STEPS,
        MAX_RECURSION_DEPTH: MAX_RECURSION_DEPTH
    };
})(window.CodeQuest);
