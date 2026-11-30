// Module 3: Distributed Systems & Reliability.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";
import { REL_QUEUES } from "./m3/rel-queues";
import { REL_RETRIES } from "./m3/rel-retries";

export const M3_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "rel-queues": REL_QUEUES,

  "rel-retries": REL_RETRIES,

  "rel-resilience": lesson({
    title: "Circuit Breakers, Bulkheads ו-Partial Failures",
    intro: "במערכת מבוזרת, משהו תמיד שבור חלקית. השאלה היא אם התקלה נשארת במקום שלה או מתפשטת. בשיעור: איך מבודדים כשלים, מה זה eventual consistency בפועל, איך מתאמים בין שרתים בלי להיתקע, ואיך יודעים מה קורה במערכת.",
    blocks: [
      text("הבעיה", `**Partial failure** = חלק מהמערכת לא עובד, והשאר כן. זה המצב הרגיל, לא החריג. דוגמאות: replica אחת איטית, AZ אחד עם packet loss, תלות אחת מחזירה 5% שגיאות, שירות שעונה אבל עם נתונים ישנים.

**Cascading failure** = כשל של רכיב אחד מתפשט: השירות שקורא לו מתמלא בבקשות ממתינות (Little's Law), ואז גם הוא איטי, ומי שקורא *לו* מתמלא, וכן הלאה. תוך דקות, תלות אחת לא קריטית מפילה את כל המערכת.

המטרה של השיעור: לבנות מערכת שבה כשל נשאר מקומי.`),
      text("Circuit Breaker", `**הרעיון:** אם תלות נכשלת שוב ושוב, מפסיקים לקרוא לה לזמן מה. נכשלים מייד (או עוברים ל-fallback) במקום לחכות ל-timeout בכל בקשה.

**שלושה מצבים:**
- **Closed:** רגיל. קריאות עוברות, וסופרים כישלונות (בחלון נע).
- **Open:** אחרי שה-error rate עבר סף (למשל 50% מתוך לפחות 20 בקשות ב-10 שניות), כל הקריאות נכשלות מייד, ל-N שניות.
- **Half-open:** אחרי ה-N שניות, מעבירים מעט בקשות לבדיקה. אם הן מצליחות, חוזרים ל-closed. אם לא, חוזרים ל-open.

**מה מרוויחים:**
- השירות לא מבזבז threads ו-connections על תלות מתה.
- התלות מקבלת הפסקה להתאושש, במקום עוד ועוד retries.
- תשובה מהירה (שגיאה או fallback) במקום timeout.

**פרטים חשובים:**
- **מינימום בקשות** לפני שפותחים, אחרת 2 כישלונות מתוך 2 פותחים את ה-breaker.
- **מה נחשב כישלון:** timeouts ו-5xx. לא 4xx (שגיאה של ה-client).
- **Breaker לכל תלות** (ואולי לכל endpoint של התלות), לא אחד לכל השירות.
- **Breaker מקומי לכל instance** מגיב מהר ופשוט. החיסרון: כל instance לומד לבד.`),
      diagram("מצבי ה-Circuit Breaker", `flowchart LR
  CL["Closed: calls pass, count errors"] -- "error rate above threshold" --> OP["Open: fail fast or fallback"]
  OP -- "after cool-down" --> HO["Half-open: allow a few probes"]
  HO -- "probes succeed" --> CL
  HO -- "probe fails" --> OP`),
      text("Bulkheads", `**הרעיון (מתחום הספנות):** מחלקים את הספינה לתאים אטומים, כך שחור בתא אחד לא מטביע את כולה.

**בתוכנה:** משאבים נפרדים לכל תלות או לכל סוג עבודה:
- **Thread pool / connection pool נפרד לכל תלות.** אם ה-threat intel איטי, ה-pool שלו מתמלא, אבל ה-pool של Redis וה-pool של ה-DB ממשיכים לעבוד.
- **Concurrency limit לכל תלות** (semaphore). ב-Node.js, שבו אין threads, זה מגביל את מספר ה-promises הפתוחים לכל תלות.
- **הפרדה לפי לקוח או סוג תעבורה:** workers נפרדים ל-bulk ול-real-time. cluster נפרד ללקוחות ענקיים. cell-based architecture (AWS משתמשים בזה): המערכת מחולקת ל-"cells" עצמאיים, וכל לקוח שייך ל-cell. כשל של cell פוגע רק בחלק מהלקוחות.
- **הפרדת תשתיות:** Redis נפרד ל-rate limiter ול-cache.

**המחיר:** פחות ניצול משאבים (pool אחד ריק בזמן שאחר מלא), ויותר קונפיגורציה. זה ביטוח.`),
      check("ה-API שלכם קורא ל-Redis, ל-DB ול-threat intel חיצוני, וכולם חולקים pool אחד של 200 connections. ה-threat intel מאט ל-5 שניות. מה קורה?",
        ["רק בקשות שצריכות threat intel מאטות", "ה-pool המשותף מתמלא בקריאות ל-threat intel, ובקשות שצריכות רק Redis מחכות גם הן", "Redis מתחיל להיכשל", "ה-DB נופל"], 1,
        "בלי bulkhead, תלות איטית אחת תופסת את כל המשאב המשותף. pool נפרד לכל תלות + timeout + breaker."),
      text("Eventual Consistency", `**Eventual consistency:** אם מפסיקים לכתוב, אחרי זמן מה כל הקוראים יראו את אותו ערך. בזמן הזה, קוראים שונים יכולים לראות ערכים שונים.

**איפה זה קורה בפועל:** read replicas (lag), caches, multi-region replication, תורים ואירועים (ה-consumer עוד לא עיבד), search indexes (Elasticsearch מתעדכן אחרי ה-DB).

**שאלות שצריך לשאול על כל מקום כזה:**
- **כמה זמן?** מילישניות? דקות? צריך להיות מוגדר ומנוטר (replication lag, consumer lag).
- **מה המשתמש רואה בזמן הזה?** האם זה מבלבל? (עדכן הגדרה, רענן, וההגדרה הישנה חזרה.)
- **מה הנזק?** verdict "בטוח" ל-URL שכבר סומן זדוני. זה נזק אבטחתי, ולכן צריך חלון קצר.

**כלים להקטין את הבלבול:**
- **Read-your-writes:** אחרי כתיבה, המשתמש קורא מה-primary (או מחכה ל-version שהוא כתב).
- **Monotonic reads:** משתמש לא יראה ערך ישן יותר ממה שכבר ראה (sticky ל-replica, או version).
- **UI אופטימי:** מציגים את השינוי מייד בצד הלקוח.

**Sagas:** פעולה עסקית שנוגעת בכמה שירותים, בלי transaction מבוזרת. כל שלב מקומי, ולכל שלב יש פעולת פיצוי (compensation) אם שלב מאוחר יותר נכשל. Step Functions מתאים לזה בדיוק. ההבדל מ-2PC: אין נעילות בין שירותים, אבל יש מצבי ביניים שנראים מבחוץ.`),
      text("Distributed Coordination", `לפעמים צריך שרק שרת אחד יעשה משהו: job מתוזמן, leader שמחלק עבודה, או נעילה על משאב.

**Leader election ו-locks:** Zookeeper, etcd, Consul (מבוססי consensus: Raft/ZAB), או DynamoDB עם conditional writes. Redis locks (SET NX PX) פשוטים, אבל לא בטוחים במקרים של failover ו-GC pauses (על Redlock יש ויכוח מפורסם בין Martin Kleppmann ל-antirez).

**הבעיה המרכזית: lease שפג בזמן שהמחזיק עדיין חושב שהוא מחזיק.**
1. שרת A מקבל lock ל-30 שניות.
2. A נכנס ל-GC pause של 40 שניות.
3. ה-lock פג, ושרת B מקבל אותו.
4. A מתעורר וכותב. עכשיו שניהם כתבו.

**הפתרון: fencing token.** כל פעם שה-lock ניתן, מקבלים מספר עולה (token). כל כתיבה לאחסון מצרפת את ה-token, והאחסון דוחה כתיבה עם token נמוך מהאחרון שראה. כך A נדחה, גם אם הוא בטוח שהוא מחזיק.

**הכלל המעשי:** עדיף לתכנן כך שלא צריך נעילה מבוזרת: idempotency, conditional writes (\`UPDATE ... WHERE version = X\`), partitioning שבו כל מפתח שייך ל-worker אחד (כמו Kafka partitions).`),
      text("Observability: Metrics, Tracing, Logging", `**Metrics:** מספרים מצטברים לאורך זמן. זולים, טובים ל-alerts ול-dashboards.
- **RED** לכל שירות ולכל תלות: Rate, Errors, Duration (histograms, לא ממוצעים).
- **USE** למשאבים: Utilization, Saturation, Errors.
- **Golden signals** (Google SRE): latency, traffic, errors, saturation.
- **Cardinality:** label של user_id ב-metric = מיליוני time series. זה מפיל את Prometheus. labels עם ערכים מוגבלים בלבד.

**Distributed tracing:** בקשה אחת לאורך כל השירותים, עם span לכל שלב. OpenTelemetry, X-Ray, Jaeger. עונה על "איפה הזמן הלך" ו"איזו תלות גרמה לשגיאה". דורש **context propagation** (trace id בכל header ובכל הודעה בתור). בסקייל גבוה **דוגמים**, ועדיף **tail-based sampling** ששומר את הבקשות האיטיות והשגויות.

**Logging:** structured (JSON), עם trace_id ו-request_id, ברמה הנכונה. בסקייל גבוה לוגים יקרים מאוד: אל תכתבו לוג על כל בקשה מוצלחת ב-50K RPS.

**SLOs:** "99.9% מהבקשות ב-28 יום מתחת ל-100ms ובלי שגיאה". **Error budget** = 0.1%. alerts על **burn rate** (כמה מהר שורפים את התקציב), לא על כל spike.

**מה למדוד ב-pipeline של אירועים:** consumer lag, גיל ההודעה הישנה ביותר, DLQ depth, throughput, ו-end-to-end latency (מזמן האירוע ועד שעובד).`),
      example("דוגמה: incident שה-observability פתר", `**התסמין:** 2% מבדיקות ה-URL מחזירות 'unknown' במקום verdict, רק ב-eu-west.

**בלי tracing:** כל השירותים "ירוקים" בממוצע. שעתיים של ניחושים.

**עם tracing ו-metrics:**
- RED לכל תלות: ה-error rate של קריאות ל-reputation store מ-eu-west הוא 2%. ב-us-east, 0%.
- Traces של הבקשות השגויות: כולן הולכות ל-replica אחת, עם timeout.
- USE על ה-replica: saturation של דיסק (IOPS) אחרי deploy של אינדקס חדש.
- Mitigation: מוציאים את ה-replica מהסבב (5 דקות). Root cause: אחר כך.

**הלקח:** metrics לכל תלות ולכל region, traces עם tail-based sampling, ו-runbook שמתחיל ב-mitigation.`),
      text("Edge cases ותרחישי כשל", `- **Breaker שנפתח על כל ה-instances יחד ונסגר יחד:** כולם חוזרים לתלות בבת אחת. half-open עם מעט בקשות, ו-jitter על זמן ה-cool-down.
- **Fallback שתלוי באותה תלות:** fallback ל-"cache מה-DB" כשה-DB נפל. בודקים ש-fallback באמת עצמאי.
- **Gray failure:** רכיב שה-health check שלו תקין אבל הוא מתנהג רע (latency גבוה לחלק מהבקשות). רק metrics ברמת הבקשה מגלים את זה.
- **Split brain:** שני leaders בגלל network partition. consensus עם quorum, ו-fencing tokens.
- **Observability שמפילה:** לוג סינכרוני לדיסק מלא, או exporter של metrics שחוסם. התשתית של ה-observability צריכה להיות אסינכרונית ועם גבולות.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "איך מונעים מתלות אחת להפיל את כל השירות?"

> **חלשה:** "Retry ו-timeout."

> **חזקה:** "שלוש שכבות. Timeout קצר לפי ה-latency של התלות, כדי שלא יחכו לה. Bulkhead: pool ו-concurrency limit נפרדים לכל תלות, כדי שתלות איטית תתפוס רק את המשאבים שלה. Circuit breaker: כשה-error rate עובר סף, מפסיקים לקרוא לה וחוזרים בהדרגה דרך half-open. בזמן הזה יש fallback שתוכנן ונבדק מראש. ואני מודד RED לכל תלות בנפרד, כדי לראות מי התחילה."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה שלושת המצבים של circuit breaker?", a: "Closed: קריאות עוברות וסופרים שגיאות. Open: נכשלים מייד או עוברים ל-fallback לזמן מוגדר. Half-open: מעט בקשות לבדיקה. הצלחה → closed, כישלון → open." },
        { q: "2 · מה ההבדל בין circuit breaker ל-bulkhead?", a: "Breaker מפסיק לקרוא לתלות שנכשלת (תגובה בזמן). Bulkhead מגביל כמה משאבים כל תלות יכולה לתפוס (בידוד במבנה). Bulkhead עובד גם לפני שה-breaker נפתח, למשל כשהתלות איטית אבל לא נכשלת." },
        { q: "3 · מה זה eventual consistency, ותנו דוגמה שבה היא בעייתית למשתמש.", a: "אחרי שהכתיבות נעצרות כולם יגיעו לאותו ערך, אבל בינתיים קוראים רואים ערכים שונים. דוגמה: משתמש משנה הגדרה, הדף מתרענן מ-replica שמפגרת, וההגדרה הישנה מופיעה. פתרון: read-your-writes." },
        { q: "4 · מה זה fencing token ולמה lock עם TTL לא מספיק?", a: "מחזיק lock יכול להיתקע (GC, רשת) מעבר ל-TTL, ואז שני תהליכים חושבים שהם מחזיקים. Fencing token = מספר עולה שניתן עם ה-lock. האחסון דוחה כתיבות עם token ישן. בלי תמיכה באחסון, ה-lock לבדו לא בטוח." },
        { q: "5 · למה לא לשים user_id כ-label ב-metrics?", a: "Cardinality: כל ערך = time series נפרד. מיליוני users = מיליוני series, וזה מפיל את מערכת ה-metrics או עולה הון. מידע ברמת משתמש שמים ב-logs/traces." },
        { q: "6 · מה זה gray failure ואיך מגלים אותו?", a: "רכיב שנראה בריא ב-health checks אבל משרת רע חלק מהבקשות (latency, שגיאות). מגלים דרך metrics ברמת הבקשה מהצד של מי שקורא (client-side), השוואה בין instances/AZs, ו-outlier detection ב-LB." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'ה-circuit breaker שלכם נפתח, וה-fallback מחזיר verdict 'unknown'. האם זה בסדר במוצר אבטחה?'",
          choices: [
            { label: "כן, זה הכי בטוח", outcome: "תלוי בהתנהגות של התוסף ב-unknown. אם הוא מתייחס לזה כ'בטוח', ה-fallback פתח חור אבטחה בשקט. צריך לחשוב על המשמעות למוצר.", good: false },
            { label: "תלוי מה ה-client עושה עם unknown. עדיף fallback עם מידע חלקי (cache ישן, רשימה מקומית) ו-verdict מסומן 'חלקי', ו-alert, ולהחליט מראש עם המוצר", outcome: "נכון. fallback הוא החלטת מוצר. במוצר אבטחה, להחליף בשקט את ההגנה ב'לא יודע' זה סיכון שצריך לנהל במפורש.", good: true },
          ] },
        { situation: "המראיין: 'job מתוזמן צריך לרוץ פעם אחת בשעה, על 20 instances. איך?'",
          choices: [
            { label: "Lock ב-Redis עם SET NX ו-TTL, וה-job idempotent כך שריצה כפולה נדירה לא מזיקה", outcome: "סביר ופרגמטי, כל עוד ה-job idempotent. מכירים בכך שה-lock לא מושלם.", good: true },
            { label: "כל instance מריץ, ומקווים שזה בסדר", outcome: "20 ריצות בשעה. אם ה-job שולח התראות, הלקוחות מקבלים 20.", good: false },
            { label: "להוציא את ה-job מה-instances: EventBridge scheduler → משימה אחת (Lambda/ECS task), idempotent", outcome: "נכון מאוד. כשאפשר, לא צריך תיאום בין instances בכלל. ה-scheduler המנוהל מפעיל פעם אחת, ו-idempotency מכסה מקרים חריגים.", good: true },
          ] },
      ]),
      text("סיכום קצר", `- Partial failure הוא המצב הרגיל. המטרה: שכשל יישאר מקומי.
- Circuit breaker: closed → open → half-open, לכל תלות, עם מינימום בקשות.
- Bulkhead: pools ו-limits נפרדים לכל תלות או סוג תעבורה. cells ללקוחות.
- Eventual consistency: כמה זמן, מה המשתמש רואה, מה הנזק. read-your-writes.
- Coordination: עדיף לתכנן בלי locks. אם צריך, fencing tokens.
- Observability: RED ו-USE, histograms, tracing עם context propagation, SLOs ו-burn rate.`),
    ],
    takeaways: [
      "Timeout + bulkhead + circuit breaker = תלות אחת לא מפילה את הכול. fallback מתוכנן ונבדק.",
      "Eventual consistency נמדדת בזמן ובנזק. כשהנזק אבטחתי, החלון חייב להיות קצר ומנוטר.",
      "נעילה מבוזרת עם TTL לא בטוחה בלי fencing token. עדיף לתכנן כך שלא צריך אותה.",
      "Observability ברמת התלות וה-region היא מה שמקצר incidents משעות לדקות.",
    ],
    interview_tips: [
      "הבחינו בין breaker (תגובה בזמן) ל-bulkhead (בידוד במבנה). מראיינים בודקים שאתם לא מערבבים.",
      "כשמציעים fallback, אמרו מה הוא אומר למוצר. במוצר אבטחה זה קריטי.",
      "אם יש זמן, הזכירו fencing tokens. זה מבדיל Senior.",
    ],
    test: quizTest([
      mcq("Breaker ב-open. מה קורה לבקשה חדשה שצריכה את התלות?", ["מחכה ל-timeout", "נכשלת מייד או מקבלת fallback, בלי לקרוא לתלות", "נשלחת ל-region אחר", "נכנסת לתור"], 1, "זה כל הרעיון: fail fast."),
      mcq("תלות לא נכשלת אבל מאטה מ-20ms ל-3s. מה מגן קודם?", ["Circuit breaker לפי error rate", "Timeout קצר ו-bulkhead (pool/concurrency limit נפרד)", "Retry", "Eventual consistency"], 1, "איטיות לא תמיד מפעילה breaker. timeout + bulkhead מגבילים את הנזק."),
      mcq("שרת A מחזיק lock עם TTL של 30s ונכנס ל-GC pause של 45s. B לוקח את ה-lock. A מתעורר וכותב. מה מונע נזק?", ["TTL ארוך יותר", "Fencing token: האחסון דוחה כתיבה עם token ישן", "Retry", "Redis replica"], 1, "TTL ארוך רק מזיז את הבעיה."),
      mcq("מה הבעיה ב-metric עם label של request_id?", ["אין בעיה", "Cardinality אינסופית: time series לכל בקשה", "הוא לא נשמר", "הוא מאט את ה-API"], 1, "מידע ברמת בקשה הולך ל-traces/logs."),
      mcq("פעולה שעוברת דרך 3 שירותים בלי transaction מבוזרת, ולכל שלב יש פעולת ביטול. איך נקרא הדפוס?", ["2PC", "Saga", "Bulkhead", "Fencing"], 1, "Saga עם compensation. Step Functions מתאים לזה."),
    ],
    "הסבירו במילים שלכם: שירות ה-verdicts תלוי ב-Redis, ב-reputation DB ובשירות ניתוח עומק. שירות הניתוח מתחיל להאט ל-10 שניות. תארו איך timeout, bulkhead, circuit breaker ו-fallback עובדים יחד כדי שהשירות ימשיך לעבוד, ומה הייתם מודדים כדי לזהות את זה מהר.",
    "תשובה חזקה: (1) timeout קצר לפי latency של שירות הניתוח; (2) bulkhead: concurrency limit/pool נפרד, כדי שהקריאות האיטיות לא יתפסו את המשאבים של Redis/DB; (3) breaker נפתח לפי error/timeout rate, half-open הדרגתי; (4) fallback: verdict ממקורות זמינים, מסומן כחלקי, והחלטת מוצר לגבי unknown; (5) ניתוח עומק בכלל לא אמור להיות סינכרוני (בונוס); (6) observability: RED לכל תלות, traces, alert על breaker פתוח. ניקוד נמוך ל-'retry' כתשובה עיקרית."),
  }),

  "rel-design": lesson({
    title: "תרגיל: Event Pipeline אמין למיליוני אירועים ביום",
    intro: "התרגיל המרכזי של המודול. מתכננים pipeline שמעבד אירועי אבטחה, שורד נפילות של workers, לא מאבד אירועים ולא מייצר התראות כפולות. 35 דקות כתיבה, ורק אחר כך הכרטיסיות.",
    blocks: [
      text("הבעיה", `**התרחיש (היפותטי):** תוסף הדפדפן ושירותי ה-email של הלקוחות שולחים אירועים: חסימת אתר, קובץ חשוד, ניסיון פישינג, התחברות ממיקום חריג.

**דרישות:**
- 300M אירועים ביום, שיא של פי 4 מהממוצע. אירוע: כ-1KB.
- 3 סוגי עיבוד: (1) **התראות בזמן אמת** ללקוח, תוך 30 שניות מהאירוע; (2) **דשבורד** עם אגרגציות לפי לקוח ושעה, מותר איחור של 5 דקות; (3) **ארכיון** לשנה, לניתוח ולמודלים.
- **אסור לאבד אירועים.** אסור לשלוח אותה התראה פעמיים.
- Workers נופלים: deploys, spot instances, באגים.
- לקוח אחד ענק מייצר 25% מהאירועים.
- כשל של הדשבורד לא אמור לעכב התראות.`),
      text("איך לעבוד על התרגיל", `1. **שאלות הבהרה והנחות.**
2. **הערכת עומס:** אירועים לשנייה (ממוצע ושיא), MB/s, נפח ליום ולשנה.
3. **Ingestion:** איך האירוע נכנס, מתי מחזירים אישור ללקוח, ומה מבטיח שלא אבד.
4. **ה-broker:** SQS/Kinesis/Kafka? partitions, key, retention.
5. **Consumers:** groups נפרדים, idempotency, ordering.
6. **כשלים:** worker נפל באמצע, poison message, consumer של הדשבורד למטה שעה, הלקוח הענק.
7. **Observability:** מה מודדים ועל מה מתריעים.
8. **Trade-offs.**`),
      check("מתי ה-ingestion API צריך להחזיר 'התקבל' ללקוח, כדי שאירוע לא יאבד?",
        ["מייד כשהבקשה הגיעה", "אחרי שהאירוע נכתב durable ל-broker (acks=all ב-Kafka, או אחרי SendMessage מוצלח)", "אחרי שההתראה נשלחה", "אחרי שהאירוע נכתב לארכיון"], 1,
        "אישור לפני כתיבה durable = אובדן ב-crash. אישור אחרי כל העיבוד = latency ותלות בכל ה-pipeline."),
      questions("אחרי שכתבתם: על מה מראיין יאתגר אתכם", [
        { q: "הערכת עומס: כמה זה?", a: "300M ÷ 86,400 ≈ 3.5K/s ממוצע, שיא פי 4 ≈ 14K/s. 1KB → 14 MB/s בשיא. ~300GB ליום, ~110TB לשנה (לפני דחיסה; Parquet דוחס פי 5–10). Kafka/Kinesis עם retention של 7 ימים: ~2TB, עם replication פי 3." },
        { q: "Broker: למה Kafka/Kinesis ולא SQS?", a: "שלושה צרכנים שונים לאותם אירועים, כל אחד בקצב שלו (consumer groups עם offsets נפרדים), replay לתיקון באגים או למודל חדש, וסדר לפי key. עם SQS היה צריך fan-out (SNS → 3 תורים) ואין replay. SQS מצוין אם היה רק צרכן אחד." },
        { q: "Partitions ו-key: מה ה-key, ומה עם הלקוח הענק?", a: "key = tenant_id נותן סדר לכל לקוח, אבל הלקוח הענק = 25% על partition אחד. סדר באמת נחוץ ברמת device או user, אז key = tenant_id + device_id. partitions: לפי ה-parallelism הצפוי בעוד שנתיים (נניח 48–64), כי הוספה אחר כך משנה מיפוי." },
        { q: "Idempotency: איך אין התראה כפולה כש-worker נופל אחרי השליחה?", a: "event_id ייחודי מה-client. ההתראה מקבלת מזהה דטרמיניסטי (hash של rule_id + event_id או של חלון אגרגציה). insert עם unique constraint לפני השליחה (סטטוס pending), ושליחה עם idempotency key לספק. worker שחוזר מזהה שכבר נשלח." },
        { q: "Worker נפל באמצע batch. מה קורה?", a: "Offset לא עבר commit, אז ה-batch יעובד מחדש על ידי consumer אחר אחרי rebalance. כל ההשפעות idempotent. commit אחרי עיבוד (at-least-once). graceful shutdown עם commit של מה שהושלם, כדי לצמצם עיבוד חוזר." },
        { q: "Poison message: אירוע אחד מפיל את ה-consumer.", a: "Retry מוגבל במקום, אחר כך retry topic עם delay, ואחר כך DLQ topic, כדי שה-partition ימשיך. Alert על DLQ. Validation ב-ingestion מונע את רוב המקרים." },
        { q: "הדשבורד למטה שעה.", a: "Consumer group נפרד, אז ההתראות לא מושפעות. Lag גדל ל-12.6M אירועים (שעה × 3.5K/s); retention של 7 ימים מספיק. Catch-up בקצב מבוקר כדי לא להפיל את ה-warehouse. Alert על lag ועל גיל ההודעה הישנה." },
        { q: "SLA של 30 שניות להתראה: מה מודדים?", a: "End-to-end latency מזמן האירוע (timestamp בהודעה) עד שליחת ההתראה, P99. Consumer lag של group ההתראות. Alert כשה-lag עולה על, נניח, 10 שניות. Autoscaling של ה-consumers לפי lag (עד מספר ה-partitions)." },
      ]),
      diagram("פתרון לדוגמה (לפתוח אחרי שכתבתם)", `flowchart LR
  SRC["Extensions, mail scanners"] --> ING["Ingest API: validate, 202 after durable write"]
  ING --> K["Kafka / Kinesis: events, key tenant+device, 7d retention"]
  K --> A["Group alerts: rules, dedup by event_id"]
  K --> D["Group dashboard: aggregate per tenant per minute"]
  K --> AR["Group archive: Parquet to S3 hourly"]
  A --> AS[("Alerts DB: unique alert_id")]
  AS --> N["Notifier with idempotency key"]
  A --> RT["retry topic"] --> DLQ["DLQ + alert"]
  D --> WH[("Analytics store")]`),
      text("סיכום: מה הופך תשובה כזאת לחזקה", `- **Durability ב-ingestion:** אישור רק אחרי כתיבה durable.
- **Consumer groups נפרדים** כדי לבודד את הצרכנים אחד מהשני.
- **Key ו-partitions** שנבחרו לפי הסדר שבאמת נחוץ, עם טיפול בלקוח הענק.
- **At-least-once + idempotency** מוסברים, עם מזהה דטרמיניסטי להתראות.
- **Poison messages, lag ו-retention** מטופלים במפורש.
- **מדידה של end-to-end latency** מול ה-SLA.`),
    ],
    takeaways: [
      "ב-pipeline, האמינות נבנית מ-durability ב-ingestion, at-least-once, ו-idempotency בכל השפעה.",
      "Consumer groups נפרדים מבודדים צרכנים איטיים מצרכנים קריטיים.",
      "בחירת ה-key היא החלטה על סדר ועל פיזור. לקוח ענק דורש key עדין יותר.",
    ],
    interview_tips: [
      "אמרו במפורש מתי מחזירים 202 ולמה. זה ההבדל בין 'לא מאבדים' לבין 'מקווים שלא מאבדים'.",
      "חשבו lag ו-retention בקול: 'שעה למטה = 12.6M אירועים, retention של 7 ימים מספיק'.",
      "הזכירו את הניסיון עם SQS/Lambda/Step Functions והסבירו למה כאן בחרתם אחרת (או לא).",
    ],
    test: writtenTest(
      `## Design a reliable event-processing pipeline

לפי התרחיש בשיעור (300M אירועים ביום, שיא פי 4, 1KB לאירוע, התראות תוך 30 שניות, דשבורד עם איחור של 5 דקות, ארכיון לשנה, בלי אובדן ובלי התראות כפולות, workers שנופלים, ולקוח ענק של 25%), כתבו:

1. **שאלות הבהרה והנחות.**
2. **הערכת עומס:** אירועים לשנייה, MB/s, נפח ליום, לשבוע (retention) ולשנה.
3. **Ingestion:** הממשק, validation, ומתי מאשרים ללקוח.
4. **Broker:** הבחירה ולמה, partitions, key, retention.
5. **Consumers:** groups, סדר, ואיך כל אחד מהשלושה עובד.
6. **Delivery semantics ו-idempotency:** איך מבטיחים שאין התראה כפולה ואין אובדן.
7. **תרחישי כשל:** worker נפל באמצע, poison message, צרכן הדשבורד למטה שעה, הלקוח הענק, broker node נפל.
8. **Observability:** מה מודדים, על מה מתריעים, ואיך מודדים את ה-SLA של 30 שניות.
9. **Trade-offs:** לפחות שניים.`,
      "תכנון כתוב לפי 9 הסעיפים. בערך 500–900 מילים.",
      [
        "הערכת עומס נכונה בסדרי גודל (אירועים לשנייה, MB/s, נפח ו-retention)",
        "Durability ב-ingestion: אישור רק אחרי כתיבה durable, ו-validation",
        "בחירת broker מנומקת, עם consumer groups נפרדים, partitions ו-key שמתאימים לסדר הנדרש ולפיזור",
        "הסבר נכון של at-least-once ו-idempotency, עם מזהה דטרמיניסטי להתראות ו-unique constraint",
        "טיפול בתרחישי כשל: rebalance, poison message עם retry/DLQ, lag ו-retention, hot partition",
        "Observability: consumer lag, end-to-end latency מול ה-SLA, DLQ depth, ו-alerts",
        "Trade-offs מנוסחים בבהירות",
      ],
    ),
  }),
};
