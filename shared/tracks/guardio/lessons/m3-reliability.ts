// Module 3: Distributed Systems & Reliability.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";

export const M3_LESSONS: Record<string, LessonContent> = {
  "rel-queues": lesson({
    title: "Queues ו-Event-driven: Workers, Consumer Groups ו-Delivery Semantics",
    intro: "יש לך ניסיון עם SQS, Lambda ו-Step Functions, אז המושגים מוכרים. בראיון ברמת Senior שואלים מה קורה בגבולות: worker שנפל אחרי שעיבד ולפני שמחק, הודעה שמגיעה פעמיים, סדר שמתבלגן, ולמה 'exactly once' הוא בעיקר הבטחה שיווקית.",
    blocks: [
      text("הבעיה", `שירות סינכרוני שעושה הכול בתוך הבקשה קשור לעומס ולכשלים של כל התלויות שלו. אם סריקת קובץ לוקחת 30 שניות, אם ה-vendor החיצוני איטי, או אם מגיע spike, המשתמש מחכה או נכשל.

**תור** מנתק בין מי שמייצר עבודה לבין מי שמבצע אותה:
- **בזמן (temporal decoupling):** ה-producer לא מחכה.
- **בקצב (load leveling):** spike נספג בתור, וה-workers עובדים בקצב שלהם.
- **בכשל:** worker שנפל לא מאבד את העבודה. מישהו אחר יקח אותה.

אבל מקבלים בעיות חדשות: עבודה יכולה להתבצע פעמיים, בסדר שונה, או באיחור של דקות. בראיון רוצים לשמוע שאתם יודעים את זה ומתכננים לזה.`),
      text("Sync מול Async: מתי מה", `| | **Synchronous** | **Asynchronous (queue/stream)** |
|---|---|---|
| המשתמש מקבל | תשובה סופית | אישור ("התקבל"), ואחר כך תוצאה |
| Latency | סכום התלויות | מהיר לאישור, איטי לתוצאה |
| כשל של תלות | כשל של הבקשה | הודעה מחכה ומנסים שוב |
| עומס | עובר ישר לתלויות | נספג בתור |
| מורכבות | פשוט לחשוב עליו | כפילויות, סדר, ניטור של lag, DLQ |

**כלל אצבע:** סינכרוני כשהמשתמש **צריך** את התשובה כדי להמשיך (verdict ל-URL שהוא פותח עכשיו). אסינכרוני כשהעבודה ארוכה, לא קריטית לזמן, או כשרוצים לספוג spikes (סריקה של bulk, העשרת אירועים, שליחת התראות).

**דפוס נפוץ:** "202 Accepted + job id". הלקוח שולח, מקבל מזהה, ושואל מאוחר יותר (polling) או מקבל webhook.`),
      text("Queue מול Stream, ו-Consumer Groups", `**Queue (SQS, RabbitMQ):** כל הודעה נצרכת על ידי worker אחד, ונמחקת אחרי עיבוד. מתאים להפצת עבודה.
- **SQS:** visibility timeout. worker מקבל הודעה, והיא "מוסתרת" לזמן מוגדר. אם הוא לא מחק אותה עד אז, היא חוזרת לתור. Standard queue: at-least-once, בלי הבטחת סדר. FIFO queue: סדר לפי message group, dedup של 5 דקות, ו-throughput מוגבל יותר.
- **RabbitMQ:** acks. הודעה שלא קיבלה ack חוזרת. prefetch שולט בכמה הודעות worker מחזיק במקביל.

**Stream / log (Kafka, Kinesis):** ההודעות נשמרות ב-log לזמן מוגדר, וכל קבוצת צרכנים קוראת בקצב שלה.
- **Partitions:** הסדר מובטח רק בתוך partition. ה-key של ההודעה קובע את ה-partition (למשל tenant_id).
- **Consumer group:** כל partition נצרכת על ידי consumer אחד בקבוצה. לכן **ה-parallelism המקסימלי = מספר ה-partitions.** 12 partitions ו-20 consumers = 8 consumers מובטלים.
- **Offsets:** ה-consumer שומר עד איפה הוא הגיע. אם הוא עושה commit אחרי העיבוד, ונופל באמצע, הוא יעבד שוב (at-least-once). אם הוא עושה commit לפני העיבוד, הוא עלול לדלג (at-most-once).
- **Replay:** אפשר להחזיר offset אחורה ולעבד מחדש. זה כוח גדול (תיקון באג, consumer חדש), ולא קיים בתור רגיל.
- **Rebalancing:** כש-consumer מצטרף או נופל, ה-partitions מחולקות מחדש. בזמן הזה העיבוד נעצר, והודעות שעובדו ולא עשו להן commit יעובדו שוב.

**מתי מה:** queue להפצת משימות בלי צורך בסדר וב-replay. stream כשיש כמה צרכנים לאותם אירועים, צורך בסדר לפי מפתח, או צורך ב-replay.`),
      diagram("Consumer group על Kafka", `flowchart LR
  P["Producers, key = tenant_id"] --> T["Topic: security-events, 6 partitions"]
  T --> P0["P0"]
  T --> P1["P1"]
  T --> P2["P2 ... P5"]
  P0 --> C1["Consumer A1"]
  P1 --> C1
  P2 --> C2["Consumer A2 ... A3"]
  T --> G2["Group B: analytics, own offsets"]`),
      text("Delivery Semantics, וההסתייגויות המעשיות", `- **At most once:** כל הודעה מעובדת פעם אחת או אף פעם. commit (או מחיקה) **לפני** העיבוד. מהיר, ומאבדים הודעות בכשל. מתאים ל-metrics שמותר לאבד.
- **At least once:** כל הודעה מעובדת פעם אחת או יותר. commit **אחרי** העיבוד. כשל בין העיבוד ל-commit = עיבוד חוזר. זו ברירת המחדל כמעט בכל מקום.
- **Exactly once:** כל הודעה משפיעה פעם אחת בדיוק.

**ההסתייגות החשובה:** ברשת עם כשלים, אי אפשר להבטיח שהודעה **תימסר** פעם אחת בדיוק. אפשר להבטיח שההשפעה שלה תהיה פעם אחת ("effectively once"), וזה דורש שיתוף פעולה של היעד:
- **Kafka exactly-once** (idempotent producer + transactions) עובד כשגם הקריאה וגם הכתיבה הן ב-Kafka (read-process-write). ברגע שהעיבוד כותב ל-DB חיצוני או שולח email, צריך idempotency בצד הזה.
- **SQS FIFO** נותן dedup בתוך חלון של 5 דקות לפי deduplication id. זה עוזר, אבל לא מכסה עיבוד חוזר שקורה מסיבות אחרות (visibility timeout שפג בזמן עיבוד ארוך).

**לכן התשובה החזקה:** "at-least-once delivery + consumer idempotent". ה-consumer מזהה הודעה שכבר עובדה (לפי event id) ולא מבצע שוב את ההשפעה. השיעור הבא מרחיב על idempotency.`),
      check("Lambda קורא מ-SQS, כותב תוצאה ל-DB ואז מוחק את ההודעה. ה-Lambda נפל אחרי הכתיבה ל-DB ולפני המחיקה. מה קורה?",
        ["ההודעה אבדה", "ההודעה תחזור אחרי ה-visibility timeout ותעובד שוב, ולכן הכתיבה ל-DB חייבת להיות idempotent", "SQS מזהה את זה ומוחק לבד", "ה-DB יבטל את הכתיבה"], 1,
        "זה at-least-once בפעולה. upsert לפי event id או unique constraint מונעים כפילות."),
      text("Dead Letter Queues", `**DLQ** = תור שאליו עוברות הודעות שנכשלו N פעמים.

**למה צריך:** הודעה "רעילה" (poison message): JSON שבור, שדה חסר, באג שמופעל רק ממנה. בלי DLQ היא חוזרת לנצח, תופסת worker, ולפעמים חוסמת את כל ה-partition (ב-Kafka, הודעה שנכשלת עוצרת את כל מה שמאחוריה באותו partition).

**איך עושים נכון:**
- **maxReceiveCount** (ב-SQS) או מונה ניסיונות. אחרי N, להעביר ל-DLQ.
- **להבדיל בין שגיאות:** שגיאה זמנית (timeout, 503) = retry עם backoff. שגיאה קבועה (validation) = ישר ל-DLQ, בלי לבזבז ניסיונות.
- **Alert על DLQ שאינו ריק.** DLQ שאף אחד לא מסתכל עליו הוא סתם מחיקה איטית.
- **Redrive:** אחרי תיקון, מחזירים את ההודעות לתור הראשי. ה-consumer חייב להיות idempotent, כי חלקן אולי כבר עובדו חלקית.
- **ב-Kafka:** אין DLQ מובנה. מממשים retry topics (\`events.retry.1m\`, \`events.retry.10m\`) ו-DLQ topic, כדי לא לחסום את ה-partition.`),
      text("Workers: כמה, ואיך מתמודדים עם עבודה ארוכה", `- **מספר workers:** קצב ההגעה × זמן העיבוד (Little's Law), ועוד מרווח. 2,000 הודעות בשנייה × 50ms = 100 בעיבוד במקביל.
- **Autoscaling לפי backlog:** הודעות ממתינות לכל worker, או consumer lag ב-Kafka. לא לפי CPU.
- **עבודה ארוכה ב-SQS:** אם העיבוד ארוך מה-visibility timeout, ההודעה חוזרת ומעובדת במקביל פעמיים. פתרון: visibility timeout ארוך מהעיבוד המקסימלי, או heartbeat שמאריך אותו (\`ChangeMessageVisibility\`).
- **Batching:** קריאה של 10 הודעות בבת אחת (SQS) וכתיבה ב-batch ל-DB חוסכות עלויות. המחיר: כשל חלקי ב-batch. ב-Lambda עם SQS, \`ReportBatchItemFailures\` מאפשר להחזיר רק את מה שנכשל.
- **Backpressure:** workers ששולפים (pull) לא מקבלים יותר ממה שהם יכולים. אבל אם הם כותבים ל-DB, צריך להגביל את מספר ה-workers כדי לא להעמיס עליו (Lambda: reserved/maximum concurrency).`),
      example("דוגמה: Pipeline של אירועי אבטחה", `**התרחיש (היפותטי):** כל תוסף שולח אירוע כשהוא חוסם אתר. 200M אירועים ביום (~2.3K/s ממוצע, 7K/s בשיא). מהאירועים בונים: דשבורד ללקוח, התראות ל-SOC, ו-feedback למודל.

**מבנה:**
- Ingest API מקבל batch של אירועים, מאמת ושולח ל-Kafka topic \`blocks\` עם key = tenant_id (סדר לכל לקוח). מחזיר 202.
- Consumer group \`alerts\`: מזהה דפוסים (הרבה חסימות של אותו domain אצל לקוח), כותב התראה. idempotent לפי event_id.
- Consumer group \`analytics\`: מצבר ל-ClickHouse/data warehouse ב-batches.
- Consumer group \`ml-feedback\`: כותב ל-S3 לפי שעה.
- כל group עם offsets משלו, כך שאם analytics איטי, ההתראות לא נפגעות.
- Retry topics ו-DLQ לכל group.

**מה מראיין יבדוק:** למה key = tenant_id (סדר, אבל hot partition ללקוח ענק); כמה partitions (parallelism עתידי, כי קשה להוסיף בלי לשבור סדר לפי key); ומה קורה כשה-consumer של analytics נופל לשעה (lag, retention מספיק, catch-up בלי להפיל את ה-warehouse).`),
      text("Edge cases ותרחישי כשל", `- **Ordering:** SQS Standard לא שומר סדר. Kafka שומר רק בתוך partition. retry של הודעה אחת יכול לשים אותה אחרי הודעה מאוחרת יותר. אם הסדר חשוב, צריך version או timestamp ב-payload, וה-consumer מתעלם מעדכון ישן ("last write wins לפי version").
- **Hot partition:** key = tenant_id, ולקוח אחד מייצר 30% מהאירועים. partition אחד מפגר. פתרונות: key מורכב (tenant + hash של משהו) אם הסדר לא חייב להיות לכל הלקוח, או טיפול מיוחד בלקוחות גדולים.
- **Poison message ב-Kafka:** חוסם את ה-partition. retry topic ו-DLQ.
- **Retention:** consumer שנפל ליותר מה-retention מאבד אירועים. retention מספיק ל-outage הכי ארוך שמתכננים לו.
- **Dual write:** שירות שכותב ל-DB וגם שולח לתור, ונופל ביניהם. אחד קרה והשני לא. פתרון: **transactional outbox** (כותבים את האירוע לטבלה באותה transaction, ו-relay מפרסם) או CDC.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "איך מבטיחים שכל אירוע מעובד פעם אחת בדיוק?"

> **חלשה:** "Kafka תומך ב-exactly once, אז נפעיל את זה."

> **חזקה:** "Exactly once delivery לא באמת אפשרי מקצה לקצה. מה שאפשר זה effectively once: at-least-once delivery, ו-consumer idempotent. Kafka transactions עוזרות כשגם הקלט וגם הפלט ב-Kafka, אבל אני כותב ל-DB, אז ה-idempotency צריכה להיות שם: upsert לפי event_id, או טבלת dedup עם unique constraint באותה transaction של הכתיבה. ואם השירות גם כותב ל-DB וגם מפרסם אירוע, אשתמש ב-transactional outbox, כדי שלא יקרה רק אחד מהם."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מתי תעדיפו תור על קריאה סינכרונית?", a: "כשהעבודה ארוכה, לא נדרשת תוצאה מיידית, רוצים לספוג spikes, או רוצים לבודד כשלים של תלות. 202 + job id. לא כשהמשתמש צריך את התשובה כדי להמשיך." },
        { q: "2 · מה ההבדל בין SQS ל-Kafka מבחינת צריכה?", a: "SQS: כל הודעה ל-worker אחד, נמחקת אחרי עיבוד, אין replay, Standard בלי סדר. Kafka: log שנשמר, כמה consumer groups עם offsets נפרדים, סדר בתוך partition, replay, ו-parallelism מוגבל למספר ה-partitions." },
        { q: "3 · יש 8 partitions. הוספתם 20 consumers לאותה group. מה קורה?", a: "רק 8 consumers עובדים, וכל השאר idle. ה-parallelism מוגבל למספר ה-partitions. להגדלה מוסיפים partitions, אבל זה משנה את המיפוי key → partition ושובר סדר לפי key בזמן המעבר." },
        { q: "4 · למה exactly once הוא 'בעיקר שיווק'?", a: "ברשת עם כשלים אי אפשר להבחין בין הודעה שאבדה לבין אישור שאבד, אז או שמנסים שוב (כפילות) או שלא (אובדן). מה שאפשר: effectively once עם idempotency ביעד, או transactions כשהכול בתוך מערכת אחת (Kafka → Kafka)." },
        { q: "5 · הודעה אחת גורמת ל-consumer לקרוס בכל פעם. מה קורה ב-SQS ומה ב-Kafka?", a: "SQS: היא חוזרת עד maxReceiveCount ואז עוברת ל-DLQ, ושאר ההודעות ממשיכות. Kafka: היא חוסמת את כל ה-partition, כי ה-offset לא מתקדם. צריך retry topic ו-DLQ topic ידניים, ו-alert." },
        { q: "6 · שירות כותב הזמנה ל-DB ושולח אירוע ל-Kafka. איך מבטיחים שאף אחד מהם לא יקרה בלי השני?", a: "Transactional outbox: באותה DB transaction כותבים גם את ההזמנה וגם רשומה בטבלת outbox. relay (או CDC כמו Debezium) קורא את ה-outbox ומפרסם ל-Kafka, at-least-once. הצרכנים idempotent." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'עיבוד של הודעה לוקח לפעמים 4 דקות, וה-visibility timeout הוא 2 דקות. מה קורה?'",
          choices: [
            { label: "ההודעה חוזרת לתור אחרי 2 דקות, worker אחר לוקח אותה, ושניים מעבדים אותה במקביל", outcome: "נכון. פתרונות: visibility timeout ארוך מהעיבוד המקסימלי, heartbeat עם ChangeMessageVisibility, ו-idempotency בכל מקרה.", good: true },
            { label: "SQS מחכה שה-worker יסיים", outcome: "SQS לא יודע שה-worker עדיין עובד. הוא יודע רק שלא נמחקה הודעה עד ה-timeout.", good: false },
          ] },
        { situation: "המראיין: 'בחרתם key = tenant_id בשביל סדר. לקוח אחד מייצר 40% מהאירועים, וה-partition שלו מפגר בשעה.'",
          choices: [
            { label: "להוסיף partitions", outcome: "כל האירועים של הלקוח עדיין נוחתים על partition אחד, כי ה-key זהה. זה לא עוזר.", good: false },
            { label: "לבדוק איזה סדר באמת נחוץ. אם רק לכל משתמש או מכשיר, key = tenant + device_id מפזר את הלקוח על הרבה partitions", outcome: "נכון. בדרך כלל הסדר נחוץ ברמה נמוכה יותר מכל הלקוח. key עדין יותר מפזר את העומס ושומר את הסדר שבאמת חשוב.", good: true },
          ] },
      ]),
      text("סיכום קצר", `- תור מנתק בזמן, בקצב ובכשל, ומביא כפילויות, סדר ו-lag.
- Queue (SQS) להפצת עבודה. Stream (Kafka) לכמה צרכנים, סדר לפי key ו-replay.
- Parallelism ב-Kafka = מספר ה-partitions. Key קובע סדר ו-hot partitions.
- At-least-once + consumer idempotent = effectively once. Exactly once רק בתנאים מוגבלים.
- DLQ עם alert ו-redrive. ב-Kafka: retry topics, כדי לא לחסום partition.
- Dual write → transactional outbox או CDC.`),
    ],
    takeaways: [
      "ברירת המחדל היא at-least-once, ולכן כל consumer צריך להיות idempotent.",
      "ב-Kafka, ה-key קובע גם סדר וגם פיזור. בוחרים את רמת הסדר שבאמת נחוצה.",
      "DLQ בלי alert הוא מחיקה איטית. מבדילים בין שגיאות זמניות לקבועות.",
      "כתיבה ל-DB ופרסום אירוע = dual write. פותרים ב-transactional outbox.",
    ],
    interview_tips: [
      "כשאומרים 'נשים תור', הוסיפו מייד: 'at-least-once, אז ה-consumer idempotent לפי event_id'.",
      "השתמשו בניסיון שלכם: SQS + Lambda + visibility timeout + ReportBatchItemFailures. זה נשמע אמיתי.",
      "אם שואלים על exactly once, אל תגידו 'כן, Kafka תומך'. הסבירו את ההסתייגות.",
    ],
    test: quizTest([
      mcq("Consumer ב-Kafka עושה commit ל-offset לפני העיבוד, ונופל באמצע. מה הסמנטיקה?", ["At-least-once", "At-most-once: ההודעה לא תעובד שוב", "Exactly-once", "ההודעה תעבור ל-DLQ"], 1, "commit לפני העיבוד = דילוג בכשל."),
      mcq("Topic עם 6 partitions. Consumer group עם 10 consumers. כמה עובדים בפועל?", ["10", "6", "1", "16"], 1, "partition נצרכת על ידי consumer אחד בקבוצה."),
      mcq("שירות שומר alert ב-DB ואחר כך שולח הודעה ל-SNS. לפעמים יש alert בלי הודעה. מה הפתרון המקובל?", ["לשלוח קודם ל-SNS ואז לשמור", "Transactional outbox: כותבים את ההודעה לטבלה באותה transaction, ו-relay שולח", "Retry בלולאה", "להשתמש ב-SQS FIFO"], 1, "dual write. סדר הפוך רק הופך את הבעיה (הודעה בלי alert)."),
      mcq("הודעה עם JSON שבור נכשלת שוב ושוב ב-Kafka consumer. מה ההשפעה?", ["רק היא מתעכבת", "כל ה-partition נעצר מאחוריה", "Kafka מוחק אותה", "היא עוברת ל-partition אחר"], 1, "ה-offset לא מתקדם. צריך retry/DLQ topic."),
      mcq("מה הדרך הנכונה להשיג 'effectively once' כשה-consumer כותב ל-Postgres?", ["Kafka transactions בלבד", "Upsert לפי event_id או טבלת dedup עם unique constraint, באותה transaction של הכתיבה", "Visibility timeout ארוך", "At-most-once"], 1, "ה-idempotency צריכה להיות במקום שבו ההשפעה נכתבת."),
    ],
    "הסבירו במילים שלכם: worker מעבד אירוע אבטחה, כותב התראה ל-DB ומאשר את ההודעה. תארו את כל הנקודות שבהן כשל יכול לגרום לאובדן או לכפילות, ומה בתכנון שלכם מונע נזק בכל אחת מהן.",
    "תשובה חזקה: (1) כשל לפני העיבוד: ההודעה חוזרת, בסדר; (2) כשל אחרי כתיבה ל-DB ולפני ack: עיבוד חוזר, ו-idempotency לפי event_id (upsert או unique constraint) מונעת כפילות; (3) עיבוד ארוך מ-visibility timeout: עיבוד מקביל, ולכן heartbeat ו-idempotency; (4) poison message: DLQ אחרי N ניסיונות, עם alert ו-redrive; (5) אם יש גם פרסום אירוע: dual write, ולכן outbox; (6) ההסבר ש-exactly once = at-least-once + idempotency. ניקוד נמוך ל-'Kafka exactly once' בלי הסבר."),
  }),

  "rel-retries": lesson({
    title: "Retries, Backoff, Jitter, Timeouts ו-Idempotency",
    intro: "Retry הוא הכלי הכי פשוט לאמינות, והכי מסוכן. retry נכון מתקן כשלים זמניים בלי שהמשתמש מרגיש. retry לא נכון מכפיל את העומס על שירות שכבר מתקשה, ומבצע פעולות פעמיים. השיעור מסביר איך עושים את שני הדברים נכון.",
    blocks: [
      text("הבעיה", `במערכת מבוזרת, כשלים זמניים הם עניין יומיומי: packet loss, deploy של שירות, failover של DB, throttling. retry פותר את רובם.

אבל:
- **Retry מגביר עומס:** אם 3 שכבות עושות כל אחת 3 retries, בקשה אחת יכולה להפוך ל-27 בקשות לשירות התחתון, בדיוק כשהוא חלש.
- **Retry יכול לבצע פעולה פעמיים:** timeout לא אומר שהפעולה לא קרתה. אולי היא הצליחה והתשובה אבדה.
- **Retry מסנכרן לקוחות:** אם כולם מחכים בדיוק שנייה, כולם חוזרים יחד.

ארבעה כלים פותרים את זה: **timeouts** נכונים, **backoff**, **jitter**, ו-**idempotency**.`),
      text("Timeouts: הבסיס", `**בלי timeout אין אמינות.** קריאה בלי timeout יכולה לחכות לנצח ולתפוס thread ו-connection.

**איך בוחרים timeout:**
- **לפי ה-latency של התלות:** בערך P99 או P99.9 שלה, עם מרווח. אם P99 הוא 40ms, timeout של 100–200ms. לא 30 שניות "ליתר ביטחון".
- **לפי התקציב של מי שקורא לי:** אם ל-client יש timeout של 1s, אין טעם שה-timeout שלי לתלות יהיה 2s. הוא כבר ויתר.
- **Deadline propagation:** מעבירים את הזמן שנשאר לאורך השרשרת (gRPC deadlines, או header). כל שירות יודע כמה זמן נשאר לו.
- **Connect timeout מול request timeout:** connect קצר מאוד (שירות שלא עונה על connect כנראה למטה). request לפי סוג הפעולה.

**השכבות צריכות להתאים:** timeout חיצוני גדול מהפנימי, ותקציב ה-retries נכנס בתוכו. client עם 1s, שירות שעושה 2 ניסיונות של 300ms עם backoff של 100ms, נכנס בתקציב. 3 ניסיונות של 1s לא.`),
      text("מתי עושים retry", `**עושים retry רק כש:**
1. **השגיאה זמנית:** timeout, connection reset, 503, 429 (עם Retry-After), throttling.
2. **הפעולה idempotent** (או שיש idempotency key): GET, PUT, DELETE בדרך כלל. POST רק עם key.
3. **יש עוד זמן בתקציב.**

**לא עושים retry:**
- על 400, 401, 403, 404, 409, 422. השגיאה תחזור שוב.
- כשאתם לא השכבה הנכונה. מקובל לעשות retry **בשכבה אחת בלבד** (בדרך כלל הקרובה ביותר לתלות), ולא בכל שכבה.

**Retry budget:** הגבלה של כמה מהתעבורה מותר שתהיה retries, למשל עד 10% מהבקשות בחלון זמן. כשהשירות התחתון למטה, retries נעצרים מהר במקום להכפיל את העומס. Envoy ו-gRPC תומכים בזה. (Google SRE book מתאר גם retry budget לכל client.)`),
      text("Exponential Backoff ו-Jitter", `**Exponential backoff:** מחכים יותר אחרי כל כישלון: base × 2^attempt, עם תקרה.
- 100ms, 200ms, 400ms, 800ms... עד, נניח, 10s.
- נותן לשירות התחתון זמן להתאושש.

**הבעיה:** אם 10,000 clients נכשלו באותו רגע (שירות נפל), כולם יחזרו אחרי 100ms, אחר כך יחד אחרי 200ms וכן הלאה. גלים של עומס.

**Jitter** מפזר את הזמנים. מאמר של AWS ("Exponential Backoff And Jitter") השווה כמה וריאציות:
- **Full jitter:** \`sleep = random(0, min(cap, base × 2^attempt))\`. מפזר הכי טוב, והכי פשוט. ההמלצה הנפוצה.
- **Equal jitter:** חצי קבוע וחצי אקראי. מבטיח המתנה מינימלית.
- **Decorrelated jitter:** \`sleep = min(cap, random(base, prev_sleep × 3))\`.

~~~
for attempt in 0..max_attempts:
    result = call(timeout = remaining_budget())
    if success or not retryable(result): return result
    if retry_budget_exhausted(): return result
    sleep(random(0, min(cap, base * 2 ** attempt)))   // full jitter
~~~

**ואם השרת שלח Retry-After,** מכבדים אותו ומוסיפים jitter קטן.`),
      diagram("Retry storm מול backoff עם jitter", `sequenceDiagram
  participant C as 10K clients
  participant S as Service recovering
  Note over C,S: "No jitter"
  C->>S: "all retry at t=100ms"
  S-->>C: "overloaded again"
  C->>S: "all retry at t=300ms"
  Note over C,S: "Full jitter"
  C->>S: "retries spread over 0..100ms, then 0..200ms"
  S-->>C: "load stays under capacity, recovers"`),
      check("שירות ב-3 שכבות: API → service → DB. כל שכבה עושה 3 ניסיונות (1 + 2 retries). ה-DB למטה. כמה קריאות ל-DB בקשה אחת יכולה ליצור?",
        ["3", "9", "27", "6"], 2,
        "3 × 3 × 3 = 27. לכן retry בשכבה אחת, ו-retry budget."),
      text("Idempotency", `**פעולה idempotent:** ביצוע שלה פעמיים או יותר משאיר את אותו מצב כמו ביצוע פעם אחת.
- \`SET status = 'blocked'\`: idempotent.
- \`balance = balance - 10\`: לא.
- \`INSERT\` של התראה: לא, אלא אם יש unique key.

**Idempotency key (בסגנון Stripe):**
1. ה-client מייצר מזהה ייחודי לפעולה (UUID) ושולח אותו ב-header.
2. השרת שומר את ה-key עם התוצאה.
3. בקשה חוזרת עם אותו key מחזירה את התוצאה השמורה, בלי לבצע שוב.

**הפרטים שמראיינים שואלים עליהם:**
- **אטומיות:** שמירת ה-key וביצוע הפעולה צריכים להיות באותה transaction, או שה-key נשמר קודם עם סטטוס "in progress" (insert עם unique constraint). אחרת שתי בקשות מקבילות עם אותו key יבצעו פעמיים.
- **בקשה מקבילה עם אותו key בזמן שהראשונה רצה:** מחזירים 409, או מחכים.
- **אותו key עם payload שונה:** שגיאה. שומרים hash של ה-payload.
- **TTL:** כמה זמן שומרים את ה-keys (Stripe: 24 שעות). ארוך מכל חלון retry סביר.
- **איפה שומרים:** באותו DB של הפעולה (הכי בטוח, transaction אחת), או ב-Redis (מהיר, אבל אין transaction משותפת עם ה-DB).

**ב-consumers:** ה-event_id הוא ה-idempotency key. upsert לפי event_id, או טבלת \`processed_events\` עם unique constraint, באותה transaction של ההשפעה.`),
      example("דוגמה: חסימה של דומיין לכל הלקוחות", `**התרחיש (היפותטי):** ה-SOC מסמן domain כזדוני. השירות צריך: (1) לעדכן את ה-verdict, (2) לשלוח התראה לכל לקוח שמשתמשיו ביקרו בו ב-24 השעות האחרונות.

**איפה זה נשבר:**
- הקריאה ל-\`/verdicts\` עשתה timeout. ה-UI ניסה שוב. אם העדכון עצמו הוא SET, זה בסדר. אבל אם הוא גם מייצר "incident" חדש, יש שניים.
- ה-worker של ההתראות נפל באמצע הרשימה. ההודעה חזרה, והלקוחות הראשונים קיבלו התראה פעמיים.

**התיקון:**
- \`PUT /verdicts/{domain}\` עם idempotency key מה-UI. ה-incident נוצר עם unique key על \`(domain, verdict_version)\`.
- כל התראה עם מזהה דטרמיניסטי: \`hash(incident_id, tenant_id)\`. insert עם unique constraint. worker שחוזר על הרשימה מדלג על מי שכבר קיבל.
- ה-worker מפרק את הרשימה למשימות קטנות (משימה לכל לקוח) בתור, ולא עובר בלולאה אחת ארוכה.

**העיקרון:** מזהה דטרמיניסטי לכל השפעה, ו-unique constraint במקום שבו היא נכתבת.`),
      text("Edge cases ותרחישי כשל", `- **Timeout ≠ כישלון:** הפעולה אולי הצליחה. בלי idempotency, retry = כפילות. עם idempotency, retry בטוח.
- **Retry על throttling בלי Retry-After:** retries מהירים על 429 מחמירים את ה-throttling. מכבדים Retry-After, ובלעדיו backoff ארוך יותר.
- **Retry ב-LB ובקוד:** ה-LB עושה retry על 502, והקוד עושה retry משלו. כפל. מגדירים איפה.
- **Hedged requests:** שולחים בקשה שנייה לשרת אחר אם הראשונה לא חזרה אחרי P95. מוריד tail latency, אבל מוסיף כ-5% עומס, ומתאים רק לפעולות קריאה idempotent.
- **Idempotency key ב-Redis בלבד:** אם Redis מאבד את ה-key (eviction, failover), retry יבוצע שוב. לפעולות קריטיות שומרים ב-DB.
- **שעון של ה-retry:** אחרי deploy, כל ה-clients מתחילים retries מאותו רגע. jitter.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "השירות שלכם קורא ל-API חיצוני שנכשל לפעמים. איך מטפלים בזה?"

> **חלשה:** "עושים retry 3 פעמים, עם שנייה בין ניסיון לניסיון."

> **חזקה:** "קודם timeout לפי ה-P99 של ה-API, נניח 200ms, ולא ברירת המחדל של 30 שניות. retry רק על שגיאות זמניות (timeouts, 5xx, 429 עם Retry-After), ורק אם הפעולה idempotent. אם היא לא, שולחים idempotency key. לכל היותר 2 retries, exponential backoff עם full jitter, כדי שלא כל ה-clients יחזרו יחד, וכל זה בתוך התקציב של הבקשה המקורית. בנוסף retry budget של כ-10%, וכש-API נכשל ברצף, circuit breaker עוצר את הניסיונות ועובר ל-fallback."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · למה צריך jitter ב-backoff?", a: "בלי jitter, clients שנכשלו יחד חוזרים יחד (גלים). Jitter מפזר את ה-retries בזמן, והעומס על השירות שמתאושש נשאר מתחת לקיבולת. full jitter: random(0, min(cap, base·2^n))." },
        { q: "2 · על אילו שגיאות לא עושים retry?", a: "שגיאות קבועות: 400, 401, 403, 404, 409, 422 ו-validation. גם לא על פעולה לא idempotent בלי idempotency key, ולא כשנגמר התקציב." },
        { q: "3 · איך בוחרים timeout?", a: "לפי ה-latency של התלות (בערך P99/P99.9 עם מרווח), ובתוך התקציב של מי שקורא לי (deadline propagation). connect timeout קצר. Timeout חיצוני > סכום הניסיונות הפנימיים." },
        { q: "4 · איך מממשים idempotency key בצורה בטוחה למקביליות?", a: "Insert של ה-key עם unique constraint וסטטוס in_progress באותה transaction של הפעולה, או לפניה. בקשה מקבילה נכשלת ב-unique ומקבלת 409 או מחכה. בסוף שומרים את התשובה. hash של ה-payload כדי לזהות שימוש חוזר עם תוכן שונה. TTL ארוך מחלון ה-retry." },
        { q: "5 · מה זה retry budget ולמה זה טוב יותר מ'מקסימום 3 ניסיונות'?", a: "הגבלה של יחס ה-retries מכל התעבורה (למשל 10%). מקסימום ניסיונות לבקשה עדיין מאפשר פי 3 עומס כשהכול נכשל. budget מבטיח שבכשל מלא, העומס הנוסף קטן." },
        { q: "6 · מה זה hedged request ומתי משתמשים בו?", a: "שולחים בקשה נוספת לשרת אחר אם הראשונה לא חזרה אחרי, נניח, P95, ולוקחים את הראשונה שחוזרת. מקטין tail latency במחיר של כמה אחוזי עומס. רק לפעולות קריאה idempotent, ועם מגבלה כדי שלא יגביר עומס בזמן תקלה." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'ה-client שלכם שלח POST /alerts, קיבל timeout, ועשה retry. עכשיו יש שתי התראות זהות. איך מתקנים בלי לבטל את ה-retry?'",
          choices: [
            { label: "Idempotency key מה-client, שמור עם unique constraint, ובקשה חוזרת מחזירה את התוצאה הראשונה", outcome: "נכון. ה-retry נשאר, וההשפעה קורית פעם אחת.", good: true },
            { label: "להגדיל את ה-timeout כדי שלא יהיו retries", outcome: "מקטין את ההסתברות, לא פותר. תמיד יהיה timeout כלשהו.", good: false },
          ] },
        { situation: "המראיין: 'אחרי ש-DB חזר מ-failover, התעבורה אליו הייתה פי 4 מהרגיל לכמה דקות. למה?'",
          choices: [
            { label: "Retries שהצטברו מכל השכבות, בלי jitter ובלי budget, יחד עם התעבורה הרגילה", outcome: "נכון. retry amplification. פתרון: retry בשכבה אחת, jitter, budget ו-circuit breaker שחוזר בהדרגה (half-open).", good: true },
            { label: "Cache stampede", outcome: "אפשרי כגורם נוסף, אבל פי 4 אחרי failover עם retries בכל שכבה הוא סימן מובהק ל-retry amplification.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- Timeout על כל קריאה, לפי ה-latency של התלות ובתוך התקציב של מי שקורא.
- Retry רק לשגיאות זמניות, רק ל-idempotent, ובשכבה אחת.
- Exponential backoff + full jitter. Retry budget של כ-10%.
- Timeout לא אומר שהפעולה לא קרתה. Idempotency key עם unique constraint.
- ב-consumers: event_id = idempotency key.`),
    ],
    takeaways: [
      "Retry בלי timeout, backoff, jitter ו-budget הוא מגבר של תקלות.",
      "Retry בשכבה אחת בלבד. אחרת מקבלים הכפלה של העומס בכל שכבה.",
      "Timeout לא אומר שהפעולה לא בוצעה. בלי idempotency, retry = כפילות.",
      "Idempotency key חייב להיות אטומי מול הפעולה (unique constraint באותה transaction).",
    ],
    interview_tips: [
      "כשמזכירים retry, אמרו את כל ארבעת המרכיבים במשפט אחד: timeout, backoff, jitter, idempotency.",
      "תנו את החישוב 3 × 3 × 3 = 27. זה ממחיש retry amplification בשנייה.",
      "הזכירו את Stripe idempotency keys כדוגמה מוכרת. מראיינים מכירים אותה.",
    ],
    test: quizTest([
      mcq("ה-client שולח בקשה עם timeout של 1s. השירות שלכם קורא לתלות עם timeout של 2s ועושה 2 retries. מה הבעיה?", ["אין בעיה", "השירות ימשיך לעבוד אחרי שה-client כבר ויתר. התקציב הפנימי חייב להיכנס בתוך החיצוני", "התלות תיחסם", "צריך יותר retries"], 1, "Deadline propagation: עבודה אחרי ה-deadline היא בזבוז."),
      mcq("איזו שגיאה מתאימה ל-retry?", ["400 Bad Request", "403 Forbidden", "503 Service Unavailable", "422 Unprocessable Entity"], 2, "503 זמנית. השאר יחזרו שוב."),
      mcq("10,000 clients נכשלו יחד. backoff של 100ms × 2^n בלי jitter. מה יקרה?", ["ה-retries יתפזרו", "כל ה-clients יחזרו יחד בכל סבב ויוצרו גלים", "השירות יתאושש מהר יותר", "ה-retries יבוטלו"], 1, "צריך full jitter."),
      mcq("שתי בקשות עם אותו idempotency key מגיעות במקביל. מה מונע ביצוע כפול?", ["בדיקה ב-Redis אם ה-key קיים, ואז ביצוע", "Insert של ה-key עם unique constraint לפני או באותה transaction של הפעולה", "Timeout קצר", "Retry budget"], 1, "בדיקה ואז ביצוע = race. unique constraint אטומי."),
      mcq("מה המטרה של retry budget?", ["לבטל retries", "להגביל את חלק ה-retries מכלל התעבורה, כדי שבכשל מלא העומס לא יוכפל", "להאריך timeouts", "לתעדף בקשות"], 1, "מקסימום ניסיונות לבקשה לא מגביל את העומס הכולל בכשל רחב."),
    ],
    "הסבירו במילים שלכם, כאילו למראיין: למה retry יכול להפוך תקלה קטנה ל-outage, ומה ארבעת הדברים שהופכים retry לבטוח. תנו דוגמה של פעולה שבלי idempotency retry שלה גורם לנזק, ואיך הייתם מתקנים.",
    "תשובה חזקה: (1) retry amplification: הכפלה בכל שכבה (3×3×3), גלים בלי jitter, עומס בדיוק כשהשירות חלש, metastable failure; (2) timeouts לפי latency ובתוך התקציב; (3) exponential backoff + full jitter; (4) retry רק לשגיאות זמניות, בשכבה אחת, ו-retry budget; (5) idempotency: timeout לא אומר שלא בוצע. דוגמה (התראה כפולה, חיוב כפול), ותיקון ב-idempotency key עם unique constraint אטומי. ניקוד נמוך ל-'retry 3 פעמים עם המתנה' בלי מנגנונים."),
  }),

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
