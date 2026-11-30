// Module 1: Rate Limiting. The topic the recruiter named, so it gets the most depth.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, lesson, questions, text, writtenTest } from "../../blocks";
import { RL_ALGORITHMS } from "./m1/rl-algorithms";
import { RL_DISTRIBUTED } from "./m1/rl-distributed";
import { RL_SCALE_FAILURE } from "./m1/rl-scale-failure";
import { RL_WHY } from "./m1/rl-why";

export const M1_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "rl-why": RL_WHY,

  "rl-algorithms": RL_ALGORITHMS,

  "rl-distributed": RL_DISTRIBUTED,

  "rl-scale-failure": RL_SCALE_FAILURE,

  "rl-design": lesson({
    title: "תרגיל: Distributed Rate Limiter ל-30,000+ RPS",
    intro: "זה התרגיל המרכזי של המודול, והכי סביר שתקבלו בראיון. הפעם לא קוראים פתרון: כותבים תכנון מלא, ורק אחר כך פותחים את הכרטיסיות שמראות על מה מראיין יאתגר. מומלץ לעבוד עם שעון: 35 דקות לכתיבה, כמו בראיון.",
    blocks: [
      text("הבעיה", `**התרחיש (היפותטי):** אתם מתכננים את ה-rate limiting של פלטפורמת אבטחה. יש שלושה סוגי תעבורה:

1. **תוסף דפדפן** של מיליוני משתמשים, ששולח בקשת \`url-check\` לכל דף שנפתח. בשיא כ-30K RPS, צפי ל-60K בשנה.
2. **API ל-B2B:** כ-2,000 לקוחות ארגוניים, כל אחד עם חבילה משלו (100 עד 5,000 RPS), כולל בקשות bulk של עד 500 URLs.
3. **Login ופורטל ניהול**: תעבורה נמוכה, אבל יעד לניסיונות פריצה.

**אילוצים:**
- תקציב latency של ה-limiter: עד 2ms ב-P99.
- 3 regions (us-east, eu-west, ap-southeast). לקוחות B2B גדולים שולחים מכמה regions.
- ה-backend של בדיקת URL עומד בבטחה ב-45K RPS לכל region.
- הדרישה העסקית: אסור שהגנת המשתמשים תיפסק בגלל ה-limiter.

אין צורך בקוד. כתבו כמו שהייתם מדברים בראיון, בסדר הגיוני.`),
      text("איך לעבוד על התרגיל", `1. **5 דקות:** כתבו את שאלות ההבהרה שהייתם שואלים, ואת ההנחות שאתם בוחרים במקום התשובות.
2. **5 דקות:** הערכת עומס: כמה בדיקות limit בשנייה, כמה מפתחות, כמה זיכרון, כמה פעולות Redis.
3. **10 דקות:** הארכיטקטורה: איפה אוכפים כל limit, באיזה אלגוריתם ולמה, מה המפתח.
4. **10 דקות:** Redis: מבנה המפתחות, אטומיות, sharding, hot keys, latency.
5. **5 דקות:** כשלים ו-multi-region: מה קורה כש-Redis נופל, כש-region נופל, וכשלקוח מעביר תעבורה בין regions.

אחרי שהגשתם, עברו על הכרטיסיות למטה והשוו. המבחן נבדק על ידי ה-AI לפי אותם קריטריונים שמראיין היה בודק.`),
      check("לפני שמתחילים: מה השאלה שהכי משפיעה על כל התכנון?",
        ["באיזו שפה כתוב השירות", "מה כל limit מגן עליו (משתמשים, עלות, downstream, אבטחה) ומה המחיר של חריגה ממנו", "כמה זיכרון יש ל-Redis", "האם להשתמש ב-Kubernetes"], 1,
        "המטרה של כל limit קובעת את המפתח, את הדיוק הנדרש ואת מדיניות הכשל. כל השאר נגזר מזה."),
      questions("אחרי שכתבתם: על מה מראיין יאתגר אתכם", [
        { q: "בחירת אלגוריתם: למה Token Bucket לתוסף ולא Fixed Window?", a: "לתוסף יש bursts לגיטימיים (טעינת דף = עשרות בקשות). Token Bucket מגדיר burst (capacity) בנפרד מהממוצע (rate), עם זיכרון קבוע למיליוני מפתחות. Fixed Window יחסום bursts באמצע דקה ויאפשר פי 2 בגבול. ל-login: Sliding Log (limit נמוך ומדויק). ל-B2B: Token Bucket משוקלל לפי מספר ה-URLs." },
        { q: "מיקום האכיפה: למה לא הכול ב-API Gateway?", a: "שכבות: WAF/edge לפי IP ו-ASN נגד הצפות ותעבורה לא מאומתת; ה-gateway מאמת API key; ה-service אוכף tenant plan, עלות משוקללת ו-limits היררכיים, כי רק שם יש את ההקשר. בנוסף, global limit לכל region מול ה-45K של ה-backend, כ-load shedding." },
        { q: "Storage ומפתחות: איך נראה המפתח, וכמה זיכרון?", a: "rl:{install_id} ל-Token Bucket של התוסף (hash: tokens, ts), TTL קצר (בערך capacity/rate × 2). מיליוני מפתחות פעילים × בערך 100 בתים = מאות MB. B2B: rl:{tenant}:plan ו-rl:{tenant}:user עם hash tag משותף, כדי שסקריפט אחד יבדוק את שניהם. Redis Cluster נפרד מה-cache." },
        { q: "Consistency: מה קורה עם לקוח B2B שמגיע מ-3 regions?", a: "מכסה מקומית לכל region לפי השימוש, וסנכרון אסינכרוני כל שנייה עם חלוקה מחדש. חריגה אפשרית קטנה ומוגבלת בזמן, ומקבלים אותה. Redis גלובלי לא עומד בתקציב של 2ms. מונה החיוב, אם יש, נבנה בנפרד מ-log durable." },
        { q: "Latency: איך עומדים ב-2ms ב-P99?", a: "Redis באותו AZ, connection pool, EVALSHA לסקריפט O(1), timeout של 2–3ms. ללקוחות ענקיים ולתעבורה שרחוקה מה-limit: lease של tokens לכל שרת, כך שרוב הבקשות לא פונות ל-Redis בכלל. מודדים את ה-latency של ה-limiter בנפרד." },
        { q: "Failure handling: Redis נפל. מה כל endpoint עושה?", a: "Circuit breaker סביב Redis. url-check: fail open עם limiter מקומי (limit/N לפי מספר השרתים), כי הדרישה העסקית היא לא להפסיק את ההגנה. Login/OTP: fail closed עם 503 ו-Retry-After, ובקרה durable נוספת (נעילת חשבון ב-DB). load shedding מקומי מגן על ה-backend בכל מקרה. Alert על degraded mode." },
        { q: "Scaling: התעבורה הוכפלה ל-60K RPS. מה נשבר ראשון?", a: "ה-state המשותף ו-hot keys, לא שרתי האפליקציה. מוסיפים shards (מחושב: RPS × פעולות ÷ 50% מקיבולת shard), מגדילים את חלק הבקשות שמטופלות מקומית (lease), ובודקים את ה-global limit מול הקיבולת החדשה של ה-backend." },
        { q: "שאלת המשך קשה: לקוח מתלונן שנחסם כשה-dashboard שלו מראה 70% מהמכסה.", a: "סיבות אפשריות: חלון האכיפה קצר מהחלון בדשבורד (שיא של דקה בממוצע של שעה); limit ברמה אחרת (user או endpoint); חלוקה לא נכונה בין regions אחרי שינוי בתעבורה; או עלות משוקללת. פתרון: ב-429 לציין איזה limit נפגע, ולתת metrics ברזולוציה של האכיפה." },
      ]),
      diagram("פתרון לדוגמה (לפתוח אחרי שכתבתם)", `flowchart LR
  EXT["Extension"] --> EDGE["CDN / WAF: IP and ASN limits"]
  B2B["B2B client"] --> EDGE
  EDGE --> GW["API Gateway: auth, API key"]
  GW --> SVC["URL-check service x N"]
  SVC --> LOC["Local limiter: leases, fallback"]
  LOC --> RC[("Redis Cluster per region, Lua token bucket")]
  SVC --> SHED["Load shedder: 45K per region"]
  SHED --> BE["Reputation backend"]
  RC -. "1s async usage sync" .-> SYNC["Cross-region quota sync"]`, `זה רק כיוון אחד אפשרי. תשובה אחרת עם נימוק טוב יכולה לקבל ציון מלא.`),
      text("סיכום: מה הופך תשובה כזאת לחזקה", `- מתחילים מ**מה כל limit מגן עליו**, לא מאלגוריתם.
- **מספרים:** 30K → 60K RPS, מיליוני מפתחות × 100 בתים, פעולות לשנייה ל-shard.
- **אלגוריתם שונה לכל מטרה**, עם המחיר של כל בחירה.
- **אטומיות** (Lua, hash tags) ו**latency** (AZ, timeout, lease).
- **מדיניות כשל לכל endpoint** שנגזרת מהדרישה העסקית.
- **Multi-region כ-trade-off מודע** של consistency מול latency.`),
    ],
    takeaways: [
      "תכנון rate limiter נבנה מהמטרה של כל limit: היא קובעת מפתח, אלגוריתם, דיוק ומדיניות כשל.",
      "ב-30K+ RPS ה-state המשותף ו-hot keys הם צוואר הבקבוק, ו-hybrid מקומי הוא הכלי המרכזי.",
      "מדיניות כשל ו-multi-region הן החלטות עסקיות שמנוסחות כ-trade-offs, לא כ'בסדר, יש replica'.",
    ],
    interview_tips: [
      "בתרגיל כזה בראיון: 5 דקות שאלות והנחות, ואז לצייר. אל תתחילו מ-Lua.",
      "אמרו בקול את ההנחות שבחרתם במקום תשובות שלא קיבלתם.",
      "סיימו עם 'מה הייתי מודד בפרודקשן': rate של 429 לפי לקוח, latency של ה-limiter, זמן ב-degraded mode.",
    ],
    test: writtenTest(
      `## Design a Distributed Rate Limiter for 30,000+ RPS

לפי התרחיש בשיעור (תוסף דפדפן, API ל-B2B עם bulk, login, 3 regions, תקציב של 2ms, backend שעומד ב-45K RPS לכל region, ודרישה שההגנה לא תיפסק), כתבו תכנון שעונה על:

1. **שאלות הבהרה והנחות:** 3–5 שאלות, וההנחה שבחרתם לכל אחת.
2. **הערכת עומס:** בדיקות limit בשנייה (היום ובעוד שנה), מספר מפתחות, זיכרון, פעולות Redis ומספר shards.
3. **בחירת אלגוריתם:** לכל סוג תעבורה, עם נימוק ומה מקריבים.
4. **מיקום האכיפה:** מה נאכף ב-edge, ב-gateway וב-service, ולמה.
5. **Storage:** מבנה המפתחות, אטומיות (איך נמנעים מ-race), sharding ו-hot keys.
6. **Consistency ו-multi-region:** איך מתמודדים עם לקוח שמגיע מכמה regions, ומה המחיר.
7. **Latency:** איך עומדים ב-2ms ב-P99.
8. **Failure handling:** מה קורה כש-Redis איטי או נופל, לכל סוג תעבורה.
9. **Scaling:** מה נשבר ראשון כשהתעבורה מוכפלת.`,
      "תכנון כתוב מסודר לפי 9 הסעיפים. אפשר נקודות, טבלאות ופסאודו-קוד. בערך 500–900 מילים.",
      [
        "שאלות הבהרה רלוונטיות והנחות מפורשות במקום שאין מידע",
        "הערכת עומס עם מספרים סבירים: פעולות לשנייה, מפתחות, זיכרון ומספר shards",
        "בחירת אלגוריתם מנומקת לכל סוג תעבורה, כולל מה מקריבים (burst, דיוק, זיכרון)",
        "אכיפה בשכבות (edge, gateway, service) והפרדה בין per-tenant ל-global/load shedding",
        "אטומיות נכונה ב-Redis (Lua או מקבילה), hash tags ב-Cluster, וטיפול ב-hot keys",
        "Multi-region כ-trade-off מודע בין consistency ל-latency, עם הערכת החריגה",
        "Failure handling: timeout קצר, circuit breaker, ומדיניות fail open/closed שונה לפי endpoint ומנומקת",
        "זיהוי נכון של מה נשבר ראשון בסקייל, ותוכנית מעשית",
      ],
    ),
  }),
};
