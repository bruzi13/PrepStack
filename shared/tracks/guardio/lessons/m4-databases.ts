// Module 4: Databases Under Load.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";
import { DB_MODELING } from "./m4/db-modeling";
import { DB_TRANSACTIONS } from "./m4/db-transactions";

export const M4_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "db-modeling": DB_MODELING,

  "db-transactions": DB_TRANSACTIONS,

  "db-scale": lesson({
    title: "Replication, Read Replicas, Sharding ו-Hot Partitions",
    intro: "כשמכונה אחת כבר לא מספיקה, יש שני כיוונים: עותקים (replication) כדי לפזר קריאות ולשרוד כשלים, ופיצול (sharding) כדי לפזר כתיבות ונפח. לכל אחד מחיר בעקביות. בשיעור: איך בוחרים shard key, מה קורה עם replication lag, ומה זה hot partition.",
    blocks: [
      text("הבעיה", `DB יחיד מגיע לתקרה באחד מהם:
- **קריאות:** CPU ו-IO מקריאות. → **read replicas** ו-cache.
- **כתיבות:** כל הכתיבות על primary אחד. → **sharding** (או store שמתפצל לבד).
- **נפח:** הנתונים לא נכנסים למכונה, או שהאינדקסים כבר לא בזיכרון. → **partitioning/sharding** וארכוב.
- **זמינות:** primary אחד = SPOF. → **replication** עם failover.

**לפני sharding:** vertical scaling, אינדקסים, cache, read replicas, ארכוב, ו-partitioning בתוך אותו DB. sharding מוסיף מורכבות גדולה (שאילתות בין shards, transactions, rebalancing), ולכן הוא הצעד האחרון ולא הראשון.`),
      text("Replication", `**Leader-follower (primary-replica):** כל הכתיבות ל-primary, שמעביר את השינויים (WAL/binlog) ל-replicas.
- **אסינכרוני** (הנפוץ): ה-primary עושה commit בלי לחכות. מהיר. ב-failover אפשר לאבד את הכתיבות האחרונות.
- **סינכרוני:** ה-primary מחכה ל-replica אחת לפחות. בלי אובדן, אבל latency גבוה יותר, ואם ה-replica איטית, הכתיבות איטיות.
- **Semi-sync / quorum:** מחכים לחלק. Aurora, למשל, כותבת ל-6 עותקים ב-3 AZs ומחכה ל-4.

**Multi-leader:** כתיבות בכמה מקומות (לרוב regions). מהיר לכתיבה מקומית, ומייצר **התנגשויות** שצריך לפתור (last-write-wins, CRDTs, לוגיקה עסקית). מסובך, ונמנעים ממנו אם אפשר.

**Leaderless (Dynamo-style: Cassandra, DynamoDB בפנים):** כותבים ל-W עותקים וקוראים מ-R עותקים. אם W + R > N, קריאה רואה לפחות כתיבה אחרונה אחת ("quorum"). ניתן לכוונן לכל שאילתה (Cassandra: \`QUORUM\`, \`ONE\`).`),
      text("Read Replicas ו-Replication Lag", `**Read replicas** מעבירות קריאות מה-primary. הבעיה: **lag**. בדרך כלל מילישניות, אבל תחת עומס, בזמן vacuum או אחרי עדכון גדול, יכול להגיע לשניות ואף לדקות.

**אנומליות שהמשתמש רואה:**
- **Read-your-writes:** משתמש שמר הגדרה, הדף נטען מ-replica, וההגדרה הישנה מופיעה.
- **Monotonic reads:** בקשה אחת מגיעה ל-replica מעודכנת, הבאה ל-replica שמפגרת, והמשתמש "חוזר בזמן".

**פתרונות:**
- **קריאה מה-primary אחרי כתיבה:** לזמן קצר (נניח 5 שניות) אחרי שמשתמש כתב, הקריאות שלו הולכות ל-primary. דורש לזכור (cookie או session).
- **Version / LSN:** הלקוח זוכר את ה-LSN של הכתיבה שלו, ומקבל תשובה רק מ-replica שהגיעה אליו.
- **Sticky ל-replica** לכל session, כדי להבטיח monotonic reads.
- **לסווג קריאות:** דשבורד ואנליטיקה מותר מ-replica. "האם המשתמש הזה admin?" (הרשאות) מה-primary.

**Lag כ-metric:** alert על replication lag, ו-LB שמוציא replica שמפגרת מעבר לסף.`),
      check("משתמש מעדכן את מדיניות החסימה בדשבורד, הדף מתרענן ומראה את המדיניות הישנה. אחרי 2 שניות, ריענון נוסף מראה את החדשה. מה הסיבה ומה התיקון?",
        ["באג ב-cache של הדפדפן", "Replication lag: הקריאה הלכה ל-replica. read-your-writes: קריאה מה-primary זמן קצר אחרי כתיבה, או לפי LSN", "Deadlock", "Phantom read"], 1,
        "קלאסי. הפתרון הוא לנתב קריאות של מי שכתב זה עתה, לא לבטל את ה-replicas."),
      text("Partitioning ו-Sharding", `**Partitioning** = חלוקת טבלה לחלקים. בתוך DB אחד (Postgres declarative partitioning לפי זמן או לפי hash) זה עוזר לאינדקסים, למחיקה ולשאילתות לפי טווח. **Sharding** = partitioning בין מכונות שונות.

**שיטות חלוקה:**
- **Range** (לפי טווח ערכים: תאריכים, א'-ת'): שאילתות טווח יעילות. סכנה: hot spot (כל הכתיבות של היום על ה-shard האחרון).
- **Hash** (hash של המפתח mod N, או consistent hashing): פיזור אחיד. שאילתות טווח צריכות לפנות לכל ה-shards.
- **Directory / lookup:** טבלה שממפה מפתח → shard. גמיש (אפשר להעביר לקוח ענק ל-shard משלו), אבל זה עוד רכיב קריטי.

**בחירת shard key: השאלה החשובה**
1. **Cardinality גבוהה** (הרבה ערכים שונים).
2. **פיזור אחיד של עומס**, לא רק של שורות.
3. **רוב השאילתות על shard אחד.** שאילתה שחייבת לפנות לכל ה-shards (scatter-gather) איטית כמו ה-shard האיטי, ויקרה פי N.
4. **יציב:** לא משתנה (שינוי = העברה בין shards).

**דוגמה:** \`tenant_id\` הוא shard key טבעי ל-SaaS. כל השאילתות של לקוח על shard אחד, ובידוד בין לקוחות. החיסרון: לקוח ענק = shard חם. פתרון: לקוחות ענקיים ל-shard משלהם (directory), או \`(tenant_id, hash(device_id))\` לטבלאות שבהן אין צורך בכל הלקוח יחד.

**מה נשבר אחרי sharding:** joins בין shards, transactions בין shards (צריך saga או 2PC), unique constraints גלובליים, auto-increment IDs (משתמשים ב-UUIDv7, Snowflake IDs), ו-rebalancing (הוספת shard = העברת נתונים, עדיף עם consistent hashing או הרבה virtual shards מראש).`),
      text("Hot Partitions", `**Hot partition** = partition אחד שמקבל חלק לא פרופורציונלי מהעומס. ב-DynamoDB, לכל partition יש תקרה (בערך 3,000 RCU ו-1,000 WCU), וחריגה = throttling, גם אם לטבלה כולה יש קיבולת. (Adaptive capacity עוזר, אבל לא פותר מפתח אחד.)

**סיבות נפוצות:**
- **מפתח פופולרי:** domain אחד, לקוח אחד, celebrity.
- **מפתח מונוטוני:** timestamp או auto-increment כ-partition key. כל הכתיבות על החלק האחרון.
- **מפתח עם cardinality נמוכה:** status, country.

**פתרונות:**
- **Write sharding / salting:** מוסיפים suffix אקראי (\`domain#0..9\`), כותבים לאחד וקוראים מכולם. מפזר כתיבות, ומסבך קריאות.
- **Cache** מעל לקריאות חמות.
- **Aggregation בזיכרון:** במקום לכתוב כל event ל-counter חם, מצברים בשרת ושולחים כל שנייה.
- **Partition key מורכב** שמפזר בלי לפגוע בשאילתות העיקריות.
- **Time-bucketed keys:** \`tenant#2026-12-01\` לנתוני זמן, כדי שלא כל ההיסטוריה תהיה על partition אחד.`),
      diagram("Shard key והשפעתו", `flowchart TB
  Q["Query: alerts for tenant 42, last 24h"] --> R{"Shard key"}
  R -- "tenant_id" --> S1["One shard: fast, but big tenant = hot shard"]
  R -- "created_at range" --> S2["Hot latest shard for all writes"]
  R -- "hash of alert_id" --> S3["Even writes, but query hits all shards"]
  R -- "tenant_id + time bucket" --> S4["One or few shards, spreads big tenants over time"]`),
      text("Consistency Models", `- **Strong (linearizable):** כל קריאה רואה את הכתיבה האחרונה, כאילו יש עותק אחד. דורש תיאום (leader, quorum, consensus). latency גבוה, ובמקרה של network partition, חלק מהמערכת לא זמין.
- **Sequential / causal:** הסדר נשמר לכל client או לכל שרשרת סיבתית. "תגובה לא מופיעה לפני הפוסט".
- **Read-your-writes, monotonic reads:** הבטחות ברמת ה-session.
- **Eventual:** בסוף כולם מסכימים. הכי זמין ומהיר.

**CAP בקצרה, בצורה מדויקת:** כשיש network partition, צריך לבחור בין consistency (לדחות בקשות בצד המנותק) לבין availability (לענות עם מידע שאולי ישן). **בלי partition**, השאלה היא latency מול consistency (PACELC). בראיון עדיף לדבר על השאלה המעשית: "לכל סוג נתון, מה עדיף כשיש ספק: לענות ישן או לא לענות?"

**במוצר אבטחה:** verdicts: מעדיפים לענות (availability) עם TTL קצר. הרשאות של admin ומחיקת משתמש: מעדיפים עקביות. חיוב: עקביות, ומותר איחור.`),
      example("דוגמה: Sharding לטבלת התראות", `**התרחיש (היפותטי):** 5B התראות, 20K כתיבות בשנייה, שאילתה עיקרית: "התראות של לקוח X ב-7 הימים האחרונים, ממוינות לפי זמן". לקוח ענק אחד = 15% מהכתיבות.

**אופציה 1: DynamoDB.** partition key = \`tenant_id#day\`, sort key = \`created_at#alert_id\`. קריאה של 7 ימים = 7 queries מקבילות. הלקוח הענק עדיין מייצר 3K כתיבות בשנייה על partition של היום → write sharding: \`tenant_id#day#shard(0..3)\`, וקריאה של 28 queries מקבילות עבורו בלבד.

**אופציה 2: Postgres עם Citus (או sharding ידני).** distribution column = tenant_id, partitioning לפי יום בתוך כל shard. הלקוח הענק מבודד ל-shard משלו.

**מה אומרים בראיון:** "בחרתי tenant_id עם time bucket, כי השאילתה העיקרית היא לפי לקוח וטווח זמן. המחיר הוא hot partition ללקוח הענק, ולו אני מוסיף sub-shards. שאילתות אנליטיות על כל הלקוחות לא נעשות כאן, הן הולכות ל-warehouse מה-stream."`),
      text("Edge cases ותרחישי כשל", `- **Failover עם replication אסינכרונית:** כתיבות אחרונות אובדות. אם ה-primary הישן חוזר, יש שני "אמיתות". צריך fencing (ה-primary הישן לא מקבל כתיבות).
- **Replica שמשמשת לדוחות ארוכים:** שאילתות ארוכות על replica מעכבות replay (ב-Postgres: hot_standby_feedback, ו-conflict cancellations).
- **Rebalancing בזמן עומס:** העברת shard מוסיפה IO בדיוק כשהמערכת עמוסה. מתכננים מראש (הרבה virtual shards).
- **Scatter-gather:** שאילתה שפונה ל-100 shards איטית כמו האיטי מכולם, וכל כשל בודד מכשיל אותה.
- **Global unique:** email ייחודי בין shards. טבלת lookup נפרדת (email → user_id) עם unique constraint.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "ה-DB לא עומד בעומס. מה עושים?"

> **חלשה:** "Sharding."

> **חזקה:** "קודם מבינים מה מגביל: קריאות, כתיבות, נפח או connections. לקריאות: cache ו-read replicas, עם read-your-writes לפי session. לנפח: partitioning לפי זמן וארכוב. Vertical scaling לפעמים פותר שנה שלמה בזול. אם הכתיבות באמת מגבילות, sharding לפי shard key שרוב השאילתות נשארות בתוכו, כמו tenant_id, עם טיפול בלקוחות ענקיים. ואני יודע מה המחיר: joins ו-transactions בין shards, unique constraints גלובליים ו-rebalancing."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה ההבדל בין replication ל-sharding?", a: "Replication = עותקים של אותם נתונים: מפזר קריאות ונותן זמינות, אבל לא מפזר כתיבות. Sharding = פיצול הנתונים בין מכונות: מפזר כתיבות ונפח, ומסבך שאילתות ו-transactions. בדרך כלל משלבים: כל shard עם replicas." },
        { q: "2 · מה זה replication lag ומה המשתמש רואה?", a: "הזמן עד ש-replica מקבלת את הכתיבה. המשתמש רואה ערך ישן אחרי שכתב (read-your-writes), או 'חוזר בזמן' בין בקשות (monotonic reads). פתרונות: קריאה מה-primary אחרי כתיבה, LSN, sticky session." },
        { q: "3 · איך בוחרים shard key?", a: "Cardinality גבוהה, פיזור אחיד של עומס (לא רק שורות), רוב השאילתות על shard אחד, ויציבות. ב-SaaS: tenant_id לרוב, עם טיפול בלקוחות ענקיים." },
        { q: "4 · למה timestamp הוא partition key גרוע?", a: "כל הכתיבות החדשות על partition אחד (האחרון). hot partition. משתמשים ב-key אחר עם time bucket כ-sort key או כחלק מה-key." },
        { q: "5 · מה זה W + R > N?", a: "ב-leaderless: כותבים ל-W עותקים מתוך N, וקוראים מ-R. אם W + R > N, קבוצת הקריאה וקבוצת הכתיבה חופפות בעותק אחד לפחות, אז קריאה רואה את הכתיבה האחרונה (עם הסתייגויות כמו sloppy quorum ושעונים)." },
        { q: "6 · מה נשבר כשעוברים ל-sharding?", a: "Joins ו-transactions בין shards (saga), unique constraints גלובליים (טבלת lookup), IDs (Snowflake/UUIDv7), שאילתות scatter-gather, ו-rebalancing. לכן sharding הוא הצעד האחרון." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'DynamoDB מחזיר ThrottlingException, אבל ה-CloudWatch מראה שהטבלה משתמשת רק ב-20% מהקיבולת.'",
          choices: [
            { label: "Hot partition: מפתח אחד או מעטים חורגים מהתקרה של partition. מזהים עם CloudWatch Contributor Insights, ופותרים ב-write sharding, cache או key אחר", outcome: "נכון. הקיבולת של הטבלה מתחלקת בין partitions, ומפתח חם נחסם לבד.", good: true },
            { label: "להגדיל את ה-provisioned capacity", outcome: "עוזר מעט, אבל ה-partition החם עדיין מוגבל לתקרה שלו. משלמים הרבה ולא פותרים.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- לפני sharding: vertical, אינדקסים, cache, replicas, partitioning, ארכוב.
- Replication אסינכרונית: מהירה, failover מאבד כתיבות. Lag → read-your-writes.
- Shard key: cardinality, פיזור עומס, שאילתות על shard אחד, יציבות.
- Hot partitions: מפתח פופולרי או מונוטוני. salting, cache, time buckets.
- לכל סוג נתון: מה עדיף כשיש ספק, לענות ישן או לא לענות.`),
    ],
    takeaways: [
      "Replication מפזר קריאות ונותן זמינות. Sharding מפזר כתיבות ונפח. לכל אחד מחיר בעקביות.",
      "Replication lag הוא בעיה של חוויית משתמש. read-your-writes פותר את רובה.",
      "Shard key נבחר לפי השאילתה העיקרית ולפי פיזור העומס, עם תוכנית ללקוח הענק.",
      "Throttling עם קיבולת פנויה = hot partition.",
    ],
    interview_tips: [
      "אל תגידו 'sharding' כתשובה ראשונה. עברו קודם על החלופות הזולות.",
      "כשבוחרים shard key, כתבו את השאילתה העיקרית ובדקו שהיא נשארת על shard אחד.",
      "בשאלות consistency, נסחו לפי סוג נתון ולא כ-CAP כללי.",
    ],
    test: quizTest([
      mcq("SaaS עם 3,000 לקוחות. השאילתה העיקרית: 'האירועים של לקוח X בשבוע האחרון'. מה shard key סביר?", ["created_at", "tenant_id (עם time bucket)", "event_type", "hash של event_id בלבד"], 1, "השאילתה העיקרית נשארת על shard אחד. hash של event_id = scatter-gather."),
      mcq("ה-primary נפל, replica קודמה. כמה התראות שנכתבו בשנייה האחרונה חסרות. למה?", ["באג", "Replication אסינכרונית: הכתיבות האחרונות לא הגיעו ל-replica", "Hot partition", "Phantom read"], 1, "זה המחיר של async. סינכרוני/quorum מונע את זה במחיר latency."),
      mcq("DynamoDB: partition key = יום (2026-12-01). מה הבעיה?", ["אין בעיה", "כל הכתיבות של היום על partition אחד: hot partition", "יותר מדי partitions", "שאילתות טווח לא עובדות"], 1, "מפתח מונוטוני/בעל cardinality נמוכה."),
      mcq("משתמש שינה הגדרה, ובקשה הבאה הלכה ל-replica שמפגרת. מה הפתרון הממוקד?", ["לבטל את ה-replicas", "Read-your-writes: קריאות של המשתמש מה-primary זמן קצר אחרי כתיבה, או לפי LSN", "Serializable", "להגדיל את ה-cache"], 1, "מנתבים רק את מי שצריך."),
      mcq("N=3, W=2, R=2. האם קריאה תראה את הכתיבה האחרונה (בתנאים רגילים)?", ["לא", "כן, כי W + R > N ויש חפיפה בעותק אחד לפחות", "רק אם R=3", "רק ב-leader-follower"], 1, "2 + 2 > 3."),
    ],
    "הסבירו במילים שלכם: טבלת ההתראות של פלטפורמת אבטחה צומחת ל-5B שורות ו-20K כתיבות בשנייה, ולקוח אחד הוא 15% מהן. מה הייתם עושים לפני sharding, איך הייתם בוחרים shard key, ומה הייתם עושים עם הלקוח הענק? ציינו מה נשבר כשעוברים ל-sharding.",
    "תשובה חזקה: (1) לפני sharding: אבחון (קריאות/כתיבות/נפח), vertical, אינדקסים, partitioning לפי זמן, ארכוב, replicas ו-cache; (2) shard key לפי השאילתה העיקרית (tenant + time bucket), עם הסבר על cardinality, פיזור ושאילתות על shard אחד; (3) לקוח ענק: shard משלו (directory) או sub-sharding; (4) מה נשבר: joins/transactions בין shards, unique גלובלי, IDs, scatter-gather, rebalancing; (5) replication ו-lag ברמה בסיסית. ניקוד נמוך ל-'sharding לפי hash' בלי שאילתה."),
  }),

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
