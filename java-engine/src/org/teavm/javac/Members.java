package org.teavm.javac;

import com.sun.tools.javac.code.Flags;
import com.sun.tools.javac.code.Kinds.Kind;
import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Type;
import com.sun.tools.javac.code.TypeTag;
import com.sun.tools.javac.comp.AttrContext;
import com.sun.tools.javac.comp.Env;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.function.Predicate;

final class Members {
    record Member(Symbol symbol, Type type) {
    }

    static Collection<Member> accessible(SnippetAnalysis analysis, Env<AttrContext> environment, Type receiver,
            Predicate<Symbol> filter) {
        var types = analysis.types;
        var site = types.skipTypeVars(types.cvarUpperBound(receiver), true);
        if (!site.hasTag(TypeTag.CLASS) || site.isErroneous() && site.tsym.type.isErroneous()) {
            return List.of();
        }
        var resolve = analysis.resolve();
        var members = new LinkedHashMap<String, Member>();
        for (var symbol : types.membersClosure(site, false).getSymbols()) {
            if ((symbol.flags() & Flags.SYNTHETIC) != 0
                    || symbol.name.isEmpty()
                    || symbol.name.toString().startsWith("<")
                    || !filter.test(symbol)
                    || isUninheritedInterfaceStatic(symbol, site)
                    || !resolve.isAccessible(environment, site, symbol)) {
                continue;
            }
            var member = new Member(symbol, symbol.kind == Kind.TYP ? symbol.type : types.memberType(site, symbol));
            var key = symbol instanceof MethodSymbol method
                    ? symbol.name + types.erasure(member.type).getParameterTypes().toString()
                    : symbol.name.toString();
            members.merge(key, member, (known, candidate) ->
                    candidate.symbol.owner.isSubClass(known.symbol.owner, types) ? candidate : known);
        }
        return members.values();
    }

    static List<Member> constructors(SnippetAnalysis analysis, Env<AttrContext> environment, Type site) {
        var result = new ArrayList<Member>();
        if (site == null || !site.hasTag(TypeTag.CLASS) || site.tsym.type.isErroneous()) {
            return result;
        }
        for (var symbol : site.tsym.members().getSymbolsByName(site.tsym.name.table.names.init)) {
            if ((symbol.flags() & Flags.SYNTHETIC) == 0
                    && analysis.resolve().isAccessible(environment, site, symbol)) {
                result.add(new Member(symbol, analysis.types.memberType(site, symbol)));
            }
        }
        return result;
    }

    private static boolean isUninheritedInterfaceStatic(Symbol symbol, Type site) {
        return symbol.kind == Kind.MTH && symbol.isStatic() && symbol.owner.isInterface() && symbol.owner != site.tsym;
    }

    private Members() {
    }
}
