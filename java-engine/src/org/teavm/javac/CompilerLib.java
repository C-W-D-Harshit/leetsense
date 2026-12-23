package org.teavm.javac;

import java.io.IOException;
import org.teavm.jso.JSExport;
import org.teavm.jso.typedarrays.Int8Array;

public class CompilerLib {
    @JSExport
    public static void loadClassLibrary(Int8Array archive) throws IOException {
        ClassLibrary.load(archive.copyToJavaArray());
    }

    @JSExport
    public static String diagnostics(String text) {
        return SnippetAnalysis.withFlow(text).diagnosticsJson();
    }

    @JSExport
    public static String completion(String text, int offset) {
        return new CompletionProvider(text, offset).provide();
    }

    @JSExport
    public static String hover(String text, int offset) {
        return new HoverProvider(text, offset).provide();
    }

    @JSExport
    public static String signatureHelp(String text, int offset) {
        return new SignatureHelpProvider(text, offset).provide();
    }
}
