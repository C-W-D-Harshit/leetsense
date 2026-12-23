package org.teavm.javac;

import com.sun.source.tree.ErroneousTree;
import com.sun.source.tree.Tree;
import com.sun.source.util.TreeScanner;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.JCTree.JCClassDecl;
import java.util.ArrayList;
import java.util.List;

final class TreePath extends TreeScanner<Void, Void> {
    private final SnippetAnalysis analysis;
    private final int offset;
    private final List<JCTree> current = new ArrayList<>();
    private List<JCTree> deepest = List.of();

    static List<JCTree> outwardsFrom(SnippetAnalysis analysis, int offset) {
        var finder = new TreePath(analysis, offset);
        finder.scan(analysis.unit, null);
        return finder.deepest.reversed();
    }

    static JCClassDecl enclosingClass(List<JCTree> outwards) {
        for (var tree : outwards) {
            if (tree instanceof JCClassDecl declaration) {
                return declaration;
            }
        }
        return null;
    }

    private TreePath(SnippetAnalysis analysis, int offset) {
        this.analysis = analysis;
        this.offset = offset;
    }

    @Override
    public Void scan(Tree tree, Void unused) {
        if (tree instanceof JCTree.JCImport declaration && analysis.endOf(declaration) < 0) {
            return null;
        }
        if (!(tree instanceof JCTree node)) {
            return null;
        }
        var start = analysis.startOf(node);
        var end = analysis.endOf(node);
        var isUnit = node == analysis.unit;
        if (!isUnit && start >= 0 && (offset < start || end >= 0 && offset > end)) {
            return null;
        }
        current.add(node);
        if ((isUnit || start >= 0 && end >= 0) && current.size() > deepest.size()) {
            deepest = List.copyOf(current);
        }
        super.scan(tree, null);
        current.removeLast();
        return null;
    }

    @Override
    public Void visitErroneous(ErroneousTree tree, Void unused) {
        return scan(tree.getErrorTrees(), null);
    }
}
