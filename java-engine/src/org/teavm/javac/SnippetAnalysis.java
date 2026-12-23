package org.teavm.javac;

import com.sun.tools.javac.code.Symtab;
import com.sun.tools.javac.code.Types;
import com.sun.tools.javac.comp.AttrContext;
import com.sun.tools.javac.comp.Enter;
import com.sun.tools.javac.comp.Env;
import com.sun.tools.javac.comp.Resolve;
import com.sun.tools.javac.main.JavaCompiler;
import com.sun.tools.javac.parser.ParserFactory;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.JCTree.JCCompilationUnit;
import com.sun.tools.javac.tree.TreeInfo;
import com.sun.tools.javac.util.Context;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticListener;
import javax.tools.JavaFileManager;
import javax.tools.JavaFileObject;

final class SnippetAnalysis {
    private record Range(int start, int end) {
    }

    final String text;
    final JCCompilationUnit unit;
    final Types types;
    final Symtab symbols;
    private final Context context = new Context();
    private final FileData snippet;
    private final List<Diagnostic<? extends JavaFileObject>> diagnostics = new ArrayList<>();

    static SnippetAnalysis of(String text) {
        return new SnippetAnalysis(text, false);
    }

    static SnippetAnalysis withFlow(String text) {
        return new SnippetAnalysis(text, true);
    }

    private SnippetAnalysis(String text, boolean checkFlow) {
        this.text = text;
        snippet = new FileData(Map.of()) {
            @Override
            public boolean isNameCompatible(String simpleName, Kind kind) {
                return kind == Kind.SOURCE;
            }
        };
        snippet.path = "Solution.java";
        snippet.data = text.getBytes(StandardCharsets.UTF_8);
        context.put(DiagnosticListener.class, (DiagnosticListener<JavaFileObject>) this::collect);
        context.put(JavaFileManager.class, new FileManagerImpl(Map.of(), Map.of(), ClassLibrary.FILES, Map.of()));
        var compiler = new SnippetCompiler(context);
        unit = compiler.analyze(checkFlow);
        types = Types.instance(context);
        symbols = Symtab.instance(context);
    }

    int startOf(JCTree tree) {
        return TreeInfo.getStartPos(tree);
    }

    int endOf(JCTree tree) {
        return TreeInfo.getEndPos(tree, unit.endPositions);
    }

    Env<AttrContext> environmentOf(JCTree.JCClassDecl declaration) {
        var enter = Enter.instance(context);
        var environment = declaration == null || declaration.sym == null ? null : enter.getEnv(declaration.sym);
        return environment != null ? environment : enter.getTopLevelEnv(unit);
    }

    Resolve resolve() {
        return Resolve.instance(context);
    }

    String diagnosticsJson() {
        var json = new Json().beginArray();
        for (var diagnostic : diagnostics) {
            var range = rangeOf(diagnostic);
            json.beginObject()
                    .field("start", range.start)
                    .field("end", range.end)
                    .field("severity", diagnostic.getKind() == Diagnostic.Kind.ERROR ? 1 : 2)
                    .field("message", Signatures.unqualified(diagnostic.getMessage(Locale.ENGLISH)))
                    .endObject();
        }
        return json.endArray().toString();
    }

    private Range rangeOf(Diagnostic<?> diagnostic) {
        var start = Math.clamp(diagnostic.getStartPosition(), 0, text.length());
        var end = Math.clamp(diagnostic.getEndPosition(), start, text.length());
        var position = Math.clamp(diagnostic.getPosition(), start, end);
        var lineEnd = lineEnd(start);
        if (position > lineEnd) {
            return new Range(position, Math.min(position + 1, text.length()));
        }
        if (start < Math.min(end, lineEnd)) {
            return new Range(start, Math.min(end, lineEnd));
        }
        return start == lineEnd && start > 0
                ? new Range(start - 1, start)
                : new Range(start, Math.min(start + 1, text.length()));
    }

    private int lineEnd(int offset) {
        var end = offset;
        while (end < text.length() && text.charAt(end) != '\n' && text.charAt(end) != '\r') {
            end++;
        }
        return end;
    }

    private void collect(Diagnostic<? extends JavaFileObject> diagnostic) {
        var reportable = switch (diagnostic.getKind()) {
            case ERROR, WARNING, MANDATORY_WARNING -> true;
            case NOTE, OTHER -> false;
        };
        if (reportable && diagnostic.getSource() == snippet) {
            diagnostics.add(diagnostic);
        }
    }

    private final class SnippetCompiler extends JavaCompiler {
        SnippetCompiler(Context context) {
            super(context);
            genEndPos = true;
            syms.unnamedModule.visiblePackages = new LinkedHashMap<>();
            syms.unnamedModule.readModules = Set.of(syms.unnamedModule, syms.java_base);
            syms.java_base.complete();
            for (var export : syms.java_base.exports) {
                syms.unnamedModule.visiblePackages.put(export.packge.fullname, export.packge);
            }
        }

        JCCompilationUnit analyze(boolean checkFlow) {
            var snippetUnit = parseFiles(List.of(snippet)).head;
            var judgeUnits = parseFiles(judgeClassesMissingFrom(snippetUnit), true);
            addJudgeImports(snippetUnit);
            enterTrees(initModules(judgeUnits.prepend(snippetUnit)));
            var attributed = attribute(todo);
            if (checkFlow && log.nerrors == 0) {
                flow(attributed);
            }
            return snippetUnit;
        }

        private List<JavaFileObject> judgeClassesMissingFrom(JCCompilationUnit snippetUnit) {
            var declared = new HashSet<String>();
            for (var definition : snippetUnit.defs) {
                if (definition instanceof JCTree.JCClassDecl declaration) {
                    declared.add(declaration.name.toString());
                }
            }
            var files = new ArrayList<JavaFileObject>();
            JudgeEnvironment.CLASSES.forEach((path, source) -> {
                if (!declared.contains(path)) {
                    var file = new FileData(Map.of());
                    file.path = path + ".java";
                    file.data = source.getBytes(StandardCharsets.UTF_8);
                    files.add(file);
                }
            });
            return files;
        }

        private void addJudgeImports(JCCompilationUnit snippetUnit) {
            var imports = ParserFactory.instance(context)
                    .newParser(JudgeEnvironment.IMPORTS, false, false, false)
                    .parseCompilationUnit().defs;
            snippetUnit.defs = snippetUnit.getPackage() == null
                    ? snippetUnit.defs.prependList(imports)
                    : snippetUnit.defs.tail.prependList(imports).prepend(snippetUnit.defs.head);
        }
    }
}
