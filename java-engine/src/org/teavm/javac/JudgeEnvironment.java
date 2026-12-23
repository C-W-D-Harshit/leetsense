package org.teavm.javac;

import java.util.LinkedHashMap;
import java.util.Map;

final class JudgeEnvironment {
    static final String IMPORTS = """
            import java.io.*;
            import java.math.*;
            import java.text.*;
            import java.time.*;
            import java.util.*;
            import java.util.concurrent.*;
            import java.util.concurrent.atomic.*;
            import java.util.concurrent.locks.*;
            import java.util.function.*;
            import java.util.regex.*;
            import java.util.stream.*;
            import javafx.util.*;
            """;

    static final Map<String, String> CLASSES = new LinkedHashMap<>();

    static {
        CLASSES.put("ListNode", """
                public class ListNode {
                    public int val;
                    public ListNode next;
                    public ListNode() {}
                    public ListNode(int val) {}
                    public ListNode(int val, ListNode next) {}
                }
                """);
        CLASSES.put("TreeNode", """
                public class TreeNode {
                    public int val;
                    public TreeNode left;
                    public TreeNode right;
                    public TreeNode() {}
                    public TreeNode(int val) {}
                    public TreeNode(int val, TreeNode left, TreeNode right) {}
                }
                """);
        CLASSES.put("Node", """
                public class Node {
                    public int val;
                    public Node next;
                    public Node prev;
                    public Node child;
                    public Node left;
                    public Node right;
                    public Node parent;
                    public Node random;
                    public java.util.List<Node> neighbors;
                    public java.util.List<Node> children;
                    public Node() {}
                    public Node(int val) {}
                    public Node(int val, java.util.List<Node> adjacent) {}
                    public Node(int val, java.util.ArrayList<Node> adjacent) {}
                    public Node(int val, Node left, Node right) {}
                    public Node(int val, Node left, Node right, Node next) {}
                    public Node(int val, Node prev, Node next, Node child, Node other) {}
                }
                """);
        CLASSES.put("javafx/util/Pair", """
                package javafx.util;
                public class Pair<K, V> implements java.io.Serializable {
                    public Pair(K key, V value) {}
                    public K getKey() { return null; }
                    public V getValue() { return null; }
                }
                """);
    }

    private JudgeEnvironment() {
    }
}
