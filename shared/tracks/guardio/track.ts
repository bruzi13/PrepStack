// The Guardio interview track: modules, the 4-day sprint, mock interviews and the cheat sheet.
// The lessons themselves live in ./lessons (loaded only by the server and the demo engine).
// Nothing here describes Guardio's real architecture: every scenario is a hypothetical high-scale security product.
import type { AuthoredTrack } from "../types";

export const GUARDIO_TRACK: AuthoredTrack = {
  id: "guardio",
  trackColumn: "guardio",
  title: "Guardio — High Scale Backend & System Design",
  subtitle: "הכנה לראיון Backend ברמת Mid, עם שאלות בעומק של Senior. המסלול עובר על Rate Limiting, סקייל, אמינות, דאטהבייסים תחת עומס ושיטת העבודה בראיון System Design.",
  modules: [
    {
      id: "m1", title: "מודול 1 · Rate Limiting", why: "הנושא שהמגייסת ציינה במפורש. צפו לשאלת תכנון מלאה ולשאלות המשך עמוקות על Redis, אטומיות וכשלים.",
      lessons: [
        { key: "rl-why", title: "למה Rate Limiting: על מה מגינים, את מי סופרים ומה הלקוח מקבל", description: "Rate Limiting מול Throttling ו-Load Shedding, לפי מה מגבילים (User, IP, API Key, Tenant), Global מול Per-user, HTTP 429 ו-Retry-After, Gateway מול Application Layer.", kind: "concept", minutes: 50, priority: 1 },
        { key: "rl-algorithms", title: "חמשת האלגוריתמים: איך כל אחד סופר, ומה הוא מקריב", description: "Fixed Window, Sliding Window Log, Sliding Window Counter, Token Bucket ו-Leaky Bucket: Bursts, Fairness, Precision, Memory ו-Performance.", kind: "concept", minutes: 55, priority: 1 },
        { key: "rl-distributed", title: "Rate Limiting מבוזר עם Redis: race conditions, אטומיות ו-Lua", description: "Counters משותפים, Race Conditions בין שרתים, INCR/EXPIRE, Lua Scripts, שעונים, ו-Local + Global hybrid.", kind: "concept", minutes: 55, priority: 1 },
        { key: "rl-scale-failure", title: "כשה-limiter עצמו בבעיה: Redis איטי, Fail Open/Closed, מפתחות חמים ו-Multi-region", description: "Hot Keys ו-Bottlenecks ב-Redis, Sharding ו-Replication, מה קורה כש-Redis נופל, Fail Open מול Fail Closed, ו-Consistency בין Regions.", kind: "concept", minutes: 55, priority: 1 },
        { key: "rl-design", title: "תרגיל תכנון: Distributed Rate Limiter מקצה לקצה", description: "תכנון מלא: אלגוריתם, מיקום האכיפה, Storage, Consistency, Latency, Failure Handling ו-Scaling.", kind: "design", minutes: 75, priority: 1 },
      ],
    },
    {
      id: "m2", title: "מודול 2 · High Scale Architecture", why: "איך מעריכים עומס, מוצאים את צוואר הבקבוק ומגדילים מערכת בלי שהיא תקרוס תחת עומס יתר.",
      lessons: [
        { key: "hs-latency-capacity", title: "Throughput, Latency, P99 ו-Capacity Planning: לחשוב במספרים", description: "RPS/QPS, Little's Law, Percentiles, הערכת עומסים מהירה, Load Testing ו-Performance Testing.", kind: "concept", minutes: 55, priority: 1 },
        { key: "hs-scaling-lb", title: "Scaling ו-Load Balancing: איך שרתים באמת חולקים עבודה", description: "Horizontal מול Vertical, אלגוריתמי Load Balancing, L4 מול L7, Stateless ו-Sticky Sessions, Auto Scaling, API Gateway, Reverse Proxy ו-CDN.", kind: "concept", minutes: 55, priority: 1 },
        { key: "hs-caching", title: "Caching בסקייל: אסטרטגיות, Invalidation ו-Stampede", description: "Cache Aside, Write Through, Write Behind, Invalidation, TTL, Cache Stampede, Hot Keys ו-Thundering Herd.", kind: "concept", minutes: 60, priority: 1 },
        { key: "hs-overload", title: "עומס יתר: Backpressure, Load Shedding ו-Graceful Degradation", description: "מה עושים כשהביקוש גדול מהקיבולת, איך מזהים Bottleneck ואיך נכשלים בצורה מבוקרת.", kind: "concept", minutes: 60, priority: 1 },
        { key: "hs-design", title: "תרגיל תכנון: API ל-50,000 בקשות בשנייה עם latency נמוך", description: "תכנון API לבדיקת מוניטין של URL בסקייל גבוה, עם הערכת קיבולת, Caching ותוכנית לעומס יתר.", kind: "design", minutes: 75, priority: 1 },
      ],
    },
    {
      id: "m3", title: "מודול 3 · Distributed Systems & Reliability", why: "מערכת אבטחה מעבדת זרם אירועים שלא נגמר. צריך לדעת מה קורה כש-Worker נופל באמצע.",
      lessons: [
        { key: "rel-queues", title: "Queues ו-Event-driven: Workers, Consumer Groups ו-Delivery Semantics", description: "Sync מול Async, SQS/Kafka/RabbitMQ, Consumer Groups, At Most/At Least/Exactly Once וההסתייגויות, Dead Letter Queues.", kind: "concept", minutes: 60, priority: 1 },
        { key: "rel-retries", title: "Timeouts, Retries ו-Idempotency: לנסות שוב בלי לעשות פעמיים", description: "איך מנסים שוב בלי להפיל את המערכת, איך בוחרים Timeout, ואיך מוודאים שעיבוד כפול לא גורם נזק.", kind: "concept", minutes: 60, priority: 1 },
        { key: "rel-resilience", title: "כשלים חלקיים: Eventual Consistency, Leases ו-Observability", description: "בידוד כשלים, Eventual Consistency, תיאום מבוזר (Leases, Fencing) ו-Observability: Metrics, Tracing, Logging.", kind: "concept", minutes: 60, priority: 2 },
        { key: "rel-design", title: "תרגיל תכנון: Event Pipeline אמין למיליוני אירועים ביום", description: "Pipeline שמעבד אירועי אבטחה, שורד נפילות של Workers ולא מאבד ולא מכפיל תוצאות.", kind: "design", minutes: 75, priority: 1 },
      ],
    },
    {
      id: "m4", title: "מודול 4 · Databases Under Load", why: "רוב צווארי הבקבוק האמיתיים נגמרים בדאטהבייס. צפו לשאלות על אינדקסים, נעילות ו-Sharding.",
      lessons: [
        { key: "db-modeling", title: "SQL מול NoSQL, Indexes, N+1 ו-Connection Pooling", description: "בחירת Storage לפי Access Pattern, Data Modeling at Scale, אינדקסים, אופטימיזציית שאילתות ו-Connection Pools.", kind: "concept", minutes: 60, priority: 2 },
        { key: "db-transactions", title: "Transactions, Isolation Levels ו-Locking", description: "אנומליות, רמות Isolation, Optimistic מול Pessimistic Locking ו-Deadlocks.", kind: "concept", minutes: 60, priority: 2 },
        { key: "db-scale", title: "Replication, Read Replicas, Sharding ו-Hot Partitions", description: "Replication lag, Read-your-writes, Partitioning, בחירת Shard Key, Hot Partitions ומודלי Consistency.", kind: "concept", minutes: 60, priority: 2 },
        { key: "db-design", title: "תרגיל תכנון: ארכיטקטורת נתונים High-throughput לפלטפורמת אבטחה", description: "ארכיטקטורת נתונים לאירועי אבטחה: כתיבה מהירה, שאילתות לפי לקוח וזמן, ושמירה ארוכת טווח.", kind: "design", minutes: 75, priority: 2 },
      ],
    },
    {
      id: "m5", title: "מודול 5 · Backend System Design Interview", why: "הידע לא שווה הרבה אם לא מציגים אותו בסדר. כאן לומדים להוביל את הדיון ולהגן על החלטות.",
      lessons: [
        { key: "sd-method", title: "שיטת העבודה בראיון System Design: מהבהרה ועד ארכיטקטורה", description: "עשרת השלבים: שאלות הבהרה, Functional ו-Non-functional Requirements, Capacity Estimation, High-level Architecture, רכיבים ו-Data Flow. עם תשובות חלשות מול חזקות.", kind: "concept", minutes: 60, priority: 1 },
        { key: "sd-defend", title: "להגן על התכנון: Bottlenecks, כשלים ושאלות המשך", description: "איך מזהים את החלק המסוכן בתכנון, מנתחים תרחישי כשל, מציגים Trade-offs ועונים כשהמראיין משנה דרישות.", kind: "concept", minutes: 60, priority: 1 },
      ],
    },
    {
      id: "exam", title: "מבחן מסכם", why: "בודק הבנה אמיתית: בחירה לפי אילוצים, זיהוי Bottlenecks, ניתוח כשלים ותרחיש System Design.",
      lessons: [
        { key: "final-exam", title: "מבחן מסכם: High Scale Backend ברמת Mid/Senior", description: "שאלות הבנה, ארכיטקטורה, בחירת פתרון לפי אילוצים, Bottlenecks, תרחישי כשל ותרחיש System Design מלא.", kind: "concept", minutes: 45, priority: 1 },
      ],
    },
  ],
  sprint: {
    title: "Guardio Interview Sprint",
    note: "שישה ימים עד הראיון ביום ראשון 6.12: בערך שעתיים של לימוד עומק ועוד 60–90 דקות תרגול ביום, והפסקה של 10–15 דקות אחרי כל בלוק. היום האחרון קל יותר בכוונה: תרגיל תכנון אחד, חזרה ודף סיכום, בלי חומר חדש. כל תרגילי התכנון משובצים.",
    days: [
      {
        date: "2026-11-30", title: "יום 1 · Rate Limiting", goal: "בסוף היום: לבחור אלגוריתם ולהצדיק אותו, להסביר למה INCR ואחריו EXPIRE זה באג, ולתכנן limiter מבוזר עם מדיניות כשל.",
        items: [
          { kind: "lesson", label: "למה Rate Limiting: על מה מגינים, את מי סופרים ומה הלקוח מקבל (3 יחידות)", minutes: 50, ref: "rl-why" },
          { kind: "lesson", label: "חמשת האלגוריתמים: איך כל אחד סופר, ומה הוא מקריב (3 יחידות, עם הדמיה)", minutes: 55, ref: "rl-algorithms" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "lesson", label: "Rate Limiting מבוזר עם Redis: race conditions, אטומיות ו-Lua (3 יחידות)", minutes: 55, ref: "rl-distributed" },
          { kind: "lesson", label: "כשה-limiter עצמו בבעיה: Redis איטי, Fail Open/Closed, מפתחות חמים (3 יחידות)", minutes: 55, ref: "rl-scale-failure" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "exercise", label: "תרגיל תכנון: Rate Limiter מקצה לקצה (שיטה על מערכת לדוגמה, ואז 35 דקות כתיבה)", minutes: 75, ref: "rl-design" },
        ],
      },
      {
        date: "2026-12-01", title: "יום 2 · High Scale", goal: "בסוף היום: להעריך עומס בתוך דקה, לזהות את ה-Bottleneck הראשון ולהציע Caching עם הגנה מ-Stampede.",
        items: [
          { kind: "review", label: "תרגול יומי ומחברת טעויות (שאלות מאתמול)", minutes: 15 },
          { kind: "lesson", label: "Throughput, Latency, P99 ו-Capacity Planning (3 יחידות)", minutes: 55, ref: "hs-latency-capacity" },
          { kind: "lesson", label: "Scaling ו-Load Balancing (3 יחידות)", minutes: 55, ref: "hs-scaling-lb" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "lesson", label: "Caching בסקייל: אסטרטגיות, Invalidation ו-Stampede (3 יחידות)", minutes: 60, ref: "hs-caching" },
          { kind: "lesson", label: "עומס יתר: Backpressure, Load Shedding ו-Graceful Degradation (3 יחידות)", minutes: 60, ref: "hs-overload" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "exercise", label: "תרגיל תכנון: API ל-50K בקשות בשנייה (שיטה על מערכת לדוגמה, ואז 35 דקות כתיבה)", minutes: 75, ref: "hs-design" },
        ],
      },
      {
        date: "2026-12-02", title: "יום 3 · Reliability", goal: "בסוף היום: לתכנן Pipeline שלא מאבד אירועים, להסביר למה Exactly Once הוא בעיקר Idempotency, ולעבור סימולציה מלאה.",
        items: [
          { kind: "review", label: "תרגול יומי ומחברת טעויות", minutes: 15 },
          { kind: "lesson", label: "Queues ו-Delivery Semantics (3 יחידות)", minutes: 60, ref: "rel-queues" },
          { kind: "lesson", label: "Timeouts, Retries ו-Idempotency (3 יחידות)", minutes: 60, ref: "rel-retries" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "lesson", label: "שיטת העבודה בראיון System Design (3 יחידות)", minutes: 60, ref: "sd-method" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "interview", label: "סימולציה: Distributed Rate Limiter", minutes: 45, ref: "guardio_rate_limiter" },
        ],
      },
      {
        date: "2026-12-03", title: "יום 4 · Reliability לעומק והגנה על תכנון", goal: "בסוף היום: לבודד כשלים עם timeouts, bulkheads ו-circuit breakers, לתכנן pipeline שלא מאבד ולא מכפיל, ולהגן על תכנון מול מראיין שמקשה.",
        items: [
          { kind: "review", label: "תרגול יומי ומחברת טעויות", minutes: 15 },
          { kind: "lesson", label: "כשלים חלקיים: Eventual Consistency, Leases ו-Observability (3 יחידות)", minutes: 60, ref: "rel-resilience" },
          { kind: "lesson", label: "להגן על התכנון: Bottlenecks, כשלים ושאלות המשך (3 יחידות)", minutes: 60, ref: "sd-defend" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "exercise", label: "תרגיל תכנון: Event Pipeline אמין (שיטה על מערכת לדוגמה, ואז 35 דקות כתיבה)", minutes: 75, ref: "rel-design" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "interview", label: "סימולציה: Real-time Event Processing Pipeline", minutes: 45, ref: "guardio_event_pipeline" },
        ],
      },
      {
        date: "2026-12-04", title: "יום 5 · Databases והמבחן המסכם", goal: "בסוף היום: לבחור Storage לפי access pattern, להסביר lost update ו-hot partitions, ולעבור את המבחן המסכם.",
        items: [
          { kind: "review", label: "תרגול יומי ומחברת טעויות", minutes: 15 },
          { kind: "lesson", label: "SQL מול NoSQL, Indexes, N+1 ו-Connection Pooling (3 יחידות)", minutes: 60, ref: "db-modeling" },
          { kind: "lesson", label: "Transactions, Isolation Levels ו-Locking (3 יחידות)", minutes: 60, ref: "db-transactions" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "lesson", label: "Replication, Read Replicas, Sharding ו-Hot Partitions (3 יחידות)", minutes: 60, ref: "db-scale" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "exam", label: "מבחן מסכם: 12 שאלות אמריקאיות ו-4 שאלות קצרות (בלי לחזור לשיעורים באמצע)", minutes: 45, ref: "final-exam" },
        ],
      },
      {
        date: "2026-12-05", title: "יום 6 · תרגיל נתונים וחזרה לפני הראיון", goal: "בלי חומר חדש. בבוקר תרגיל תכנון אחד על מה שנלמד אתמול, אחר כך לסגור את הנקודות החלשות מהמבחן, לקרוא את דף הסיכום, ולסיים מוקדם ולנוח.",
        items: [
          { kind: "exercise", label: "תרגיל תכנון: ארכיטקטורת נתונים High-throughput (שיטה על מערכת לדוגמה, ואז 35 דקות כתיבה)", minutes: 75, ref: "db-design" },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "review", label: "מחברת הטעויות: כל מה שפתוח", minutes: 30 },
          { kind: "review", label: "חזרה על 2–3 הנושאים שקיבלו הכי פחות במבחן (לפי המשוב)", minutes: 30 },
          { kind: "break", label: "הפסקה", minutes: 15 },
          { kind: "cheatsheet", label: "Cheat Sheet: קריאה ופעם שנייה בקול", minutes: 20 },
          { kind: "interview", label: "סימולציה קצרה: High Scale Security API", minutes: 25, ref: "guardio_security_api" },
        ],
      },
    ],
  },
  interviews: ["guardio_rate_limiter", "guardio_security_api", "guardio_event_pipeline"],
  examKey: "final-exam",
  cheatSheet: [
    {
      title: "Rate Limiting: בחירת אלגוריתם",
      md: `| אלגוריתם | Burst | דיוק | זיכרון למפתח | מתי |
|---|---|---|---|---|
| Fixed Window | עד פי 2 בגבול החלון | נמוך | counter אחד | מכסות גסות (יומי/חודשי), הכי זול |
| Sliding Window Log | אין | מדויק | רשומה לכל בקשה | limit נמוך ויקר (login, OTP) |
| Sliding Window Counter | קטן, מוחלק | קירוב טוב | 2 counters | ברירת מחדל ל-API לפי לקוח |
| Token Bucket | מותר עד capacity | מדויק לקצב ממוצע | tokens + timestamp | API ציבורי שמרשה bursts |
| Leaky Bucket | נבלע בתור | קצב יציאה קבוע | תור/מונה | הגנה על downstream רגיש |

**משפט פתיחה:** "קודם אני רוצה להבין מה אנחנו מגינים עליו: עלות, הוגנות בין tenants, או downstream שבירה. זה קובע את האלגוריתם, את המפתח ואת מדיניות הכשל."`,
    },
    {
      title: "Rate Limiting מבוזר: מה לזכור",
      md: `- \`INCR\` ואחריו \`EXPIRE\` בשתי קריאות = מפתח בלי TTL אם השרת נופל באמצע. פותרים ב-Lua או ב-\`SET key 0 EX 60 NX\` ואז \`INCR\`.
- Lua רץ אטומית על shard אחד: כל המפתחות של הסקריפט חייבים להיות באותו slot (\`{tenant:42}\` hash tag).
- Redis node: בערך 100K+ פעולות פשוטות בשנייה. 30K RPS עם 2 פעולות לבקשה = 60K ops: shard אחד עובד, אבל מתכננים 3+ shards בשביל headroom ו-hot keys.
- Hot key (לקוח אחד ענק): local token bucket בכל שרת + סנכרון תקופתי, או פיצול המפתח ל-N sub-keys.
- Redis נפל: fail open עם limiter מקומי שמרני ל-API רגיל; fail closed ל-login/OTP/פעולות יקרות. תמיד timeout קצר (כמה ms) על הקריאה ל-Redis.
- Multi-region: limit גלובלי מדויק = latency בין regions. ברירת מחדל: מכסה לכל region + סנכרון אסינכרוני, ומקבלים חריגה קטנה.
- תשובה ללקוח: \`429\` + \`Retry-After\` + \`RateLimit-Limit/Remaining/Reset\`.`,
    },
    {
      title: "מספרים וחישובים מהירים",
      md: `- 1M בקשות ביום ≈ 12 RPS ממוצע. 1B ביום ≈ 11.6K RPS. Peak ≈ פי 2–3 מהממוצע.
- **Little's Law:** concurrency = throughput × latency. 50K RPS × 20ms = 1,000 בקשות במקביל.
- Latency: RAM ~100ns, Redis באותו AZ ~0.5–1ms, cross-AZ ~1–2ms, cross-region 30–150ms, דיסק SSD random read ~0.1ms.
- Fan-out: אם בקשה תלויה ב-10 שירותים שכל אחד P99 של 1%, בערך 10% מהבקשות יפגשו לפחות P99 אחד.
- Utilization מעל ~70–80% → תורים וזנב latency מתפוצץ. מתכננים headroom.`,
    },
    {
      title: "אמינות: הדפוסים",
      md: `- **Timeout** על כל קריאה רשתית. קצר מה-timeout של מי שקורא לך.
- **Retry** רק לשגיאות זמניות, רק לפעולות idempotent, עם exponential backoff + **full jitter** ומקסימום ניסיונות. Retry budget (למשל עד 10% מהתעבורה).
- **Idempotency:** idempotency key → טבלת dedup עם unique constraint, או upsert לפי event id.
- **Delivery:** at-least-once + consumer idempotent = "effectively once". Exactly once מקצה לקצה לא קיים בלי שיתוף פעולה של ה-sink.
- **DLQ** אחרי N ניסיונות, עם alert ו-redrive.
- **Circuit breaker:** closed → open אחרי X% כשלים → half-open עם מעט בקשות.
- **Bulkhead:** pool/thread/connection נפרד לכל תלות, כדי שתלות אחת איטית לא תשרוף את כולם.
- **Backpressure** קודם, **Load shedding** כשאין ברירה, **Graceful degradation** תמיד מוכן מראש.`,
    },
    {
      title: "דאטהבייסים תחת עומס",
      md: `- בוחרים Storage לפי access pattern: מי כותב, באיזה קצב, ואיך שואלים (לפי מפתח? טווח זמן? חיפוש טקסט?).
- אינדקס מורכב: equality קודם, range אחרון. \`(tenant_id, created_at)\`.
- N+1: מזהים בלוגים לפי מספר שאילתות לבקשה. פותרים ב-JOIN/IN או batch loader.
- Connection pool: כמות קטנה וקבועה. 200 Lambdas × 10 connections = 2,000 connections → RDS Proxy / PgBouncer.
- Read replicas: lag → read-your-writes לפי session או קריאה מה-primary אחרי כתיבה.
- Shard key: cardinality גבוהה, פיזור אחיד, ורוב השאילתות על shard אחד. tenant_id לבד → hot partition ללקוח ענק.
- Optimistic locking (version column) כשהתנגשויות נדירות; pessimistic (\`SELECT … FOR UPDATE\`) כשהן נפוצות והעסקה קצרה.`,
    },
    {
      title: "System Design: הסדר בראיון",
      md: `1. שאלות הבהרה (2–4 דק׳): מי המשתמשים, מה ה-scale, מה הכי חשוב.
2. Functional requirements: 3–5 פעולות.
3. Non-functional: latency (P99), זמינות, consistency, durability, עלות.
4. Capacity: RPS ממוצע ושיא, נפח נתונים, bandwidth. מספרים עגולים.
5. API ומודל נתונים.
6. High-level: ציור של 5–7 רכיבים, מסלול בקשה אחד מקצה לקצה.
7. Deep dive לחלק המסוכן ביותר. אתם בוחרים, ואומרים למה.
8. Bottlenecks ו-scaling.
9. Failure scenarios: מה נופל, מה המשתמש רואה, איך מתאוששים.
10. Trade-offs: "בחרתי X כי Y. המחיר הוא Z. אם הדרישה משתנה ל-W, הייתי עובר ל-V."`,
    },
    {
      title: "משפטים שעובדים בראיון",
      md: `- "לפני שאני בוחר, יש לי שתי שאלות שמשנות את התשובה…"
- "אני מניח ש… (הנחה). אם זה לא נכון, ההשפעה היא…"
- "הצוואר הראשון שאני צופה הוא… כי בחישוב יצא…"
- "יש כאן trade-off בין דיוק ל-latency. במקרה הזה אני מעדיף latency, כי חריגה של 1–2% מה-limit לא מזיקה."
- "מה שהייתי מודד בפרודקשן כדי לדעת שזה עובד: …"
- מנסיון ב-8200: SQS + Lambda + Step Functions → "ראיתי בעיה דומה כש…" (סיפור קצר עם מספר אחד).`,
    },
  ],
};

export const GUARDIO_LESSON_KEYS = GUARDIO_TRACK.modules.flatMap((module) => module.lessons.map((lessonMeta) => lessonMeta.key));
