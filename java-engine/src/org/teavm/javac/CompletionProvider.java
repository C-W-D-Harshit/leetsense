package org.teavm.javac;

import com.sun.source.util.TreeScanner;
import com.sun.source.tree.BindingPatternTree;
import com.sun.source.tree.Tree;
import com.sun.tools.javac.code.Flags;
import com.sun.tools.javac.code.Kinds.Kind;
import com.sun.tools.javac.code.Scope;
import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.ClassSymbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Symbol.PackageSymbol;
import com.sun.tools.javac.code.Type;
import com.sun.tools.javac.code.TypeTag;
import com.sun.tools.javac.comp.AttrContext;
import com.sun.tools.javac.comp.Env;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.JCTree.JCVariableDecl;
import com.sun.tools.javac.tree.TreeInfo;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

final class CompletionProvider {
    private static final String PLACEHOLDER = "leetsense$cursor";
    private static final List<String> KEYWORDS = List.of(
            "abstract", "boolean", "break", "byte", "case", "catch", "char", "class", "continue", "default", "do",
            "double", "else", "enum", "extends", "false", "final", "finally", "float", "for", "if", "implements",
            "import", "instanceof", "int", "interface", "long", "new", "null", "private", "protected", "public",
            "record", "return", "short", "static", "super", "switch", "synchronized", "this", "throw", "throws",
            "true", "try", "var", "void", "while", "yield");
    private static final Set<String> DECLARATION_TYPES = Set.of(
            "boolean", "byte", "char", "class", "double", "enum", "float", "int", "interface", "long", "record",
            "short", "var", "void");
    private static final int METHOD = 2;
    private static final int FIELD = 5;
    private static final int VARIABLE = 6;
    private static final int CLASS = 7;
    private static final int INTERFACE = 8;
    private static final int MODULE = 9;
    private static final int ENUM = 13;
    private static final int KEYWORD = 14;
    private static final int ENUM_MEMBER = 20;
    private static final int CONSTANT = 21;

    private final String text;
    private final int offset;
    private final SourceText source;
    private final Json items = new Json().beginObject().key("items").beginArray();
    private final Set<String> variables = new HashSet<>();
    private String prefix;
    private boolean callFollows;
    private SnippetAnalysis analysis;
    private List<JCTree> outwards;
    private Env<AttrContext> environment;

    CompletionProvider(String text, int offset) {
        this.text = text;
        this.offset = offset;
        source = new SourceText(text);
    }

    String provide() {
        var start = source.identifierStart(offset);
        var end = source.identifierEnd(offset);
        prefix = text.substring(start, offset);
        if (offset > 0 && !source.isCode(offset - 1) || startsWithDigit(start)) {
            return finish();
        }

        var previous = source.previousToken(start);
        var afterDot = source.charAt(previous) == '.' && source.charAt(previous - 1) != '.';
        var afterDoubleColon = source.charAt(previous) == ':' && source.charAt(previous - 1) == ':';
        var keyword = previousWord(previous);
        callFollows = source.charAt(source.nextToken(end)) == '(';
        var inImport = isImport(start);

        if (!afterDot && !afterDoubleColon && !inImport && isDeclarationName(previous, keyword)) {
            return finish();
        }

        var placeholder = PLACEHOLDER;
        if (!inImport && !afterDoubleColon && !callFollows) {
            placeholder += "()";
        }
        if (needsSemicolon(end)) {
            placeholder += ";";
        }
        analysis = SnippetAnalysis.of(text.substring(0, start) + placeholder + text.substring(end));
        outwards = TreePath.outwardsFrom(analysis, start + PLACEHOLDER.length());
        environment = analysis.environmentOf(TreePath.enclosingClass(outwards));

        if (afterDoubleColon) {
            addMethodReferences();
        } else if (afterDot) {
            addSelected();
        } else if (inImport) {
            addPackages("");
        } else if (keyword.equals("new")) {
            addTypes(true);
        } else {
            addVariablesInScope();
            addEnclosingMembers();
            addTypes(false);
            addKeywords();
        }
        return finish();
    }

    private String finish() {
        return items.endArray().endObject().toString();
    }

    private boolean startsWithDigit(int start) {
        return start < offset && Character.isDigit(text.charAt(start))
                || source.charAt(start - 1) == '.' && isNumberBefore(start - 1);
    }

    private boolean isNumberBefore(int dot) {
        var start = source.identifierStart(dot);
        return start < dot && Character.isDigit(text.charAt(start));
    }

    private String previousWord(int previous) {
        return previous < 0 ? "" : text.substring(source.identifierStart(previous + 1), previous + 1);
    }

    private boolean isImport(int start) {
        var line = text.substring(text.lastIndexOf('\n', Math.max(0, start - 1)) + 1, start).strip();
        return line.equals("import") || line.startsWith("import ");
    }

    private boolean isDeclarationName(int previous, String word) {
        if (source.charAt(previous) == ']') {
            return true;
        }
        return DECLARATION_TYPES.contains(word)
                || !word.isEmpty() && !Character.isDigit(word.charAt(0)) && !KEYWORDS.contains(word);
    }

    private boolean needsSemicolon(int end) {
        return source.lineEndsBeforeNextToken(end) && ".),;]:?&|+-*/%=<>({".indexOf(
                source.charAt(source.nextToken(end))) < 0;
    }

    private void addSelected() {
        for (var tree : outwards) {
            if (tree instanceof JCTree.JCFieldAccess access && access.name.contentEquals(PLACEHOLDER)) {
                addMembersOf(access.selected);
                return;
            }
        }
    }

    private void addMembersOf(JCTree.JCExpression selected) {
        var symbol = TreeInfo.symbol(selected);
        if (symbol instanceof PackageSymbol) {
            addPackages(symbol.getQualifiedName() + ".");
            return;
        }
        var type = selected.type;
        if (type == null) {
            return;
        }
        if (type.hasTag(TypeTag.ARRAY)) {
            item("length", FIELD, "int", "length", false, "0length");
            item("clone()", METHOD, Signatures.type(type), callFollows ? "clone" : "clone()", false, "1clone");
            return;
        }
        var selectsType = symbol != null && symbol.kind == Kind.TYP;
        for (var member : Members.accessible(analysis, environment, type,
                candidate -> selectsType
                        ? candidate.isStatic() || candidate.kind == Kind.TYP
                        : !candidate.isStatic() && candidate.kind != Kind.TYP)) {
            addMember(member, "");
        }
        if (selectsType) {
            item("class", KEYWORD, "", "class", false, "9class");
        }
    }

    private void addMethodReferences() {
        for (var tree : outwards) {
            if (tree instanceof JCTree.JCMemberReference reference && reference.name.contentEquals(PLACEHOLDER)
                    && reference.expr.type != null) {
                var names = new HashSet<String>();
                for (var member : Members.accessible(analysis, environment, reference.expr.type,
                        candidate -> candidate.kind == Kind.MTH)) {
                    var name = member.symbol().name.toString();
                    if (names.add(name)) {
                        item(name, METHOD, Signatures.type(member.type().getReturnType()), name, false,
                                memberRank(member.symbol()) + name);
                    }
                }
                item("new", KEYWORD, "", "new", false, "9new");
                return;
            }
        }
    }

    private void addPackages(String parent) {
        var children = new HashSet<String>();
        for (var packageSymbol : analysis.symbols.unnamedModule.visiblePackages.values()) {
            var name = packageSymbol.fullname.toString();
            if (name.startsWith(parent) && name.length() > parent.length()) {
                var end = name.indexOf('.', parent.length());
                var child = name.substring(parent.length(), end < 0 ? name.length() : end);
                if (children.add(child)) {
                    item(child, MODULE, "", child, false, "5" + child);
                }
            }
            if (parent.equals(name + ".")) {
                for (var symbol : packageSymbol.members().getSymbols()) {
                    addType(symbol, false);
                }
            }
        }
    }

    private void addVariablesInScope() {
        JCTree inner = null;
        for (var tree : outwards) {
            addVariablesOf(tree, inner);
            inner = tree;
        }
    }

    private void addVariablesOf(JCTree tree, JCTree inner) {
        switch (tree) {
            case JCTree.JCBlock block -> addDeclaredBefore(block.stats, inner);
            case JCTree.JCCase branch -> {
                addDeclaredBefore(branch.stats, inner);
                branch.labels.forEach(this::addBindings);
            }
            case JCTree.JCForLoop loop -> addDeclaredBefore(loop.init, inner);
            case JCTree.JCEnhancedForLoop loop when inner == loop.body -> addVariable(loop.var);
            case JCTree.JCLambda lambda -> lambda.params.forEach(this::addVariable);
            case JCTree.JCMethodDecl method -> method.params.forEach(this::addVariable);
            case JCTree.JCTry attempt when inner == attempt.body -> addDeclaredBefore(attempt.resources, inner);
            case JCTree.JCCatch handler -> addVariable(handler.param);
            case JCTree.JCIf branch when inner == branch.thenpart -> addBindings(branch.cond);
            case JCTree.JCWhileLoop loop when inner == loop.body -> addBindings(loop.cond);
            case JCTree.JCConditional choice when inner == choice.truepart -> addBindings(choice.cond);
            case JCTree.JCBinary binary when inner == binary.rhs -> addBindings(binary.lhs);
            default -> {
            }
        }
    }

    private void addDeclaredBefore(List<? extends JCTree> trees, JCTree inner) {
        for (var tree : trees) {
            if (tree != inner && tree instanceof JCVariableDecl variable && analysis.startOf(variable) < offset) {
                addVariable(variable);
            }
        }
    }

    private void addBindings(JCTree tree) {
        new TreeScanner<Void, Void>() {
            @Override
            public Void visitBindingPattern(BindingPatternTree pattern, Void unused) {
                addVariable((JCVariableDecl) pattern.getVariable());
                return null;
            }
        }.scan((Tree) tree, null);
    }

    private void addVariable(JCVariableDecl variable) {
        var name = variable.name.toString();
        if (!name.isEmpty() && !name.startsWith("<") && variables.add(name)) {
            var type = variable.sym == null ? variable.type : variable.sym.type;
            item(name, VARIABLE, type == null ? "" : Signatures.type(type), name, false, "0" + name);
        }
    }

    private void addEnclosingMembers() {
        for (var tree : outwards) {
            if (tree instanceof JCTree.JCClassDecl declaration && declaration.sym != null) {
                for (var member : Members.accessible(analysis, environment, declaration.sym.type, symbol -> true)) {
                    if (member.symbol().kind != Kind.VAR || variables.add(member.symbol().name.toString())) {
                        addMember(member, "1");
                    }
                }
            }
        }
    }

    private void addMember(Members.Member member, String scopeRank) {
        var symbol = member.symbol();
        var name = symbol.name.toString();
        var sortText = scopeRank + memberRank(symbol) + name;
        if (symbol instanceof MethodSymbol method) {
            var hasParameters = !method.type.getParameterTypes().isEmpty();
            var insertText = callFollows ? name : hasParameters ? name + "($0)" : name + "()";
            item(Signatures.method(method, member.type()), METHOD, Signatures.type(member.type().getReturnType()),
                    insertText, hasParameters && !callFollows, sortText);
        } else if (symbol.kind == Kind.TYP) {
            addType(symbol, false);
        } else {
            var kind = (symbol.flags() & Flags.ENUM) != 0 ? ENUM_MEMBER
                    : symbol.isStatic() && (symbol.flags() & Flags.FINAL) != 0 ? CONSTANT : FIELD;
            item(name, kind, Signatures.type(member.type()), name, false, sortText);
        }
    }

    private String memberRank(Symbol symbol) {
        if (symbol.owner == analysis.symbols.objectType.tsym) {
            return "8";
        }
        if ((symbol.flags() & Flags.DEPRECATED) != 0) {
            return "7";
        }
        return symbol.kind == Kind.VAR ? "0" : "1";
    }

    private void addTypes(boolean forConstruction) {
        if (prefix.isEmpty() && !forConstruction) {
            return;
        }
        var seen = new HashSet<String>();
        for (var scope : List.<Scope>of(analysis.unit.toplevelScope, analysis.unit.packge.members(),
                analysis.unit.namedImportScope, analysis.unit.starImportScope)) {
            for (var symbol : scope.getSymbols()) {
                var name = symbol.name.toString();
                var matches = prefix.isEmpty()
                        || !name.isEmpty() && Character.toLowerCase(name.charAt(0))
                                == Character.toLowerCase(prefix.charAt(0));
                if (matches && seen.add(name)) {
                    addType(symbol, forConstruction);
                }
            }
        }
    }

    private void addType(Symbol symbol, boolean forConstruction) {
        if (!(symbol instanceof ClassSymbol type) || symbol.name.toString().indexOf('$') >= 0) {
            return;
        }
        var flags = type.flags();
        if (!analysis.resolve().isAccessible(environment, type)
                || forConstruction && (flags & (Flags.ABSTRACT | Flags.INTERFACE | Flags.ENUM)) != 0) {
            return;
        }
        var name = type.name.toString();
        var construct = forConstruction && !callFollows;
        var insertText = construct ? name + (type.type.getTypeArguments().isEmpty() ? "($0)" : "<>($0)") : name;
        var kind = (flags & Flags.INTERFACE) != 0 ? INTERFACE : (flags & Flags.ENUM) != 0 ? ENUM : CLASS;
        item(name, kind, type.packge().isUnnamed() ? "" : type.packge().fullname.toString(), insertText, construct,
                "5" + name);
    }

    private void addKeywords() {
        if (!prefix.isEmpty()) {
            KEYWORDS.forEach(keyword -> item(keyword, KEYWORD, "", keyword, false, "6" + keyword));
        }
    }

    private void item(String label, int kind, String detail, String insertText, boolean snippet, String sortText) {
        items.beginObject().field("label", label).field("kind", kind);
        if (!detail.isEmpty()) {
            items.field("detail", detail);
        }
        var parameters = label.indexOf('(');
        items.field("insertText", snippet ? insertText.replace("$0", "\0").replace("$", "\\$").replace("\0", "$0")
                        : insertText)
                .field("insertTextFormat", snippet ? 2 : 1)
                .field("filterText", parameters < 0 ? label : label.substring(0, parameters))
                .field("sortText", sortText)
                .endObject();
    }
}
