// Module 3: Distributed Systems & Reliability.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, lesson, questions, text, writtenTest } from "../../blocks";
import { REL_QUEUES } from "./m3/rel-queues";
import { REL_RESILIENCE } from "./m3/rel-resilience";
import { REL_RETRIES } from "./m3/rel-retries";

export const M3_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "rel-queues": REL_QUEUES,

  "rel-retries": REL_RETRIES,

  "rel-resilience": REL_RESILIENCE,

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
