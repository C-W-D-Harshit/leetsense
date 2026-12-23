package org.teavm.javac;

final class Json {
    private static final int MAX_STRING_LENGTH = 4_000;
    private final StringBuilder output = new StringBuilder();
    private boolean separate;

    Json beginObject() {
        return open('{');
    }

    Json endObject() {
        return close('}');
    }

    Json beginArray() {
        return open('[');
    }

    Json endArray() {
        return close(']');
    }

    Json key(String name) {
        separator();
        quote(name);
        output.append(':');
        separate = false;
        return this;
    }

    Json field(String name, String value) {
        return key(name).value(value);
    }

    Json field(String name, int value) {
        return key(name).value(value);
    }

    Json value(int value) {
        separator();
        output.append(value);
        separate = true;
        return this;
    }

    Json value(String value) {
        separator();
        quote(value.length() > MAX_STRING_LENGTH ? value.substring(0, MAX_STRING_LENGTH) : value);
        separate = true;
        return this;
    }

    @Override
    public String toString() {
        return output.toString();
    }

    private Json open(char bracket) {
        separator();
        output.append(bracket);
        separate = false;
        return this;
    }

    private Json close(char bracket) {
        output.append(bracket);
        separate = true;
        return this;
    }

    private void separator() {
        if (separate) {
            output.append(',');
        }
    }

    private void quote(String value) {
        output.append('"');
        for (var i = 0; i < value.length(); i++) {
            var c = value.charAt(i);
            if (c == '"' || c == '\\') {
                output.append('\\').append(c);
            } else if (c < 0x20) {
                output.append("\\u00").append(Character.forDigit(c >> 4, 16)).append(Character.forDigit(c & 15, 16));
            } else {
                output.append(c);
            }
        }
        output.append('"');
    }
}
