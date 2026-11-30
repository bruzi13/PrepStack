// Module 4: Databases Under Load.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, lesson, questions, text, writtenTest } from "../../blocks";
import { DB_MODELING } from "./m4/db-modeling";
import { DB_SCALE } from "./m4/db-scale";
import { DB_TRANSACTIONS } from "./m4/db-transactions";

export const M4_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "db-modeling": DB_MODELING,

  "db-transactions": DB_TRANSACTIONS,

  "db-scale": DB_SCALE,

  "db-design": lesson({
    title: "תרגיל: אחסון High-throughput לפלטפורמת אבטחה",
    intro: "התרגיל המרכזי של המודול: ארכיטקטורת נתונים שלמה. כאן אין 'DB אחד נכון'. המראיין רוצה לראות שאתם מפרקים לפי access patterns ויודעים את המחיר של כל בחירה. 30–35 דקות כתיבה.",
    blocks: [
      text("הבעיה", `**התרחיש (היפותטי):** פלטפורמת אבטחה שומרת:
1. **אירועי אבטחה:** 500M ביום, ~800 bytes, שיא פי 3. נשמרים שנה.
2. **Verdicts:** 200M URLs/domains, מתעדכנים כל הזמן מ-threat intel. נקראים 50K פעמים בשנייה לפי מפתח.
3. **לקוחות, users, מדיניות והרשאות:** עשרות אלפי לקוחות, מאות אלפי users.

**שאילתות:**
- דשבורד ללקוח: ספירות לפי סוג ושעה ב-30 הימים האחרונים. עד 2 שניות.
- חקירה: "כל האירועים של device X או של domain Y ב-7 הימים האחרונים". עד 5 שניות.
- חיפוש חופשי של analyst ב-SOC על פני כל הלקוחות. עד 10 שניות.
- מחיקת כל הנתונים של לקוח שעזב (GDPR) תוך 30 יום.

**אילוצים:** לקוחות ארגוניים דורשים בידוד מלא של הנתונים. עלות חשובה.`),
      check("איזו שאלה הכי חשובה לפני שבוחרים stores?",
        ["כמה עולה כל DB", "מה ה-access pattern של כל סוג נתון: מי כותב, באיזה קצב, ואיך קוראים", "איזה DB הצוות מכיר", "האם יש תמיכה ב-JSON"], 1,
        "Access patterns קובעים את הבחירה. עלות וניסיון הצוות הם שיקולים חשובים אחר כך."),
      questions("אחרי שכתבתם: על מה מראיין יאתגר אתכם", [
        { q: "הערכת עומס: כמה זה?", a: "500M × 800B = 400GB ליום, ~146TB לשנה גולמי (פי 5–10 פחות בפורמט עמודתי דחוס). ~5.8K/s ממוצע, ~17K/s בשיא. Verdicts: 200M × ~200B = ~40GB, נכנס ל-key-value ובחלקו ל-cache." },
        { q: "Stores: מה הולך לאן?", a: "לקוחות/users/מדיניות: Postgres (relational, constraints, RLS). Verdicts: DynamoDB/Cassandra לפי מפתח + Redis cache. אירועים: stream (Kafka/Kinesis) → (1) store עמודתי (ClickHouse/Druid) לדשבורדים ולחקירה לפי device/domain, (2) S3 בפורמט Parquet לשנה (זול, Athena/Spark), (3) אופציונלית OpenSearch עם retention קצר לחיפוש חופשי." },
        { q: "דשבורד ב-2 שניות על 30 ימים?", a: "Pre-aggregation (rollups לפי tenant, סוג ושעה) מה-stream, או materialized views ב-ClickHouse. הדשבורד קורא מאות או אלפי שורות, לא מיליונים." },
        { q: "חקירה לפי device או domain?", a: "ClickHouse עם ORDER BY (tenant_id, device_id, ts) ו-skip index/projection ל-domain, או טבלה נוספת ממוינת לפי domain. השאילתה מוגבלת ל-tenant ול-7 ימים, אז נקראים מעט חלקים." },
        { q: "בידוד בין לקוחות?", a: "tenant_id בכל מקום ובכל מפתח, RLS ב-Postgres, ובדיקת tenant בכל שאילתה בשכבת השירות. ללקוחות שדורשים בידוד פיזי: cell או cluster נפרד (directory). הצפנה עם מפתח לכל לקוח (KMS) מאפשרת גם crypto-shredding." },
        { q: "GDPR: מחיקת לקוח?", a: "Postgres: מחיקה רגילה. Verdicts: לא נתונים אישיים של לקוח. אירועים: partitioning לפי tenant ויום ב-S3 (prefix לכל tenant) מאפשר מחיקה של prefixes; ב-ClickHouse, partition לפי חודש ומחיקה לפי tenant (lightweight delete או mutation), או מפתח הצפנה לכל tenant ומחיקת המפתח (crypto-shredding). backups: retention קצר מ-30 יום או crypto-shredding." },
        { q: "Hot spots?", a: "Verdicts של domains פופולריים: cache. אירועים של לקוח ענק: key ב-stream לפי tenant+device, ו-ingestion ב-batches. ClickHouse: כתיבה ב-batches גדולים (לא שורה אחרי שורה)." },
        { q: "Trade-off מרכזי?", a: "כמה stores = יותר רכיבים ו-pipelines, ומקור אמת ברור לכל נתון. החלופה של DB אחד לכל השאילתות (למשל Postgres ענק) פשוטה יותר אבל לא עומדת בנפח ובדשבורדים. ומבחינת עלות: OpenSearch על שנה שלמה יקר מאוד, ולכן retention קצר בו ו-S3 לטווח הארוך." },
      ]),
      diagram("פתרון לדוגמה (לפתוח אחרי שכתבתם)", `flowchart LR
  ING["Ingest"] --> ST["Kafka / Kinesis"]
  ST --> CH[("ClickHouse: per-tenant events, rollups")]
  ST --> S3[("S3 Parquet, partitioned tenant/day, 1 year")]
  ST --> OS[("OpenSearch, 14 days, SOC search")]
  TI["Threat intel"] --> VD[("DynamoDB verdicts")]
  VD --> RC[("Redis cache")]
  APP["Portal / API"] --> PG[("Postgres: tenants, users, policies, RLS")]
  APP --> CH
  APP --> RC`),
      text("סיכום: מה הופך תשובה כזאת לחזקה", `- **פירוק לפי סוג נתון ו-access pattern**, עם מקור אמת לכל אחד.
- **מספרים:** נפח ליום ולשנה, כתיבות לשנייה, ודחיסה.
- **Pre-aggregation** לדשבורדים ו**מיון/פרטישן** לחקירה.
- **בידוד ו-GDPR** מתוכננים מההתחלה (tenant בכל מפתח, partitions, crypto-shredding).
- **עלות:** hot מול cold storage, retention שונה לכל store.`),
    ],
    takeaways: [
      "ארכיטקטורת נתונים בסקייל = כמה stores, כל אחד לפי access pattern, עם stream שמזין אותם.",
      "דשבורדים נבנים מ-pre-aggregation. חקירות נבנות ממיון נכון ומ-partition pruning.",
      "בידוד, מחיקה ועלות הם דרישות תכנון, לא תוספות.",
    ],
    interview_tips: [
      "צרו טבלה בקול: סוג נתון → קצב כתיבה → שאילתה → store.",
      "הזכירו crypto-shredding למחיקה. זה פתרון אלגנטי שלא כולם מכירים.",
      "הראו מודעות לעלות: 'OpenSearch על שנה של 146TB יעלה הון, ולכן…'.",
    ],
    test: writtenTest(
      `## Design a high-throughput data storage architecture for a security platform

לפי התרחיש בשיעור (500M אירועים ביום, verdicts ב-50K קריאות לשנייה, לקוחות/users/מדיניות, דשבורד ב-2s, חקירה ב-5s, חיפוש SOC ב-10s, מחיקת לקוח תוך 30 יום, בידוד ועלות), כתבו:

1. **הנחות ושאלות הבהרה.**
2. **הערכת עומס:** כתיבות לשנייה, נפח ליום ולשנה, נפח ה-verdicts.
3. **Store לכל סוג נתון,** עם ה-access pattern שמצדיק אותו.
4. **מודל נתונים ומפתחות:** partition/sort keys, מיון, אינדקסים.
5. **איך כל אחת מהשאילתות עומדת בזמן שלה.**
6. **בידוד בין לקוחות ומחיקת לקוח (GDPR).**
7. **Hot spots ו-scaling.**
8. **עלות:** hot/cold, retention לכל store.
9. **Trade-offs.**`,
      "תכנון כתוב לפי 9 הסעיפים. בערך 500–800 מילים.",
      [
        "הערכת נפח וקצב נכונה בסדרי גודל",
        "בחירת store לכל סוג נתון לפי access pattern, עם מקור אמת ברור",
        "מודל נתונים ומפתחות שמתאימים לשאילתות (partition, sort/order, pre-aggregation)",
        "הסבר איך כל שאילתה עומדת בזמן הנדרש",
        "בידוד בין לקוחות ומחיקה (partitioning לפי tenant, RLS, crypto-shredding או מקבילה)",
        "טיפול ב-hot spots ובעלות (retention, cold storage)",
        "Trade-offs מנוסחים",
      ],
    ),
  }),
};
