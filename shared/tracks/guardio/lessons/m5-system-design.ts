// Module 5: how to run a backend system design interview, and the final exam.
import type { LessonContent } from "../../../../src/domain/records";
import { check, lesson, text, writtenTest } from "../../blocks";
import { SD_DEFEND } from "./m5/sd-defend";
import { SD_METHOD } from "./m5/sd-method";

export const M5_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "sd-method": SD_METHOD,

  "sd-defend": SD_DEFEND,

  "final-exam": lesson({
    title: "מבחן מסכם: High Scale Backend ברמת Mid/Senior",
    intro: "המבחן בודק הבנה, לא זיכרון. החלק הראשון הוא חימום של 8 שאלות קצרות עם משוב מיידי (לא נכנסות לציון). החלק השני הוא המבחן עצמו: 6 חלקים כתובים, כולל תרחיש System Design מלא, שנבדקים ומקבלים ציון ומשוב מפורט. הקדישו 60–70 דקות, בלי לחזור לשיעורים באמצע.",
    blocks: [
      text("איך המבחן בנוי", `| חלק | מה נבדק | זמן מומלץ |
|---|---|---|
| חימום (8 שאלות) | בחירה לפי אילוצים, מיידי | 10 דק׳ |
| A. הבנה | הסבר מנגנון במילים שלכם | 8 דק׳ |
| B. בחירה לפי אילוצים | התאמת פתרון לדרישה | 8 דק׳ |
| C. זיהוי Bottleneck | ניתוח מערכת נתונה | 8 דק׳ |
| D. ניתוח כשל | תרחיש תקלה | 8 דק׳ |
| E. שאלה פתוחה | trade-off מורכב | 6 דק׳ |
| F. System Design | תרחיש מלא | 20 דק׳ |

אחרי ההגשה תקבלו ציון לכל ממד, את הנקודות החזקות, את מה שחסר, ותשובה לדוגמה. מה שלא ידעתם ייכנס למחברת הטעויות.`),
      check("חימום 1 · login לפורטל, 5 ניסיונות ב-15 דקות לכל username, ו-Redis של ה-limiter לא זמין. מה ההתנהגות הנכונה?",
        ["Fail open: לא חוסמים", "Fail closed (או limiter מקומי קפדני) ונעילת חשבון durable ב-DB כגיבוי", "Retry ל-Redis עד שיחזור", "להעביר ל-region אחר"], 1,
        "ב-login ה-limiter הוא בקרת אבטחה. fail open פותח brute force."),
      check("חימום 2 · API עם P50 של 6ms ו-P99 של 1.2s, CPU על 30%. מה הכי סביר?",
        ["חסר CPU", "זנב שנגרם מהמתנה: timeout/retry לתלות, GC, lock, או cache miss ל-DB איטי", "רוחב פס", "DNS"], 1,
        "P50 טוב ו-CPU נמוך = הבעיה בזנב ובהמתנה. traces של הבקשות האיטיות."),
      check("חימום 3 · מונה שימוש ללקוח שמתעדכן 5,000 פעמים בשנייה, ומשמש לחיוב חודשי. מה מתאים?",
        ["SELECT FOR UPDATE על שורה אחת ב-Postgres", "אגרגציה בזיכרון/Redis לאכיפה, ו-stream של usage events שמסוכם durable ל-DB לחיוב", "Optimistic locking עם version", "Sliding log"], 1,
        "שורה חמה + דרישת דיוק לחיוב → הפרדה בין אכיפה מהירה למדידה durable."),
      check("חימום 4 · Kafka topic עם 12 partitions, key = tenant_id. לקוח אחד = 35% מהאירועים, וה-lag שלו גדל. מה הפתרון?",
        ["להוסיף consumers", "להוסיף partitions", "key עדין יותר (tenant + device) אם הסדר נחוץ רק ברמת device", "להעביר ל-SQS FIFO"], 2,
        "consumers ו-partitions לא עוזרים כשכל האירועים על key אחד."),
      check("חימום 5 · Cache-aside, TTL של 10 דקות. אחרי deploy, כל ה-pods עולים עם L1 ריק ו-Redis מקבל פי 8 עומס. מה עוזר הכי הרבה?",
        ["TTL ארוך יותר", "Rolling deploy הדרגתי ו-warm-up של המפתחות החמים לפני תעבורה מלאה", "Write-through", "להוריד את ה-L1"], 1,
        "thundering herd אחרי deploy. מחזירים תעבורה בהדרגה."),
      check("חימום 6 · שירות קורא ל-vendor עם timeout של 10s, ו-3 retries. ה-vendor מאט ל-8s. מה יקרה תחת 5K RPS?",
        ["רק הבקשות ל-vendor יאטו", "Concurrency מתפוצץ (Little's Law), ה-pools מתמלאים, וכל השירות מאט או נופל", "ה-retries יפתרו את זה", "ה-vendor יתאושש"], 1,
        "צריך timeout לפי P99, bulkhead, breaker ו-fallback."),
      check("חימום 7 · שינוי verdict ל'זדוני' חייב להגיע ללקוחות תוך דקה, וה-TTL ב-Redis הוא שעה. מה התיקון?",
        ["TTL של דקה לכל המפתחות", "Invalidation מבוסס אירועים לכל region, ו-TTL קצר יותר כרשת ביטחון, עם מעקב lag", "Write-behind", "להסיר את ה-cache"], 1,
        "TTL של דקה לכולם יוריד את ה-hit rate ויעמיס על ה-store."),
      check("חימום 8 · 'רוצים exactly once' לעיבוד אירועים שכותב ל-Postgres. מה התשובה המדויקת?",
        ["Kafka transactions פותרות", "At-least-once + upsert/unique constraint לפי event_id באותה transaction של הכתיבה", "At-most-once", "SQS FIFO פותר"], 1,
        "ההשפעה צריכה להיות idempotent במקום שבו היא נכתבת."),
      text("לפני שמתחילים את החלק הכתוב", `- כתבו בנקודות. מבנה ברור עדיף על פרוזה.
- בכל חלק, נמקו. "בחרתי X" בלי "כי" מקבל מעט נקודות.
- בחלק F, השתמשו בסדר משיעור sd-method.
- אם אתם לא יודעים משהו, כתבו את ההנחה ואת הכיוון. זה עדיף על דילוג.`),
    ],
    takeaways: [
      "המבחן בודק נימוקים: בחירה לפי אילוצים, זיהוי bottleneck, ניתוח כשל ו-trade-offs.",
      "מה שלא ידעתם נכנס למחברת הטעויות. חזרו עליו ביום של הראיון.",
    ],
    interview_tips: [
      "אחרי המבחן, קראו את התשובה לדוגמה בקול. זה תרגול לאופן שבו תדברו בראיון.",
      "החלשים שבממדים הם מה שכדאי לחזור עליו מחר בבוקר, לא כל החומר.",
    ],
    test: writtenTest(
      `## מבחן מסכם

ענו על כל 6 החלקים. ציינו בכל תשובה את מספר החלק.

**A. הבנה.** הסבירו במילים שלכם למה INCR ואחריו EXPIRE כשתי פקודות נפרדות הם באג ב-rate limiter מבוזר, ולמה Lua script פותר את זה. מה המחיר של Lua, ומה קורה ב-Redis Cluster כשהסקריפט נוגע בשני מפתחות?

**B. בחירה לפי אילוצים.** לכל אחד מהבאים בחרו אלגוריתם/מנגנון ונמקו במשפט או שניים:
1. API ציבורי שבו לקוחות שולחים bursts לגיטימיים, עם מיליוני API keys.
2. שליחה ל-vendor חיצוני שחוסם כל חריגה מעל 100 בקשות בשנייה.
3. מכסה של 3 בקשות OTP בשעה לכל מספר טלפון.
4. אכיפה של limit ללקוח B2B שמגיע מ-3 regions, עם תקציב latency של 2ms.

**C. זיהוי Bottleneck.** מערכת: 40 pods של API (stateless), Redis Cluster אחד ל-cache ול-rate limiting יחד, Postgres primary עם 2 replicas, ו-Lambda שקורא מ-SQS וכותב ל-Postgres. התעבורה גדלה פי 5. ציינו את שלושת ה-bottlenecks הראשונים שאתם צופים, בסדר, ולמה. לכל אחד: מה הייתם משנים.

**D. ניתוח כשל.** בשעת שיא, ה-primary של Postgres עובר failover שלוקח 40 שניות. תארו מה קורה לאורך הזמן במערכת מחלק C: ל-API, ל-Lambda ול-SQS, למשתמשים. מה בתכנון מונע outage מתמשך אחרי שה-DB חוזר? (רמז: retries, connections, lag.)

**E. שאלה פתוחה.** "שינוי verdict ל'זדוני' צריך להגיע לכל המשתמשים תוך 30 שניות, אבל ה-API צריך P99 של 20ms ו-hit rate של 97%." הסבירו את המתח בין הדרישות, ואיך הייתם מאזנים ביניהן. מה ה-trade-off שאתם בוחרים ומה המחיר?

**F. System Design.** תכננו שירות שסורק כל קובץ שלקוחות B2B מעלים (מסמכים, קבצים מצורפים) ומחזיר verdict: 20M קבצים ביום, גודל ממוצע 2MB ועד 500MB, סריקה של 1–30 שניות לקובץ, לקוח אחד יכול להעלות 1M קבצים בבת אחת, והלקוחות רוצים לדעת את התוצאה תוך 2 דקות ב-P95. כללו: הבהרות והנחות, הערכת עומס, ארכיטקטורה ומסלול של קובץ, איך מתמודדים עם הלקוח שמעלה מיליון, idempotency, כשלים, ו-2 trade-offs.`,
      "6 תשובות מסומנות A עד F. נקודות וטבלאות מומלצות. בערך 1,000–1,600 מילים בסך הכול.",
      [
        "A: הסבר נכון של ה-race/אובדן TTL, אטומיות של Lua, המחיר (חסימת shard, O(1)) ו-CROSSSLOT/hash tags",
        "B: בחירות מנומקות ונכונות (Token Bucket; Leaky bucket/תור בקצב קבוע; Sliding log; מכסה לכל region + סנכרון אסינכרוני)",
        "C: זיהוי bottlenecks מנומק (Redis משותף ל-cache ול-limiter, connections ל-Postgres מ-pods ומ-Lambda, primary לכתיבות/replica lag) ושינויים מעשיים",
        "D: ניתוח כשל לאורך זמן: timeouts, retries ו-backoff, connections, SQS כ-buffer ו-lag, DLQ, idempotency, וחזרה הדרגתית בלי retry storm",
        "E: זיהוי המתח בין staleness ל-hit rate/latency, ופתרון מאוזן (invalidation מבוסס אירועים, TTL שונה לפי verdict, L1 קצר) עם מחיר מפורש",
        "F: תכנון מלא ומסודר: הערכת עומס נכונה, upload ישיר לאחסון ותור, workers עם autoscaling לפי backlog, fairness בין לקוחות (תור/מכסה לכל tenant), idempotency לפי hash של הקובץ, כשלים ו-trade-offs",
      ],
    ),
  }),
};
