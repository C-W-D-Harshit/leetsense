package org.teavm.javac;

import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.ClassSymbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Symbol.VarSymbol;
import com.sun.tools.javac.code.Type;
import com.sun.tools.javac.code.TypeTag;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.util.Name;

final class HoverProvider {
    private record Target(Name name, Symbol symbol, Type type) {
    }

    private final String text;
    private final int offset;

    HoverProvider(String text, int offset) {
        this.text = text;
        this.offset = offset;
    }

    String provide() {
        var source = new SourceText(text);
        var start = source.identifierStart(offset);
        var identifier = text.substring(start, source.identifierEnd(offset));
        var description = identifier.isEmpty() ? null : describe(identifier, start);
        var json = new Json().beginObject().key("contents");
        return description == null
                ? "{\"contents\":null}"
                : json.value("```java\n" + description + "\n```").endObject().toString();
    }

    private String describe(String identifier, int start) {
        var analysis = SnippetAnalysis.of(text);
        for (var tree : TreePath.outwardsFrom(analysis, start)) {
            var target = switch (tree) {
                case JCTree.JCIdent node -> new Target(node.name, node.sym, node.type);
                case JCTree.JCFieldAccess node -> new Target(node.name, node.sym, node.type);
                case JCTree.JCMemberReference node -> new Target(node.name, node.sym, node.referentType);
                case JCTree.JCVariableDecl node -> new Target(node.name, node.sym, node.type);
                case JCTree.JCMethodDecl node when node.sym != null && node.sym.isConstructor() ->
                        new Target(node.sym.owner.name, node.sym, node.sym.type);
                case JCTree.JCMethodDecl node -> new Target(node.name, node.sym, node.type);
                case JCTree.JCClassDecl node -> new Target(node.name, node.sym, node.type);
                default -> null;
            };
            if (target != null && target.name.contentEquals(identifier)) {
                return describe(target);
            }
        }
        return null;
    }

    private static String describe(Target target) {
        return switch (target.symbol) {
            case VarSymbol variable when !variable.type.isErroneous() -> {
                var owner = variable.owner instanceof ClassSymbol type ? type.name + "." : "";
                var value = variable.getConstantValue();
                yield Signatures.type(target.type == null ? variable.type : target.type) + " " + owner + variable.name
                        + (value == null ? "" : " = " + value);
            }
            case MethodSymbol method when !method.type.isErroneous() -> {
                var type = target.type != null && (target.type.hasTag(TypeTag.METHOD)
                        || target.type.hasTag(TypeTag.FORALL)) ? target.type : method.type;
                yield method.isConstructor()
                        ? Signatures.method(method, type)
                        : Signatures.type(type.getReturnType()) + " " + method.owner.name + "."
                                + Signatures.method(method, type);
            }
            case ClassSymbol type when !type.type.isErroneous() -> Signatures.classHeader(type);
            case null, default -> null;
        };
    }
}
