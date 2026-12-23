package org.teavm.javac;

import com.sun.tools.javac.code.Flags;
import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.ClassSymbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Type;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import javax.tools.JavaFileObject;

final class Signatures {
    private static final Pattern QUALIFIER = Pattern.compile("(?<![\\w$])(?:[a-z_][\\w$]*\\.)+(?=[A-Z])");
    private static final Pattern CAPTURE = Pattern.compile("capture#\\d+ of ");

    static String type(Type type) {
        return unqualified(type.toString()).replace(",", ", ");
    }

    static String unqualified(String text) {
        return QUALIFIER.matcher(CAPTURE.matcher(text).replaceAll("")).replaceAll("");
    }

    static List<String> parameters(MethodSymbol method, Type type) {
        var names = declaredInSource(method) ? method.params() : null;
        var types = type.getParameterTypes();
        var result = new ArrayList<String>();
        for (var i = 0; i < types.size(); i++) {
            var label = type(types.get(i));
            if (method.isVarArgs() && i == types.size() - 1 && label.endsWith("[]")) {
                label = label.substring(0, label.length() - 2) + "...";
            }
            result.add(names == null ? label : label + " " + names.get(i).name);
        }
        return result;
    }

    static String method(MethodSymbol method, Type type) {
        var name = method.isConstructor() ? method.owner.name : method.name;
        return name + "(" + String.join(", ", parameters(method, type)) + ")";
    }

    static String classHeader(ClassSymbol symbol) {
        var flags = symbol.flags();
        var kind = (flags & Flags.ANNOTATION) != 0 ? "@interface"
                : (flags & Flags.INTERFACE) != 0 ? "interface"
                : (flags & Flags.ENUM) != 0 ? "enum"
                : (flags & Flags.RECORD) != 0 ? "record" : "class";
        return kind + " " + type(symbol.type);
    }

    private static boolean declaredInSource(Symbol symbol) {
        var file = symbol.outermostClass() == null ? null : symbol.outermostClass().sourcefile;
        return file != null && file.getKind() == JavaFileObject.Kind.SOURCE;
    }

    private Signatures() {
    }
}
