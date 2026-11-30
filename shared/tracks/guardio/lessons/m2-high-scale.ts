// Module 2: High Scale Architecture.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";
import { HS_CACHING } from "./m2/hs-caching";
import { HS_LATENCY_CAPACITY } from "./m2/hs-latency-capacity";
import { HS_SCALING_LB } from "./m2/hs-scaling-lb";

export const M2_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "hs-latency-capacity": HS_LATENCY_CAPACITY,

  "hs-scaling-lb": HS_SCALING_LB,

  "hs-caching": HS_CACHING,

  "hs-overload": lesson({
    title: "עומס יתר: Backpressure, Load Shedding ו-Graceful Degradation",
    intro: "כל מערכת תקבל יום אחד יותר תעבורה ממה שהיא יכולה לשרת. השאלה היא רק איך היא נכשלת: האם היא ממשיכה לשרת חלק מהבקשות היטב, או שכל הבקשות נכשלות לאט. השיעור הזה עוסק בהבדל בין שתי התוצאות, ובאיך מוצאים את צוואר הבקבוק לפני שזה קורה.",
    blocks: [
      text("הבעיה", `כשהביקוש גדול מהקיבולת, הבקשות העודפות לא נעלמות. הן ממתינות: בתור של ה-LB, ב-thread pool, ב-connection pool, בתור של ההודעות. ההמתנה הזאת היא הבעיה:
- **ה-latency עולה לכולם**, גם לבקשות שהמערכת הייתה יכולה לשרת.
- **ה-clients עושים timeout וחוזרים**, כך שהעומס גדל דווקא כשהמערכת חלשה.
- **עבודה מבוזבזת:** השרת מסיים לעבד בקשה שה-client כבר ויתר עליה לפני 3 שניות.
- **Goodput** (בקשות מוצלחות שהגיעו בזמן) יורד לאפס, למרות שה-throughput נראה גבוה.

**מערכת בריאה תחת עומס יתר** ממשיכה לשרת את מה שהיא יכולה, היטב, ודוחה את השאר מהר. זה מה שהשיעור מלמד.`),
      text("Backpressure", `**Backpressure** = מנגנון שבו רכיב עמוס מאותת למי שמזין אותו להאט, במקום לצבור עבודה בלי סוף.

**דוגמאות:**
- **תור חסום (bounded):** כשהתור מלא, ה-producer נחסם או מקבל שגיאה. תור לא חסום רק מזיז את הבעיה לזיכרון ואז ל-OOM.
- **TCP flow control:** receiver איטי מקטין את ה-window, וה-sender מאט.
- **Pull-based consumers:** worker מושך הודעות רק כשיש לו מקום (SQS, Kafka). ה-broker לא דוחף מעבר ליכולת. זה backpressure טבעי.
- **Reactive streams / gRPC flow control:** הצרכן מבקש N פריטים.
- **HTTP:** 429/503 עם Retry-After הם backpressure ללקוח.

**איפה זה נשבר:** שירות סינכרוני שמקבל HTTP לא יכול "להאט" את המשתמשים. backpressure עובד יפה בין רכיבים פנימיים, ומול הלקוח החיצוני מגיעים בסוף ל-load shedding.

**שאלה שכדאי לשאול בתכנון:** "מה קורה כשהצרכן איטי מהיצרן לאורך שעה?" אם התשובה היא "התור גדל", צריך לשאול גם עד כמה, ומה קורה אז.`),
      text("Load Shedding", `**Load shedding** = השרת דוחה בכוונה חלק מהבקשות כדי לשרת את השאר היטב.

**איך מחליטים מתי לזרוק:**
- **Concurrency limit:** יותר מ-N בקשות פעילות → דוחים. פשוט ויעיל. ה-N נקבע ב-load test, או באופן דינמי (adaptive concurrency, כמו ב-Netflix concurrency-limits או ב-Envoy, שמחפשים את ה-N שבו ה-latency מתחיל לעלות).
- **זמן בתור:** בקשה שהמתינה יותר מ-X ms נזרקת לפני שמתחילים לעבד אותה. ה-client כנראה כבר ויתר.
- **Deadline propagation:** ה-client שולח deadline (gRPC עושה את זה), וכל שירות בדרך בודק כמה זמן נשאר. אם לא נשאר מספיק, לא מתחילים.
- **מצב משאבים:** CPU, זיכרון, אורך תור.

**את מי זורקים (priority):**
- מגדירים עדיפויות מראש: critical (בדיקת URL של משתמש), normal (API של B2B), sheddable (analytics, prefetch, retries).
- זורקים קודם את הנמוכות.
- **LIFO תחת עומס:** כשיש תור, משרתים קודם את החדשות (שה-client עוד מחכה להן), ולא את הישנות. Facebook תיארו את זה ("adaptive LIFO").

**הדחייה חייבת להיות זולה:** 503 מהיר, בלי לקרוא ל-DB, בלי לוגים כבדים. אחרת, הדחייה עצמה מעמיסה.`),
      diagram("דחייה מוקדמת וזולה", `flowchart LR
  IN["Incoming request"] --> P{"Priority"}
  P --> C{"In-flight above limit?"}
  C -- "no" --> Q{"Deadline still ok?"}
  C -- "yes, low priority" --> D1["503 fast + Retry-After"]
  C -- "yes, critical" --> Q
  Q -- "yes" --> W["Do the work"]
  Q -- "no" --> D2["Drop: client already gave up"]
  W --> DEG{"Dependency slow?"}
  DEG -- "yes" --> FB["Degraded answer"]
  DEG -- "no" --> FULL["Full answer"]`),
      text("Graceful Degradation", `**Graceful degradation** = כשחלק מהמערכת לא זמין או עמוס, מחזירים תשובה פחות טובה במקום שגיאה.

**דוגמאות במוצר אבטחה (היפותטי):**
- **ניתוח עומק לא זמין:** מחזירים verdict לפי רשימות מוניטין בלבד, בלי סריקת התוכן. ומסמנים את ה-verdict כ"חלקי".
- **ה-threat intel החיצוני איטי:** משתמשים במידע מה-cache גם אם הוא בן שעה (stale-on-error).
- **ה-API לא זמין בכלל:** התוסף בודק מול רשימת חסימה מקומית שהוא הוריד מה-CDN.
- **ה-dashboard של הלקוח איטי:** מציגים נתונים מאתמול עם הודעה.

**העיקרון:** ה-fallback מתוכנן ונבדק **מראש**. fallback שלא הופעל אף פעם הוא כנראה שבור. וחשוב: ה-fallback לא צריך להיות יקר יותר מהמסלול הרגיל. fallback שקורא ל-DB כשה-cache נפל רק מעביר את הבעיה.

**Feature flags ו-"kill switches":** אפשרות לכבות תכונה לא קריטית (למשל העשרת תשובות עם מידע נוסף) תוך שניות, כשצריך לפנות קיבולת.`),
      check("ה-API מקבל פי 2 מהקיבולת שלו. מה עדיף?",
        ["לקבל את כל הבקשות לתור לא חסום, ובסוף כולן ייענו", "להגביל concurrency, לדחות מהר בקשות בעדיפות נמוכה, ולשרת את השאר בזמן", "להגדיל את ה-timeout של ה-clients", "לעשות restart לשרתים"], 1,
        "תור לא חסום מעלה את ה-latency לכולם ומבזבז עבודה על בקשות שה-clients כבר ויתרו עליהן. load shedding שומר על goodput."),
      text("איתור Bottlenecks", `**השיטה (USE, של Brendan Gregg):** לכל משאב בודקים **U**tilization (כמה הוא עסוק), **S**aturation (כמה עבודה ממתינה לו) ו-**E**rrors. משאבים: CPU, זיכרון, דיסק, רשת, וגם משאבים לוגיים: thread pools, connection pools, locks, file descriptors, מכסות.

**לשירותים: RED.** **R**ate, **E**rrors, **D**uration לכל endpoint ולכל תלות.

**איך מוצאים בפועל:**
1. **מתחילים מהתסמין:** איזה endpoint, איזה percentile, ממתי.
2. **Distributed tracing** על הבקשות האיטיות: באיזה span הזמן הולך?
3. **Saturation:** איפה יש תור? ב-pool של ה-DB? ב-event loop של Node.js (event loop lag)? ב-GC?
4. **מה השתנה:** deploy, עומס, נתונים, תלות.
5. **מודדים ולא מנחשים:** profiler (flame graph), slow query log, EXPLAIN.

**צווארי בקבוק נפוצים ב-backend:**
- connection pool ל-DB קטן מדי (או גדול מדי, ואז ה-DB קורס).
- שאילתה אחת בלי אינדקס, שהתחילה להיות איטית כשהטבלה גדלה.
- lock contention: שורה אחת שכולם מעדכנים (counter גלובלי).
- event loop חסום ב-Node.js בגלל JSON.parse של payload ענק או regex כבד.
- serialization ו-logging מוגזמים.
- מכסות: Lambda concurrency, throttling של DynamoDB לפי partition.

**חוק Amdahl:** שיפור של רכיב שתופס 10% מהזמן יכול לחסוך לכל היותר 10%. מוצאים קודם את הרכיב הגדול.`),
      example("דוגמה: ה-incident שבו ה-retries הפילו הכול", `**התרחיש (היפותטי):** בשעה 10:02 ה-threat intel החיצוני מאט מ-50ms ל-2s.

**מה קרה:**
- ה-service קורא לו עם timeout של 5s ו-3 retries. כל בקשה מחכה עד 15 שניות.
- Little's Law: concurrency עלה פי 40. ה-thread pool התמלא, וגם בקשות שלא צריכות את ה-threat intel (כמו URLs שכבר ב-cache) נתקעו בתור.
- ה-clients עשו timeout ו-retry. העומס על ה-service גדל פי 2.
- 10:06: outage מלא.

**מה היה צריך להיות:**
- **Timeout של 200ms** (פי 4 מה-P99 הרגיל), retry אחד עם jitter, ו-retry budget.
- **Bulkhead:** pool נפרד לקריאות ל-threat intel, כך שגם אם הוא מלא, בקשות אחרות ממשיכות.
- **Circuit breaker:** אחרי 50% כשלים, מפסיקים לקרוא לו ל-30 שניות.
- **Graceful degradation:** verdict ממקורות פנימיים בלבד, מסומן כחלקי.
- **Load shedding** של analytics ו-prefetch.

**התוצאה הצפויה:** ה-latency עולה מעט, חלק מה-verdicts פחות מלאים, ואין outage.`),
      text("Edge cases ותרחישי כשל", `- **Metastable failure:** המערכת לא חוזרת לבד גם אחרי שהטריגר נעלם, כי ה-retries שומרים על עומס גבוה. צריך לשבור את הלולאה: להוריד תעבורה, retry budgets, ולהחזיר בהדרגה.
- **Load shedding לא מתואם:** כל שכבה זורקת באקראי. בקשה שעברה 3 שכבות ונזרקת ברביעית בזבזה עבודה בכולן. מעדיפים לזרוק כמה שיותר מוקדם.
- **Priority inversion:** בקשה קריטית תלויה בשירות שזורק את הבקשות "הנמוכות", ושם היא מסווגת נמוך. העדיפות צריכה לעבור לאורך השרשרת (header).
- **Autoscaling מול shedding:** אם זורקים בקשות, ה-CPU לא עולה, וה-autoscaler לא מגיב. ה-autoscaler צריך לראות גם את הבקשות שנזרקו.
- **Fallback שמעמיס:** fallback שקורא ל-DB כשה-cache נפל, או לוג ענק על כל דחייה.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "מה קורה במערכת שלכם כשמגיעה פי 3 תעבורה מהקיבולת?"

> **חלשה:** "יש auto scaling, אז נוסיף שרתים."

> **חזקה:** "Autoscaling ייקח דקות, ולא יעזור לרכיבים המשותפים. בזמן הזה, המטרה היא לשמור על goodput. בתוך השירות יש concurrency limit, ומעבר לו דוחים מהר עם 503 ו-Retry-After. דוחים קודם תעבורה שאפשר לוותר עליה, כמו analytics ו-bulk, ושומרים את בדיקות ה-URL של המשתמשים. בקשות שחיכו בתור יותר מה-deadline נזרקות בלי עבודה. בין הרכיבים הפנימיים יש backpressure: תורים חסומים ו-workers ששולפים. ואם תלות לא קריטית איטית, יש degraded mode שמחזיר verdict חלקי."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה ההבדל בין backpressure ל-load shedding?", a: "Backpressure: מאותתים ליצרן להאט, והעבודה מחכה או נחסמת אצלו (תורים חסומים, pull, flow control). Load shedding: זורקים בכוונה חלק מהעבודה כשאין אפשרות להאט את המקור (תעבורת משתמשים)." },
        { q: "2 · למה תור לא חסום הוא רעיון רע?", a: "הוא מסתיר את הבעיה עד שהזיכרון נגמר, ה-latency של כל פריט עולה בלי גבול, ובזמן שהפריט מעובד הלקוח כבר ויתר. תור צריך גבול, ומדיניות למה שקורה כשהוא מלא." },
        { q: "3 · מה זה goodput ולמה הוא חשוב יותר מ-throughput תחת עומס?", a: "Goodput = בקשות שהצליחו ובזמן. תחת עומס יתר, ה-throughput יכול להישאר גבוה בזמן שכל התשובות מגיעות אחרי ה-timeout, ואין בהן תועלת. load shedding שומר על goodput." },
        { q: "4 · איך מחליטים את מי לזרוק?", a: "עדיפויות מוגדרות מראש לפי ערך עסקי (critical, normal, sheddable), זורקים מהנמוכה. עדיפות מועברת בכל השרשרת. בקשות שה-deadline שלהן עבר נזרקות קודם. ותחת עומס, LIFO במקום FIFO." },
        { q: "5 · מה זה metastable failure?", a: "מצב שבו המערכת נשארת למטה גם אחרי שהטריגר עבר, כי העומס הנגרם (retries, cache ריק, תורים) מחזיק אותה שם. שוברים את הלולאה עם retry budgets, הורדה זמנית של תעבורה, ו-warm-up הדרגתי." },
        { q: "6 · ה-P99 קפץ אחרי deploy, ה-CPU נמוך. איך מאתרים את הצוואר?", a: "CPU נמוך + latency גבוה = המתנה. בודקים saturation: connection pool, locks, event loop lag, thread pool, תלות איטית. traces של הבקשות האיטיות, diff של ה-deploy (שאילתה חדשה, call סינכרוני חדש, timeout שהשתנה)." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'הוספתם load shedding לפי concurrency של 200. איך יודעים ש-200 הוא המספר הנכון, ומה קורה כשה-instances משתנים?'",
          choices: [
            { label: "קובעים 200 לפי load test, ומשאירים", outcome: "נקודת התחלה סבירה, אבל ה-N הנכון משתנה עם הקוד, עם ה-downstream ועם סוג הבקשות. מספר סטטי יתיישן.", good: false },
            { label: "מתחילים ממספר מ-load test, ועוברים ל-adaptive concurrency שמחפש את ה-N שבו ה-latency מתחיל לעלות. ה-limit הוא לכל instance, אז הוא מתרחב עם ה-instances", outcome: "נכון. adaptive concurrency (בסגנון TCP Vegas/Gradient) מתאים את עצמו למצב. limit לכל instance מתרחב טבעית עם ה-autoscaling.", good: true },
          ] },
        { situation: "המראיין: 'אתם זורקים בקשות, אז ה-CPU נמוך, וה-autoscaler לא מוסיף instances. מה עושים?'",
          choices: [
            { label: "מבססים את ה-autoscaling גם על rate של הבקשות שנזרקו ועל concurrency, לא רק על CPU", outcome: "נכון. ה-autoscaler צריך לראות את הביקוש האמיתי, כולל מה שנדחה.", good: true },
            { label: "מבטלים את ה-load shedding", outcome: "ואז המערכת קורסת. הבעיה היא ה-metric של ה-autoscaler, לא ה-shedding.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- תחת עומס יתר, המטרה היא goodput: לשרת היטב חלק, ולדחות מהר את השאר.
- Backpressure בין רכיבים: תורים חסומים, pull, flow control.
- Load shedding מול המשתמשים: concurrency limit, deadlines, עדיפויות, דחייה זולה.
- Graceful degradation: fallbacks מתוכננים ונבדקים, וזולים מהמסלול הרגיל.
- Bottlenecks: USE ו-RED, tracing של הבקשות האיטיות, saturation לפני utilization.
- Retries הם הדלק של metastable failures.`),
    ],
    takeaways: [
      "מערכת תחת עומס יתר צריכה להחליט מה היא לא עושה. אחרת היא נכשלת בכל דבר.",
      "Backpressure פנימי ו-load shedding חיצוני משלימים אחד את השני. תור חייב להיות חסום.",
      "דחייה חייבת להיות זולה ומוקדמת, ועם עדיפויות שעוברות לאורך השרשרת.",
      "צווארי בקבוק מאתרים לפי saturation (איפה יש המתנה) ו-tracing, לא לפי CPU בלבד.",
    ],
    interview_tips: [
      "אמרו 'goodput' ותסבירו. זה מראה שאתם מבינים למה throughput גבוה יכול להיות כישלון.",
      "בכל תכנון, הוסיפו משפט: 'תחת עומס יתר, אני זורק קודם את X ושומר את Y'.",
      "ספרו incident (אמיתי או היפותטי) עם timeouts ו-retries. זה מחבר את כל המושגים.",
    ],
    test: quizTest([
      mcq("worker קורא מתור, והיצרן מהיר ממנו פי 2 לאורך שעות. התור לא חסום. מה יקרה?", ["כלום, התור יספוג", "התור יגדל עד אובדן זיכרון או עלויות, וה-latency של כל הודעה יעלה בלי גבול", "היצרן יאט אוטומטית", "ה-worker יאיץ"], 1, "תור לא חסום מזיז את הבעיה. צריך גבול, backpressure, והגדלת הצרכנים."),
      mcq("בקשה חיכתה בתור הפנימי 4 שניות, וה-timeout של ה-client הוא 3 שניות. מה עושים?", ["מעבדים אותה, כבר הגיעה", "זורקים אותה בלי לעבד, כי ה-client כבר ויתר", "מעבירים לשרת אחר", "שולחים 429"], 1, "עבודה על בקשה שה-client ויתר עליה היא בזבוז בדיוק כשחסרה קיבולת."),
      mcq("CPU על 20%, P99 עלה פי 10, ה-thread pool מלא. מה הצוואר הסביר?", ["CPU", "המתנה לתלות איטית (DB/API) או ל-lock, שממלאת את ה-pool", "רוחב פס", "זיכרון"], 1, "CPU נמוך עם pool מלא = המתנה. Saturation של משאב לוגי."),
      mcq("ה-threat intel החיצוני נפל. מה graceful degradation נכון ל-API של verdicts?", ["להחזיר 500 לכל בקשה", "להחזיר verdict ממקורות פנימיים ו-cache (stale-on-error), מסומן כחלקי", "לנסות שוב בלולאה עד שיחזור", "להחזיר 'בטוח' לכל URL"], 1, "תשובה פחות מלאה, מסומנת, עדיפה על שגיאה. 'בטוח' תמיד מסוכן במוצר אבטחה."),
      mcq("אחרי שה-DB התאושש מתקלה של 2 דקות, המערכת ממשיכה להיות למטה עוד 20 דקות. מה התופעה?", ["Cache stampede רגיל", "Metastable failure: retries ו-cache ריק מחזיקים עומס גבוה גם אחרי שהטריגר עבר", "Clock skew", "Hot partition"], 1, "שוברים את הלולאה: retry budget, הורדת תעבורה, חזרה הדרגתית."),
    ],
    "הסבירו במילים שלכם, כאילו למראיין: ה-API לבדיקת URLs מקבל פי 3 מהקיבולת למשך 20 דקות. מה המערכת שלכם עושה כדי להמשיך להגן על משתמשים? התייחסו ל-load shedding, לעדיפויות, ל-backpressure ול-graceful degradation.",
    "תשובה חזקה: (1) המטרה: goodput, לא throughput; (2) load shedding: concurrency limit לכל instance, דחייה מהירה וזולה עם 503 ו-Retry-After, וזריקה של בקשות שעבר ה-deadline שלהן; (3) עדיפויות: url-check של משתמשים לפני bulk/analytics, עדיפות שעוברת בשרשרת; (4) backpressure: bulk עובר לתור חסום עם workers; (5) degradation: verdict חלקי ממקורות זמינים, fallback בתוסף (רשימה מקומית); (6) autoscaling לפי ביקוש אמיתי כולל הבקשות שנזרקו; (7) זהירות מ-retries. ניקוד נמוך ל'auto scaling יטפל'."),
  }),

  "hs-design": lesson({
    title: "תרגיל: API ל-50,000 RPS עם Latency נמוך",
    intro: "התרגיל המרכזי של המודול. כמו בראיון: כותבים תכנון מלא, ורק אחר כך פותחים את הכרטיסיות עם שאלות ההמשך. 35–40 דקות כתיבה.",
    blocks: [
      text("הבעיה", `**התרחיש (היפותטי):** פלטפורמת אבטחה חושפת API לבדיקת URL:

~~~
GET /v1/check?url=<url>
→ { verdict: "safe" | "malicious" | "suspicious" | "unknown", categories: [...], ttl_seconds: 300 }
~~~

**דרישות:**
- 50K RPS בשיא, צפי ל-100K בעוד 18 חודשים. התעבורה מהתוסף של המשתמשים ומלקוחות B2B.
- Latency: P99 מתחת ל-50ms בצד השרת. P50 מתחת ל-10ms.
- זמינות 99.95%.
- התפלגות: 1% מה-domains מייצרים 80% מהבקשות. 30% מה-URLs לא נראו מעולם.
- verdict מגיע ממאגר מוניטין (עשרות מיליוני רשומות שמתעדכנות כל הזמן) ולפעמים גם מניתוח עומק שלוקח 2–5 שניות.
- שינוי verdict ל"זדוני" צריך להשפיע תוך פחות מ-2 דקות.

אין צורך בקוד. כתבו כמו בראיון.`),
      text("איך לעבוד על התרגיל", `1. **שאלות הבהרה והנחות** (5 דק׳).
2. **הערכת עומס:** RPS, hit rate נדרש, נפח נתונים, concurrency (5 דק׳).
3. **API ומודל נתונים** (3 דק׳).
4. **High-level architecture:** הרכיבים ומסלול הבקשה (7 דק׳).
5. **Deep dive:** caching, URLs לא מוכרים (ניתוח של 2–5s לא יכול להיות במסלול הסינכרוני!), invalidation (10 דק׳).
6. **Bottlenecks, כשלים ועומס יתר** (5 דק׳).
7. **Trade-offs** (3 דק׳).`),
      check("ניתוח עומק לוקח 2–5 שניות, וה-P99 צריך להיות מתחת ל-50ms. מה עושים עם URL לא מוכר?",
        ["מחכים לניתוח, זה רק 30% מהבקשות", "מחזירים מייד verdict ראשוני ('unknown' או לפי סימנים זולים) עם TTL קצר, ושולחים את ה-URL לניתוח אסינכרוני בתור", "מגדילים את ה-timeout", "דוחים את הבקשה"], 1,
        "אי אפשר לשים 5 שניות במסלול של 50ms. מנתקים: תשובה מהירה עכשיו, תשובה מלאה לבקשה הבאה. ה-TTL הקצר דואג שהלקוח ישאל שוב."),
      questions("אחרי שכתבתם: על מה מראיין יאתגר אתכם", [
        { q: "הערכת עומס: מה ה-hit rate שאתם צריכים, ואיך מגיעים אליו?", a: "אם ה-DB של המוניטין עומד, נניח, ב-5K RPS, אז מ-50K צריך hit rate של 90% לפחות, ובפועל 95%+ כדי שיהיה מרווח. 1% מה-domains = 80% מהבקשות, אז cache לפי domain (לא רק URL מלא) מגיע לזה בקלות. 30% URLs חדשים: verdict לפי domain + negative caching." },
        { q: "Latency: מה התקציב של כל שלב ב-P99 של 50ms?", a: "LB/TLS ~2–5ms, L1 מקומי <1ms, Redis ~1–2ms, DB במקרה miss ~5–15ms (עם אינדקס על המפתח), ו-serialization. ניתוח עומק לעולם לא במסלול. timeouts קשיחים לכל תלות לפי התקציב." },
        { q: "ארכיטקטורה: מה המבנה הבסיסי?", a: "CDN/WAF → L7 LB → stateless check service (L1 cache) → Redis Cluster (L2) → reputation store (DynamoDB/Cassandra/Postgres עם read replicas, key-value לפי domain/URL hash). URL לא מוכר → תור (SQS/Kafka) → analysis workers → כתיבה ל-store → אירוע invalidation." },
        { q: "Invalidation: איך verdict חדש מגיע תוך 2 דקות?", a: "כתיבה ל-store מפרסמת אירוע verdict_changed (CDC או stream), consumers בכל region מוחקים או מעדכנים ב-Redis. L1 עם TTL של שניות. TTL ב-Redis קצר מספיק כרשת ביטחון (למשל 5 דק׳). מנטרים lag." },
        { q: "Hot keys: domain פופולרי אחד הוא 3% מכל הבקשות.", a: "L1 מקומי בכל instance (TTL 1–5s) תופס את רובם. שכפול המפתח ב-Redis לכמה עותקים אם צריך. בלי זה, shard אחד מקבל 1,500 RPS ממפתח אחד, וזה עוד בסדר, אבל ב-100K זה כבר 3K." },
        { q: "כשלים: Redis של region נפל.", a: "L1 ממשיך לשרת את החמים. concurrency limit מול ה-DB, load shedding של bulk, verdict לפי domain בלבד כ-degraded. replicas ו-failover אוטומטי. אם region שלם נופל: GeoDNS/health-based routing ל-region אחר, עם קיבולת שתוכננה לזה." },
        { q: "עומס יתר: פי 2 מהשיא לחצי שעה.", a: "Autoscaling ל-stateless (לפי concurrency/RPS), headroom, load shedding לפי עדיפות (תוסף לפני bulk), bulk לתור אסינכרוני. ה-DB מוגן ב-hit rate ו-concurrency limit." },
        { q: "Trade-off: למה לא להחזיר תמיד verdict מלא, גם אם זה לוקח זמן?", a: "Latency של התוסף משפיע ישירות על חוויית הגלישה, וניתוח של שניות בכל URL חדש לא אפשרי. הפשרה: תשובה מהירה עם verdict ראשוני ו-TTL קצר, ותשובה מלאה מהבקשה הבאה. המחיר: חלון קצר שבו URL זדוני חדש עדיין לא מסווג. מצמצמים אותו עם סימנים זולים בזמן אמת (גיל הדומיין, דמיון לדומיינים מוכרים)." },
      ]),
      diagram("פתרון לדוגמה (לפתוח אחרי שכתבתם)", `flowchart LR
  CL["Extension / B2B"] --> EDGE["CDN + WAF"]
  EDGE --> LB["L7 LB"]
  LB --> SVC["Check service x N, L1 cache"]
  SVC --> RC[("Redis Cluster L2")]
  RC -- "miss" --> REP[("Reputation store, key by domain and URL hash")]
  SVC -- "unknown URL" --> Q["Analysis queue"]
  Q --> W["Analysis workers"]
  W --> REP
  REP -- "change events" --> INV["Invalidator per region"]
  INV --> RC`),
      text("סיכום: מה הופך תשובה כזאת לחזקה", `- **ניתוק של העבודה האיטית מהמסלול הסינכרוני.** זה הלב של התרגיל.
- **Hit rate מחושב** מתוך הקיבולת של ה-DB, ושימוש בהתפלגות (1% = 80%).
- **תקציב latency לכל שלב** ו-timeouts בהתאם.
- **Invalidation מבוסס אירועים** עם TTL כרשת ביטחון.
- **תוכנית ל-cache ריק ולעומס יתר.**
- **Trade-off מנוסח:** מהירות מול שלמות ה-verdict, וכיצד מצמצמים את הסיכון.`),
    ],
    takeaways: [
      "ב-API עם latency נמוך, כל עבודה איטית יוצאת מהמסלול הסינכרוני לתור.",
      "Hit rate נגזר מקיבולת ה-DB, וההתפלגות של המפתחות קובעת כמה קל להגיע אליו.",
      "תקציב latency לכל שלב מחייב timeouts קשיחים ומגדיר מה מותר במסלול.",
    ],
    interview_tips: [
      "בנו את תקציב ה-latency בקול: 'מתוך 50ms, ל-Redis אני נותן 2ms, ל-DB במקרה miss 15ms'.",
      "זהו בעצמכם את הנקודה הקשה ('ניתוח של 5 שניות לא נכנס ל-50ms') לפני שהמראיין שואל.",
      "סיימו ב-trade-off מפורש ובמה שהייתם מודדים.",
    ],
    test: writtenTest(
      `## Design an API capable of handling 50,000 RPS with low latency

לפי התרחיש בשיעור (API לבדיקת URL, 50K RPS → 100K, P99 < 50ms, 99.95%, 1% מה-domains = 80% מהבקשות, 30% URLs חדשים, ניתוח עומק של 2–5s, ושינוי ל'זדוני' תוך 2 דקות), כתבו:

1. **שאלות הבהרה והנחות.**
2. **הערכת עומס:** RPS היום ובעתיד, hit rate נדרש, concurrency, נפח נתונים.
3. **API ומודל נתונים:** מה המפתח, מה נשמר.
4. **High-level architecture** ומסלול של בקשה: hit, miss, ו-URL לא מוכר.
5. **Caching:** שכבות, TTL, invalidation, stampede ו-hot keys.
6. **Latency:** תקציב לכל שלב, ו-timeouts.
7. **Bottlenecks ועומס יתר:** מה נשבר ראשון ב-100K, ומה קורה בפי 2 מהשיא.
8. **Failure scenarios:** Redis נפל, ה-store איטי, region נפל.
9. **Trade-offs:** לפחות שניים, מנוסחים כ"בחרתי X כי Y, המחיר Z".`,
      "תכנון כתוב לפי 9 הסעיפים. אפשר נקודות, טבלאות ודיאגרמה בטקסט. בערך 500–900 מילים.",
      [
        "הערכת עומס עם מספרים, כולל hit rate שנגזר מקיבולת ה-DB ושימוש בהתפלגות של המפתחות",
        "ניתוק ניתוח העומק מהמסלול הסינכרוני (תור + verdict ראשוני עם TTL קצר)",
        "תכנון caching מלא: שכבות, TTL לפי staleness, invalidation מבוסס אירועים, stampede ו-hot keys",
        "תקציב latency לכל שלב ו-timeouts שתואמים לו",
        "זיהוי bottlenecks ותוכנית לעומס יתר (load shedding לפי עדיפות, autoscaling, תורים)",
        "תרחישי כשל ריאליים עם התנהגות מוגדרת (degraded mode)",
        "Trade-offs מנוסחים בבהירות עם המחיר של כל בחירה",
      ],
    ),
  }),
};
