package org.teavm.javac;

import com.sun.tools.javac.code.Kinds.Kind;
import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Type;
import com.sun.tools.javac.comp.AttrContext;
import com.sun.tools.javac.comp.Env;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.TreeInfo;
import com.sun.tools.javac.util.Name;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;

final class SignatureHelpProvider {
    private static final String PLACEHOLDER = "leetsense$cursor";
    private static final int MAX_SIGNATURES = 100;

    private record Call(int argumentsStart, Symbol resolved, Collection<Members.Member> overloads) {
    }

    private final String text;
    private final int offset;
    private SnippetAnalysis analysis;
    private SourceText source;
    private List<JCTree> outwards;

    SignatureHelpProvider(String text, int offset) {
        this.text = text;
        this.offset = offset;
    }

    String provide() {
        var original = new SourceText(text);
        var argumentMissing = "(,".indexOf(original.charAt(original.previousToken(offset))) >= 0
                && "),;}\0".indexOf(original.charAt(original.nextToken(offset))) >= 0;
        var analyzed = argumentMissing
                ? text.substring(0, offset) + PLACEHOLDER + text.substring(offset)
                : text;
        analysis = SnippetAnalysis.of(analyzed);
        source = new SourceText(analyzed);
        outwards = TreePath.outwardsFrom(analysis, offset);
        for (var tree : outwards) {
            var call = callAt(tree);
            if (call != null && !call.overloads.isEmpty()) {
                return describe(call);
            }
        }
        return "{\"signatures\":[]}";
    }

    private Call callAt(JCTree tree) {
        var environment = analysis.environmentOf(TreePath.enclosingClass(outwards));
        if (tree instanceof JCTree.JCMethodInvocation invocation) {
            var argumentsStart = argumentsStart(invocation.meth);
            return argumentsStart < 0 ? null : new Call(argumentsStart, TreeInfo.symbol(invocation.meth),
                    overloads(invocation.meth, environment));
        }
        if (tree instanceof JCTree.JCNewClass creation) {
            var argumentsStart = argumentsStart(creation.clazz);
            return argumentsStart < 0 ? null : new Call(argumentsStart, creation.constructor,
                    Members.constructors(analysis, environment, constructedType(creation)));
        }
        return null;
    }

    private static Type constructedType(JCTree.JCNewClass creation) {
        if (creation.type != null && !creation.type.isErroneous()) {
            return creation.type;
        }
        var symbol = TreeInfo.symbol(creation.clazz);
        return symbol == null ? creation.clazz.type : symbol.type;
    }

    private int argumentsStart(JCTree callee) {
        for (var i = analysis.endOf(callee); i >= 0 && i < offset; i++) {
            if (source.isCode(i) && source.charAt(i) == '(') {
                return i + 1;
            }
        }
        return -1;
    }

    private Collection<Members.Member> overloads(JCTree.JCExpression callee, Env<AttrContext> environment) {
        if (callee instanceof JCTree.JCFieldAccess access && access.selected.type != null) {
            return methodsNamed(access.name, access.selected.type, environment);
        }
        if (!(callee instanceof JCTree.JCIdent identifier)) {
            return List.of();
        }
        for (var tree : outwards) {
            if (tree instanceof JCTree.JCClassDecl declaration && declaration.sym != null) {
                var type = declaration.sym.type;
                var overloads = switch (identifier.name.toString()) {
                    case "this" -> Members.constructors(analysis, environment, type);
                    case "super" -> Members.constructors(analysis, environment, analysis.types.supertype(type));
                    default -> methodsNamed(identifier.name, type, environment);
                };
                if (!overloads.isEmpty()) {
                    return overloads;
                }
            }
        }
        return List.of();
    }

    private Collection<Members.Member> methodsNamed(Name name, Type site, Env<AttrContext> environment) {
        return Members.accessible(analysis, environment, site,
                symbol -> symbol.kind == Kind.MTH && symbol.name == name);
    }

    private String describe(Call call) {
        var overloads = new ArrayList<>(call.overloads);
        overloads.sort(Comparator.comparingInt(member -> member.type().getParameterTypes().size()));
        if (overloads.size() > MAX_SIGNATURES) {
            overloads.subList(MAX_SIGNATURES, overloads.size()).clear();
        }
        var argument = argumentIndex(call.argumentsStart);
        var active = 0;
        for (var i = overloads.size() - 1; i >= 0; i--) {
            if (accepts(overloads.get(i), argument)) {
                active = i;
            }
        }
        for (var i = 0; i < overloads.size(); i++) {
            if (overloads.get(i).symbol() == call.resolved && accepts(overloads.get(i), argument)) {
                active = i;
            }
        }

        var json = new Json().beginObject().key("signatures").beginArray();
        for (var overload : overloads) {
            describe(json, overload);
        }
        var lastParameter = overloads.get(active).type().getParameterTypes().size() - 1;
        return json.endArray()
                .field("activeSignature", active)
                .field("activeParameter", Math.max(0, Math.min(argument, lastParameter)))
                .endObject().toString();
    }

    private static boolean accepts(Members.Member overload, int argument) {
        var parameters = overload.type().getParameterTypes().size();
        return argument < parameters || argument == 0 && parameters == 0
                || ((MethodSymbol) overload.symbol()).isVarArgs();
    }

    private static void describe(Json json, Members.Member overload) {
        var method = (MethodSymbol) overload.symbol();
        var parameters = Signatures.parameters(method, overload.type());
        var label = Signatures.method(method, overload.type());
        json.beginObject()
                .field("label", method.isConstructor()
                        ? label
                        : label + " : " + Signatures.type(overload.type().getReturnType()))
                .key("parameters").beginArray();
        var start = label.indexOf('(') + 1;
        for (var parameter : parameters) {
            json.beginObject().key("label").beginArray()
                    .value(start).value(start + parameter.length())
                    .endArray().endObject();
            start += parameter.length() + 2;
        }
        json.endArray().endObject();
    }

    private int argumentIndex(int argumentsStart) {
        var depth = 0;
        var index = 0;
        for (var i = argumentsStart; i < offset; i++) {
            if (!source.isCode(i)) {
                continue;
            }
            switch (source.charAt(i)) {
                case '(', '[', '{' -> depth++;
                case ')', ']', '}' -> depth--;
                case ',' -> index += depth == 0 ? 1 : 0;
                default -> {
                }
            }
        }
        return index;
    }
}
