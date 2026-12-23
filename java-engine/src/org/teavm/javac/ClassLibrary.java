package org.teavm.javac;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.teavm.compiler.bootstrap.ArchiveReader;

final class ClassLibrary {
    static final Map<String, FileData> FILES = new LinkedHashMap<>();

    static void load(byte[] archive) throws IOException {
        try (var input = new ArchiveReader(new ByteArrayInputStream(archive))) {
            for (var path = input.readNext(); path != null; path = input.readNext()) {
                var file = new FileData(FILES);
                file.path = path;
                file.data = input.readData();
                file.isJavaBase = true;
                FILES.put(path, file);
            }
        }
    }

    private ClassLibrary() {
    }
}
