package org.teavm.javac;

import java.util.BitSet;

final class SourceText {
    private final String text;
    private final BitSet code = new BitSet();

    SourceText(String text) {
        this.text = text;
        var i = 0;
        while (i < text.length()) {
            var end = literalOrCommentEnd(i);
            if (end == i) {
                code.set(i++);
            } else {
                i = end;
            }
        }
    }

    boolean isCode(int offset) {
        return code.get(offset);
    }

    int identifierStart(int offset) {
        var start = offset;
        while (start > 0 && code.get(start - 1) && Character.isJavaIdentifierPart(text.charAt(start - 1))) {
            start--;
        }
        return start;
    }

    int identifierEnd(int offset) {
        var end = offset;
        while (end < text.length() && code.get(end) && Character.isJavaIdentifierPart(text.charAt(end))) {
            end++;
        }
        return end;
    }

    int previousToken(int offset) {
        var i = offset - 1;
        while (i >= 0 && (isComment(i) || Character.isWhitespace(text.charAt(i)))) {
            i--;
        }
        return i;
    }

    int nextToken(int offset) {
        var i = offset;
        while (i < text.length() && (isComment(i) || Character.isWhitespace(text.charAt(i)))) {
            i++;
        }
        return i;
    }

    char charAt(int offset) {
        return offset >= 0 && offset < text.length() ? text.charAt(offset) : '\0';
    }

    boolean lineEndsBeforeNextToken(int offset) {
        return text.substring(offset, nextToken(offset)).indexOf('\n') >= 0 || nextToken(offset) == text.length();
    }

    private final BitSet comments = new BitSet();

    private boolean isComment(int offset) {
        return comments.get(offset);
    }

    private int literalOrCommentEnd(int start) {
        if (text.startsWith("//", start)) {
            var newline = text.indexOf('\n', start);
            return markComment(start, newline < 0 ? text.length() : newline);
        }
        if (text.startsWith("/*", start)) {
            var close = text.indexOf("*/", start + 2);
            return markComment(start, close < 0 ? text.length() : close + 2);
        }
        if (text.startsWith("\"\"\"", start)) {
            for (var i = start + 3; i < text.length(); i++) {
                if (text.charAt(i) == '\\') {
                    i++;
                } else if (text.startsWith("\"\"\"", i)) {
                    return i + 3;
                }
            }
            return text.length();
        }
        var quote = text.charAt(start);
        if (quote != '"' && quote != '\'') {
            return start;
        }
        for (var i = start + 1; i < text.length(); i++) {
            var c = text.charAt(i);
            if (c == '\\') {
                i++;
            } else if (c == quote) {
                return i + 1;
            } else if (c == '\n') {
                return i;
            }
        }
        return text.length();
    }

    private int markComment(int start, int end) {
        comments.set(start, end);
        return end;
    }
}
