// Module 2: High Scale Architecture.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, lesson, questions, text, writtenTest } from "../../blocks";
import { HS_CACHING } from "./m2/hs-caching";
import { HS_LATENCY_CAPACITY } from "./m2/hs-latency-capacity";
import { HS_OVERLOAD } from "./m2/hs-overload";
import { HS_SCALING_LB } from "./m2/hs-scaling-lb";

export const M2_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "hs-latency-capacity": HS_LATENCY_CAPACITY,

  "hs-scaling-lb": HS_SCALING_LB,

  "hs-caching": HS_CACHING,

  "hs-overload": HS_OVERLOAD,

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
