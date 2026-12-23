import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.lang.classfile.ClassFile;
import java.lang.classfile.attribute.ModuleAttribute;
import java.lang.constant.ModuleDesc;
import java.lang.constant.PackageDesc;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.zip.Deflater;
import java.util.zip.GZIPOutputStream;
import java.util.zip.ZipFile;

void main(String[] args) throws IOException {
    var release = Character.toString(Character.toUpperCase(Character.forDigit(Runtime.version().feature(), 36)));
    var classes = new TreeMap<String, byte[]>();
    var packages = new TreeSet<String>();
    try (var archive = new ZipFile(Path.of(System.getProperty("java.home"), "lib", "ct.sym").toFile())) {
        for (var entry : archive.stream().toList()) {
            var parts = entry.getName().split("/", 3);
            if (parts.length < 3 || !parts[0].contains(release) || !parts[1].equals("java.base")
                    || !parts[2].endsWith(".sig") || parts[2].equals("module-info.sig")) {
                continue;
            }
            var path = parts[2].substring(0, parts[2].length() - ".sig".length());
            classes.put(path + ".class", archive.getInputStream(entry).readAllBytes());
            packages.add(path.substring(0, path.lastIndexOf('/')).replace('/', '.'));
        }
    }

    var bytes = new ByteArrayOutputStream();
    try (var output = new DataOutputStream(new GZIPOutputStream(bytes) {
        {
            def.setLevel(Deflater.BEST_COMPRESSION);
        }
    })) {
        for (var entry : classes.entrySet()) {
            write(output, entry.getKey(), entry.getValue());
        }
        write(output, "module-info.class", ClassFile.of().buildModule(ModuleAttribute.of(
                ModuleDesc.of("java.base"),
                module -> packages.forEach(name -> module.exports(PackageDesc.of(name), 0)))));
    }
    Files.write(Path.of(args[0]), bytes.toByteArray());
    IO.println(classes.size() + " classes, " + bytes.size() + " bytes");
}

void write(DataOutputStream output, String path, byte[] content) throws IOException {
    output.writeUTF(path);
    output.writeInt(content.length);
    output.write(content);
}
