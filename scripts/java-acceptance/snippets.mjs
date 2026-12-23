export const validSnippets = {
  twoSum: 'class Solution { public int[] twoSum(int[] n,int t){Map<Integer,Integer> m=new HashMap<>();for(int i=0;i<n.length;i++){if(m.containsKey(t-n[i]))return new int[]{m.get(t-n[i]),i};m.put(n[i],i);}return new int[0];} }',
  pq: 'class Solution { int f(int[][] a){PriorityQueue<int[]> q=new PriorityQueue<>((x,y)->Integer.compare(x[0],y[0]));for(int[] r:a)q.offer(r);Arrays.sort(a,Comparator.comparingInt(r->r[1]));return q.poll()[0];} }',
  treemap: 'class Solution { int f(){TreeMap<Integer,Integer> t=new TreeMap<>(Collections.reverseOrder());t.merge(1,1,Integer::sum);return t.floorKey(3)+t.ceilingEntry(2).getValue()+t.headMap(3,true).size()+t.pollFirstEntry().getKey();} }',
  treeset: 'class Solution { int f(){TreeSet<Integer> t=new TreeSet<>();return t.lower(1)+t.higher(2)+t.descendingSet().first()+t.subSet(1,true,4,false).size();} }',
  streams: 'class Solution { List<List<String>> f(String[] s){return new ArrayList<>(Arrays.stream(s).collect(Collectors.groupingBy(x->{char[] c=x.toCharArray();Arrays.sort(c);return new String(c);})).values());} }',
  streams2: 'class Solution { int[] f(int[] a){return IntStream.range(0,a.length).boxed().sorted((x,y)->a[y]-a[x]).mapToInt(Integer::intValue).toArray();} }',
  counting: 'class Solution { Map<Integer,Long> f(int[] a){return Arrays.stream(a).boxed().collect(Collectors.groupingBy(Function.identity(),TreeMap::new,Collectors.counting()));} }',
  summary: 'class Solution { int f(int[] a){return Arrays.stream(a).summaryStatistics().getMax()+Arrays.stream(a).max().getAsInt()+(int)Arrays.stream(a).average().orElse(0);} }',
  joining: `class Solution { String f(List<String> a){return a.stream().filter(x->!x.isEmpty()).map(String::toUpperCase).collect(Collectors.joining(","));} }`,
  toMap: 'class Solution { Map<String,Integer> f(List<String> a){return a.stream().collect(Collectors.toMap(x->x,String::length,(x,y)->x,LinkedHashMap::new));} }',
  partition: 'class Solution { int f(List<Integer> a){return a.stream().collect(Collectors.partitioningBy(x->x>1)).get(true).stream().mapToInt(x->x).sum();} }',
  flat: 'class Solution { List<Integer> f(List<List<Integer>> a){return a.stream().flatMap(List::stream).distinct().limit(3).toList();} }',
  sb: `class Solution { String f(String s){StringBuilder b=new StringBuilder(s);b.insert(0,"x").deleteCharAt(0).setCharAt(0,(char)97);b.setLength(1);return b.reverse().toString();} }`,
  strings: `class Solution { String f(String s){String[] p=s.trim().split("\\\\s+");return String.join(" ",p)+s.repeat(2)+s.strip()+s.chars().filter(Character::isLetterOrDigit).count()+String.valueOf(p[0].toCharArray(),0,1)+s.replaceAll("a","b")+String.format("%02d",3)+s.isBlank()+s.compareTo("a");} }`,
  deque: 'class Solution { int f(){Deque<Integer> d=new ArrayDeque<>();d.offerLast(1);d.push(2);return d.pollLast()+d.peekFirst();} }',
  bits: `class Solution { int f(int n){return Integer.bitCount(n)+Integer.highestOneBit(n)+Integer.numberOfTrailingZeros(n)+Integer.reverse(n)+Long.numberOfLeadingZeros(3L)+Integer.parseInt("11",2)+Integer.toBinaryString(n).length();} }`,
  math: 'class Solution { double f(){return Math.floorMod(-1,3)+Math.hypot(1,2)+Math.cbrt(8)+Math.addExact(1,2)+Math.floorDiv(3,2)+Math.log10(3)+Math.ceil(2.1)+Math.multiplyExact(2L,3L)+Math.clamp(5L,1,3);} }',
  bigint: `class Solution { String f(){return new BigInteger("12").add(BigInteger.ONE).modPow(BigInteger.TWO,BigInteger.TEN).gcd(BigInteger.valueOf(3)).toString()+new BigDecimal("1.2").setScale(1,RoundingMode.HALF_UP);} }`,
  bitset: 'class Solution { int f(){BitSet b=new BitSet(9);b.set(1);return b.nextSetBit(0)+b.cardinality()+b.nextClearBit(0);} }',
  lhm: 'class LRUCache extends LinkedHashMap<Integer,Integer>{int c;LRUCache(int c){super(c,0.75F,true);this.c=c;}@Override protected boolean removeEldestEntry(Map.Entry<Integer,Integer> e){return size()>c;}}',
  concurrent: 'import java.util.concurrent.*;import java.util.concurrent.atomic.*;import java.util.concurrent.locks.*;class Foo{Semaphore s=new Semaphore(0);CountDownLatch l=new CountDownLatch(1);ReentrantLock k=new ReentrantLock();Condition c=k.newCondition();AtomicInteger a=new AtomicInteger();CyclicBarrier b=new CyclicBarrier(2);BlockingQueue<Integer> q=new LinkedBlockingQueue<>();ConcurrentHashMap<Integer,Integer> m=new ConcurrentHashMap<>();void f(Runnable r)throws InterruptedException{s.acquire();r.run();l.countDown();synchronized(this){notifyAll();wait();}a.incrementAndGet();}}',
  records: 'class Solution { record P(int x,int y){} int f(Object o){return switch(o){case P(int x,int y) when x>0->x+y;case Integer i->i;default->0;};} }',
  varText: `class Solution { int f(){var s="""
  hi
  """;var l=List.of(1,2);var m=Map.of("a",1);return s.length()+l.get(0)+m.getOrDefault("b",2);} }`,
  arrays: 'class Solution { void f(int[] a,Integer[] b){Arrays.fill(a,1);Arrays.binarySearch(a,2);Arrays.copyOfRange(a,0,1);Arrays.asList(b);Arrays.equals(a,a);Arrays.hashCode(a);Arrays.deepToString(new int[1][1]);Arrays.setAll(a,i->i);Arrays.sort(b,Collections.reverseOrder());Arrays.parallelPrefix(a,Integer::sum);Arrays.mismatch(a,a);} }',
  comparators: `class Solution { void f(List<String> l){l.sort(Comparator.comparing(String::length).thenComparing(Comparator.naturalOrder()).reversed());l.removeIf(String::isEmpty);l.replaceAll(String::trim);Collections.swap(l,0,1);Collections.shuffle(l);Collections.frequency(l,"a");Collections.nCopies(3,"a");Collections.unmodifiableList(l);} }`,
  random: 'class Solution { int f(){return new Random().nextInt(3)+(int)(Math.random()*4)+java.util.concurrent.ThreadLocalRandom.current().nextInt(1,4);} }',
  iter: 'class It implements Iterator<Integer>{Iterator<Integer> i;Integer n;public Integer next(){return i.next();}public boolean hasNext(){return i.hasNext();}}',
  funcs: 'class Solution { int f(){BiFunction<Integer,Integer,Integer> g=(a,b)->a+b;IntBinaryOperator h=Math::max;Supplier<Integer> s=()->1;UnaryOperator<Integer> u=x->x;ToIntFunction<String> t=String::length;IntPredicate p=x->x>1;return g.andThen(x->x+1).apply(1,2)+h.applyAsInt(1,2);} }',
  optional: 'class Solution { int f(Optional<Integer> o){return o.map(x->x+1).filter(x->x>1).orElseGet(()->3)+Objects.hash(1,2)+(Objects.equals(1,2)?1:0);} }',
  seq21: `class Solution { int f(List<Integer> l,LinkedHashSet<Integer> s){return l.getLast()+l.reversed().get(0)+s.removeFirst()+new StringBuilder().repeat("a",2).length();} }`,
  scanner: `class Solution { void f(){Scanner s=new Scanner(System.in);s.nextInt();System.out.printf("%d%n",1);} }`,
  enumMap: `class Solution { enum E{A,B} int f(){EnumMap<E,Integer> m=new EnumMap<>(E.class);return m.size()+EnumSet.allOf(E.class).size()+E.valueOf("A").ordinal();} }`,
  regex: `import java.util.regex.*;class Solution { int f(String s){Matcher m=Pattern.compile("a(b)").matcher(s);while(m.find())m.group(1);return m.end();} }`,
  time: `import java.time.*;import java.time.temporal.*;class Solution { long f(){return ChronoUnit.DAYS.between(LocalDate.of(2020,1,1),LocalDate.parse("2020-01-02"))+LocalDate.now().getDayOfWeek().getValue();} }`,
  text: `import java.text.*;class Solution { String f()throws Exception{return new DecimalFormat("0.00").format(1.2)+new SimpleDateFormat("yyyy").format(new Date());} }`,
  stringtok: `class Solution { String f(){StringTokenizer t=new StringTokenizer("a b");return t.nextToken()+new StringJoiner(",").add("x")+new String("a").intern()+"a".indexOf("a",1)+UUID.randomUUID()+Long.toHexString(1L)+Integer.toString(4,3)+Integer.MAX_VALUE+Character.getNumericValue('1')+Integer.compareUnsigned(1,2)+Integer.parseUnsignedInt("1")+Long.compare(1,2);} }`,
  threads: 'import java.util.concurrent.*;class Solution { void f()throws Exception{ExecutorService e=Executors.newFixedThreadPool(2);Future<Integer> x=e.submit(()->1);x.get();CompletableFuture.supplyAsync(()->1).join();Thread t=new Thread(()->{});t.start();t.join();} }',
  'java 25 patterns and module imports': `import module java.base;
class Solution { List<Integer> l = new ArrayList<>(); int f(Object o) { return switch (o) { case Integer i when i > 0 -> i; case String _ -> 1; default -> 0; }; } }`,
  'judge classes without imports': 'class Solution { Node f(ListNode a, TreeNode b, Node c) { return new Node(a.val + b.left.val, c.neighbors); } }',
  'user-declared judge classes': `class ListNode { int value; } class Pair { int a; Pair(int a) { this.a = a; } }
public class Main { int f() { return new Pair(new ListNode().value).a; } }`,
  'explicit pair import': `import javafx.util.Pair;
class Solution { Pair<Integer, String> p = new Pair<>(1, "a"); }`,
  'generic varargs': `class Solution { <T> int f(T... xs) { return xs.length; } int g() { return f(1, 2) + f("a"); } }`,
  'empty document': '',
  'deprecated and unchecked code': 'class Solution { Integer x = new Integer(3); List raw = new ArrayList(); void f() { raw.add(1); } }',
};

export const invalidSnippets = {
  'type mismatch and unknown members': {
    source: `class Solution {
    int f(int[] nums) {
        List<Integer> l = new ArrayList<>();
        String s = nums.length;
        l.shove(1);
        return foo;
    }
}`,
    expected: [
      [3, 19, 30, 'incompatible types: int cannot be converted to String'],
      [4, 8, 15, 'cannot find symbol'],
      [5, 15, 18, 'cannot find symbol'],
    ],
  },
  'missing semicolon': {
    source: `class Solution {
    int f() {
        int x = 1
        return x;
    }
}`,
    expected: [
      [2, 16, 17, '\';\' expected'],
    ],
  },
  'type error survives a syntax error': {
    source: `class Solution {
    void f(int[] nums) {
        String bad = nums.length;
        nums.
    }
}`,
    expected: [
      [3, 12, 13, '<identifier> expected'],
      [3, 8, 13, 'not a statement'],
      [2, 21, 32, 'incompatible types: int cannot be converted to String'],
    ],
  },
  'missing return': {
    source: `class Solution {
    int f() {
    }
}`,
    expected: [
      [2, 4, 5, 'missing return statement'],
    ],
  },
  'uninitialized variable': {
    source: `class Solution {
    int f() {
        int y;
        return y;
    }
}`,
    expected: [
      [3, 15, 16, 'variable y might not have been initialized'],
    ],
  },
  'unicode before the error': {
    source: `class Solution {
    String s = "é😀"; int x = "";
}`,
    expected: [
      [1, 30, 32, 'incompatible types: String cannot be converted to int'],
    ],
  },
  'judge classes survive a syntax error': {
    source: `class Solution {
    int f(ListNode h) {
        int x = 1
        return h.next.val;
    }
}`,
    expected: [
      [2, 16, 17, '\';\' expected'],
    ],
  },
};
