package io.github.peeves2020.lastrampart;
import com.sun.net.httpserver.*; import java.io.*; import java.net.*; import java.nio.file.*; import java.security.*;
public class UpdaterTest {
  static byte[] body; static String meta; static void is(Object a, Object b, String m){ if(!a.equals(b)) throw new AssertionError(m+": wanted "+b+", got "+a); System.out.println("ok  "+m); }
  static void serve(int v, String html, String sha) throws Exception { body=html.getBytes("UTF-8"); StringBuilder h=new StringBuilder(); for(byte x:MessageDigest.getInstance("SHA-256").digest(body)) h.append(String.format("%02x",x)); meta="{\n \"version\": "+v+",\n \"minShell\": 1,\n \"shell\": 1,\n \"notes\": \"hi\",\n \"sha256\": \""+(sha==null?h:sha)+"\"\n}"; }
  public static void main(String[] a) throws Exception { try { run(); } catch (Throwable t) { t.printStackTrace(); System.exit(1); } System.exit(0); }
  static void run() throws Exception {
    HttpServer s=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0); s.createContext("/",x->{byte[] b=x.getRequestURI().getPath().endsWith("json")?meta.getBytes():body; x.sendResponseHeaders(200,b.length); x.getResponseBody().write(b); x.close();}); s.start();
    String base="http://127.0.0.1:"+s.getAddress().getPort()+"/"; File d=Files.createTempDirectory("u").toFile();
    is(new Updater(d,1).choose(),0,"first run uses the built-in game");
    serve(1,"one",null); is(new Updater(d,1).check(base,1,0),"","same version: nothing to do");
    serve(2,"two",null); is(new Updater(d,1).check(base,1,0),"game","newer version is fetched"); is(new String(Files.readAllBytes(new File(d,"v2.html").toPath())),"two","file saved intact");
    Updater u=new Updater(d,1); is(u.choose(),2,"next start runs version 2"); u.confirm(2);
    for(int i=0;i<6;i++) is(new Updater(d,1).choose(),2,"quick open and close keeps version 2");
    serve(3,"three","0".repeat(64)); boolean no=false; try{new Updater(d,1).check(base,1,2);}catch(IOException e){no=true;} is(no,true,"damaged download is refused"); is(new File(d,"v3.html").exists(),false,"damaged file not kept");
    serve(3,"broken",null); is(new Updater(d,1).check(base,1,2),"game","version 3 fetched");
    for(int i=0;i<6;i++) is(new Updater(d,1).choose(),3,"version 3 tried, never starts"); is(new Updater(d,1).choose(),2,"falls back to version 2"); is(new Updater(d,1).check(base,1,2),"","broken version 3 is not fetched again");
    serve(4,"four",null); is(new Updater(d,1).check(base,1,2),"game","fixed version 4 fetched"); u=new Updater(d,1); is(u.choose(),4,"runs version 4"); u.confirm(4); is(new File(d,"v2.html").exists(),true,"keeps one older copy");
    meta=meta.replace("\"shell\": 1","\"shell\": 2"); is(new Updater(d,1).check(base,1,4),"app","new app version is announced");
    s.createContext("/none/",x->{x.sendResponseHeaders(404,-1); x.close();}); boolean threw=false; try{new Updater(d,1).check(base+"none/",1,4);}catch(IOException e){threw=true;} is(threw,true,"update folder missing (404): stops quietly"); is(new Updater(d,1).choose(),4,"and the installed game still runs");
    is(new Updater(d,1).check(new String[]{base+"none/",base},1,4),"app","first address fails: the second one is asked");
    File g=Files.createTempDirectory("u").toFile(); serve(5,"five",null); is(new Updater(g,1).check(base,1,0),"game","version 5 fetched"); u=new Updater(g,1); is(u.choose(),5,"runs version 5"); u.confirm(5);
    is(new Updater(g,3).choose(),5,"new app with an older built-in game keeps the newer download"); is(new Updater(g,5).choose(),0,"new app with the same game uses its own"); is(new File(g,"v5.html").exists(),false,"and removes the old download");
    Thread[] ts=new Thread[4]; serve(6,"six",null); Updater w=new Updater(g,5); for(int i=0;i<4;i++){ts[i]=new Thread(()->{try{w.check(base,1,0);}catch(Exception x){throw new RuntimeException(x);}});ts[i].start();} for(Thread t:ts)t.join();
    is(new String(Files.readAllBytes(new File(g,"v6.html").toPath())),"six","four downloads at once leave one good copy"); int parts=0; for(String n:g.list()) if(n.endsWith(".part")) parts++; is(parts,0,"and no scraps");
    s.stop(0);  try{new Updater(d,1).check(base,1,4);}catch(IOException e){System.out.println("ok  offline: carries on");}
  }}
