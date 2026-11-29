// Module 4: Databases Under Load.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";

export const M4_LESSONS: Record<string, LessonContent> = {
  "db-modeling": lesson({
    title: "SQL מול NoSQL, Indexes, N+1 ו-Connection Pooling",
    intro: "רוב צווארי הבקבוק האמיתיים ב-backend נגמרים בדאטהבייס: שאילתה בלי אינדקס, N+1 שלא רואים בפיתוח, או 2,000 connections מ-Lambda. בשיעור: איך בוחרים Storage לפי Access Pattern, ואיך מזהים ומתקנים את הבעיות הנפוצות.",
    blocks: [
      text("הבעיה", `הבחירה בין SQL ל-NoSQL היא לא שאלה של "מה יותר מתרחב". היא שאלה של **access patterns**: מי כותב, באיזה קצב, ואיך קוראים.

שאלות שקובעות את הבחירה:
1. **איך שואלים?** לפי מפתח בודד? טווח זמן? join בין ישויות? חיפוש טקסט? אגרגציות?
2. **כמה כותבים?** 100 בשנייה או 100K?
3. **מה דרישות העקביות?** transaction בין כמה רשומות? או שמספיק עדכון של רשומה בודדת?
4. **האם ה-schema יציב** או משתנה הרבה?
5. **מה הנפח ומה גידול הנתונים?** GB או PB?`),
      text("SQL מול NoSQL: לפי access pattern", `| | **Relational (Postgres, MySQL)** | **Key-value / wide-column (DynamoDB, Cassandra)** | **Document (MongoDB)** | **Search (Elasticsearch/OpenSearch)** | **Columnar (ClickHouse, BigQuery)** |
|---|---|---|---|---|---|
| חזק ב | joins, transactions, שאילתות גמישות, constraints | כתיבות וקריאות לפי מפתח בסקייל עצום, latency צפוי | אובייקטים מקוננים, schema גמיש | full-text, חיפוש גמיש, facets | אגרגציות על מיליארדי שורות |
| חלש ב | sharding ידני, כתיבות בסקייל ענק | שאילתות שלא תוכננו מראש, joins | joins, transactions מורכבות (קיימות אבל יקרות) | מקור אמת, עקביות, עדכונים תכופים | עדכונים ומחיקות של שורות בודדות |
| במוצר אבטחה | לקוחות, חבילות, הגדרות, users | verdicts לפי URL/domain, rate counters, sessions | הגדרות מדיניות מקוננות | חיפוש באירועים לפי שדות | דשבורדים ואנליטיקה על אירועים |

**הנקודה החזקה בראיון:** מערכת אמיתית משתמשת בכמה סוגים (polyglot persistence), כל אחד לפי ה-access pattern שלו, עם מקור אמת אחד לכל סוג נתון ו-pipeline שמסנכרן (CDC או אירועים).

**DynamoDB בפרט:** תכנון לפי השאילתות מראש. partition key לפיזור, sort key לטווחים, GSI לשאילתות נוספות. שאילתה שלא תוכננה = scan, שהוא יקר ואיטי.`),
      text("Indexes ו-Query Optimization", `**B-tree index** (ברירת המחדל): מאפשר חיפוש לפי ערך, טווח ומיון ב-O(log n). כל אינדקס מאט כתיבות (צריך לעדכן אותו) ותופס מקום.

**Composite index והסדר שלו:** \`(tenant_id, created_at)\` עוזר ל-\`WHERE tenant_id = ? AND created_at > ?\` ול-\`WHERE tenant_id = ?\`, אבל **לא** ל-\`WHERE created_at > ?\` לבד. כלל אצבע: **שדות של equality קודם, range אחרון.** אחרי range, השדות הבאים כבר לא עוזרים לסינון.

**Covering index:** אם כל השדות שהשאילתה צריכה נמצאים באינדקס (\`INCLUDE\` ב-Postgres), ה-DB לא צריך לקרוא את הטבלה (index-only scan).

**Partial index:** \`CREATE INDEX ... WHERE status = 'open'\`. קטן ומהיר כשרוב השורות לא רלוונטיות.

**איך מאבחנים:**
- **EXPLAIN ANALYZE:** מה ה-plan, כמה שורות נסרקו לעומת כמה הוחזרו. Seq Scan על טבלה גדולה עם סינון חזק = חשד לאינדקס חסר. הערכת שורות שגויה מאוד = statistics ישנים (\`ANALYZE\`).
- **pg_stat_statements / slow query log:** אילו שאילתות לוקחות הכי הרבה זמן **בסך הכול** (זמן × מספר קריאות), לא רק הכי איטיות.

**מלכודות:** פונקציה על עמודה (\`WHERE lower(email) = ?\`) לא משתמשת באינדקס רגיל (צריך expression index); \`LIKE '%abc'\` לא משתמש ב-B-tree; OFFSET גדול סורק את כל מה שלפניו (מעדיפים keyset/cursor pagination: \`WHERE id > last_id\`).`),
      text("N+1 Queries", `**הבעיה:** שאילתה אחת שמחזירה N שורות, ואז שאילתה נוספת לכל שורה.

~~~
alerts = SELECT * FROM alerts WHERE tenant_id = 42 LIMIT 50     -- 1
for alert in alerts:
    alert.domain = SELECT * FROM domains WHERE id = alert.domain_id  -- 50
~~~

51 round trips במקום 1–2. בפיתוח עם 3 שורות לא רואים את זה. בפרודקשן עם 50 שורות ו-1ms לכל round trip, זה 50ms. וזה מכפיל את העומס על ה-DB.

**פתרונות:**
- **JOIN** אחד.
- **IN:** \`SELECT * FROM domains WHERE id IN (...)\` אחרי השאילתה הראשונה. 2 שאילתות.
- **ORM:** eager loading (\`include\`, \`select_related\`, \`joinedload\`).
- **GraphQL:** DataLoader שמאחד את כל הבקשות של tick אחד ל-batch.

**איך מזהים:** מספר שאילתות לבקשה ב-tracing (span לכל שאילתה) או ב-APM. alert כשבקשה עושה יותר מ-X שאילתות.`),
      text("Connection Pooling", `**למה זה חשוב:** ב-Postgres כל connection הוא process נפרד עם כמה MB זיכרון. אלפי connections = זיכרון מבוזבז, context switching, ו-contention על locks פנימיים. ה-throughput של ה-DB **יורד** כשיש יותר מדי connections פעילים. בדרך כלל המספר האופטימלי של connections *פעילים* קרוב למספר ה-cores (כפול קטן).

**Pool באפליקציה:** כל instance מחזיק pool קבוע וקטן (למשל 10–20). בקשות ממתינות ל-connection פנוי, עם timeout.

**הבעיה בסקייל:** 100 instances × 20 = 2,000 connections. 500 Lambdas במקביל × 1 = 500, וכל cold start פותח חדש.

**הפתרון: connection proxy.** PgBouncer (transaction pooling) או RDS Proxy. אלפי connections של clients ממופים לעשרות connections אמיתיים. המחיר ב-transaction mode: אין session state (prepared statements, \`SET\`, advisory locks לא עובדים כרגיל בין transactions).

**נוסחה לפתיחה בראיון:** "גודל ה-pool לכל instance × מספר ה-instances המקסימלי צריך להיות מתחת למה שה-DB מחזיק. אם autoscaling יכול לעבור את זה, שמים proxy."`),
      check("API ב-Lambda מגיע ל-1,500 invocations במקביל בשיא, וכל אחד פותח connection ל-Postgres. ה-DB מתחיל לדחות connections. מה הפתרון הנכון?",
        ["להגדיל max_connections ל-5,000", "RDS Proxy / PgBouncer, ותקרת concurrency ל-Lambda", "להחליף ל-MongoDB", "להוסיף read replica"], 1,
        "max_connections גבוה מגדיל את הזיכרון ואת ה-contention. Proxy ממפה הרבה clients למעט connections אמיתיים."),
      text("Data Modeling at Scale", `- **Denormalization מכוונת:** בקריאות חמות, שומרים עותק של שדות נחוצים (למשל שם הלקוח באירוע) כדי לחסוך join. המחיר: עדכון בכמה מקומות, ו-staleness.
- **Time-series:** אירועים לפי זמן. partitioning לפי זמן (טבלה לכל יום/חודש ב-Postgres, TTL ב-DynamoDB/Cassandra). מחיקה של נתונים ישנים = drop של partition, לא DELETE של מיליוני שורות.
- **Append-only:** במקום לעדכן שורה, מוסיפים שורה חדשה (event sourcing, או היסטוריה של verdicts). כתיבות מהירות, היסטוריה מלאה, וצריך "current view" נפרד.
- **IDs:** UUIDv4 אקראי פוגע ב-locality של B-tree (הכנסות בכל מקום באינדקס). UUIDv7 / ULID ממוינים לפי זמן ועדיפים ל-primary keys בטבלאות עם הרבה כתיבות.
- **Multi-tenant:** tenant_id בכל טבלה ובכל אינדקס (בהתחלה), Row Level Security, ותכנון ל-"לקוח ענק" שיעבור ל-shard או ל-DB משלו.`),
      example("דוגמה: שאילתה שהייתה מהירה עד שלא", `**התרחיש (היפותטי):** \`SELECT * FROM events WHERE tenant_id = 42 ORDER BY created_at DESC LIMIT 50\` לקחה 3ms. אחרי שנה היא לוקחת 2 שניות, רק ללקוחות הגדולים.

**אבחון:** EXPLAIN ANALYZE מראה שימוש באינדקס על \`tenant_id\` בלבד, ואחר כך sort של 4 מיליון שורות של הלקוח.

**תיקון:** אינדקס \`(tenant_id, created_at DESC)\`. עכשיו ה-DB הולך ישר לסוף הטווח של הלקוח וקורא 50 שורות. בנוסף, cursor pagination במקום OFFSET, ו-partitioning לפי חודש, כדי שהאינדקסים יישארו קטנים.

**הלקח:** בדקו שאילתות עם נפח נתונים של פרודקשן, ובמיוחד עם הלקוח הכי גדול.`),
      text("Edge cases ותרחישי כשל", `- **Index על עמודה עם cardinality נמוכה** (status עם 3 ערכים): ה-DB לא ישתמש בו לרוב, ובכל זאת הוא מאט כתיבות. partial index או composite.
- **Statistics ישנים:** ה-planner בוחר plan גרוע אחרי טעינה גדולה. ANALYZE.
- **Migration שנועל טבלה:** \`ALTER TABLE ... ADD COLUMN ... DEFAULT\` בגרסאות ישנות, או \`CREATE INDEX\` בלי \`CONCURRENTLY\`. נעילה של טבלה של 500M שורות בפרודקשן.
- **Long-running transaction:** מחזיקה locks ומונעת מ-VACUUM לנקות (bloat ב-Postgres).
- **Pool exhaustion:** שאילתה איטית אחת תופסת connections, וה-pool נגמר. statement_timeout ב-DB, ו-timeout לקבלת connection מה-pool.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "SQL או NoSQL לשמירת verdicts של URLs?"

> **חלשה:** "NoSQL, כי הוא מתרחב יותר טוב."

> **חזקה:** "תלוי ב-access pattern. verdicts נקראים כמעט תמיד לפי מפתח בודד (domain או hash של URL), בקצב גבוה, ובלי joins. key-value כמו DynamoDB מתאים: latency צפוי בכל סקייל, partition key = hash של ה-domain. אבל המידע על לקוחות, חבילות והרשאות הוא relational, עם constraints ו-transactions, ולכן Postgres. ואם צריך לחפש באירועים לפי שדות שונים, זה Elasticsearch, שמתעדכן מ-stream ואינו מקור אמת. כל סוג נתון במקום שמתאים לאופן שבו קוראים אותו."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · למה אינדקס (a, b) לא עוזר לשאילתה WHERE b = ?", a: "B-tree ממוין קודם לפי a, ואז לפי b בתוך כל a. בלי a אין טווח רציף לחפש בו. כלל: equality קודם, range אחרון." },
        { q: "2 · מה זה N+1 ואיך מזהים אותו בפרודקשן?", a: "שאילתה לרשימה + שאילתה לכל פריט. מזהים לפי מספר שאילתות לבקשה ב-tracing/APM, ושאילתה זהה שחוזרת הרבה עם פרמטר שונה ב-pg_stat_statements. פותרים ב-JOIN, IN או DataLoader." },
        { q: "3 · למה יותר connections לא נותנים יותר throughput ב-Postgres?", a: "כל connection = process עם זיכרון. מעבר למספר ה-cores, יש context switching ו-contention על locks פנימיים, וה-throughput יורד. pool קטן + proxy." },
        { q: "4 · מתי תבחרו DynamoDB ומתי Postgres?", a: "DynamoDB: access patterns ידועים מראש לפי מפתח, סקייל גבוה, latency צפוי, ובלי joins. Postgres: שאילתות גמישות, joins, transactions בין רשומות, constraints ונפח שמכונה אחת (או מעט) מחזיקה." },
        { q: "5 · למה OFFSET גדול איטי, ומה החלופה?", a: "ה-DB חייב לעבור על כל השורות שלפני ה-offset. Keyset/cursor pagination: WHERE (created_at, id) < (last_created_at, last_id) ORDER BY ... LIMIT n, עם אינדקס מתאים. זמן קבוע לכל עמוד." },
        { q: "6 · איך מוחקים נתונים ישנים מטבלת אירועים של מיליארדי שורות?", a: "לא ב-DELETE גדול (נעילות, WAL, bloat). Partitioning לפי זמן ו-drop של partitions ישנים. ב-DynamoDB/Cassandra, TTL. ובמקביל, ארכוב ל-S3 לפני המחיקה, אם צריך." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'ה-dashboard של לקוח ענק לוקח 8 שניות. השאילתה: SUM לפי שעה של אירועים ב-30 הימים האחרונים. 400M שורות.'",
          choices: [
            { label: "להוסיף אינדקס על created_at", outcome: "עדיין צריך לקרוא ולסכם עשרות מיליוני שורות. אינדקס עוזר למצוא, לא לסכם.", good: false },
            { label: "Pre-aggregation: טבלת rollup לפי tenant ושעה שמתעדכנת מה-stream, או store עמודתי כמו ClickHouse לאנליטיקה", outcome: "נכון. דשבורד קורא מאות שורות מוכנות במקום מיליונים. OLTP ו-OLAP הם עומסים שונים.", good: true },
          ] },
        { situation: "המראיין: 'הוספתם אינדקס, והשאילתה מהירה. אבל עכשיו הכתיבות לטבלה איטיות ב-30%.'",
          choices: [
            { label: "זה המחיר של אינדקס. בודקים אילו אינדקסים לא בשימוש (pg_stat_user_indexes) ומוחקים, ושוקלים partial/covering במקום כמה נפרדים", outcome: "נכון. כל אינדקס מאט כתיבות. מנהלים אותם כמו קוד: מה שלא בשימוש נמחק.", good: true },
            { label: "להעביר את הכתיבות ל-replica", outcome: "Replica היא לקריאות. כל הכתיבות הולכות ל-primary, וה-replica מקבלת את אותם עדכוני אינדקס.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- בוחרים Storage לפי access pattern, ולרוב יש כמה סוגים במערכת.
- Composite index: equality קודם, range אחרון. EXPLAIN ANALYZE ו-pg_stat_statements.
- N+1: JOIN, IN, DataLoader. מזהים לפי מספר שאילתות לבקשה.
- Connections: pool קטן, proxy בסקייל ובמיוחד עם Lambda.
- Time-series: partitioning לפי זמן. UUIDv7 ל-primary keys עם הרבה כתיבות.`),
    ],
    takeaways: [
      "SQL מול NoSQL זו שאלה של access patterns ועקביות, לא של 'מה מתרחב'.",
      "אינדקס נכון (סדר העמודות, covering, partial) הוא לרוב התיקון הזול והחזק ביותר.",
      "N+1 ו-connection exhaustion הם שתי הבעיות הנפוצות שלא רואים בפיתוח.",
      "דשבורדים על נפח גדול צריכים pre-aggregation או store עמודתי, לא עוד אינדקס.",
    ],
    interview_tips: [
      "לפני שבוחרים DB, אמרו את ה-access patterns בקול: 'קוראים לפי מפתח, כותבים 10K בשנייה'.",
      "תנו דוגמה של EXPLAIN שהראה Seq Scan, ואיך תיקנתם. סיפור כזה שווה הרבה.",
      "הזכירו RDS Proxy מהניסיון ב-AWS כשמדברים על Lambda ו-connections.",
    ],
    test: quizTest([
      mcq("שאילתה: WHERE tenant_id = ? AND status = 'open' AND created_at > ? ORDER BY created_at. מה האינדקס הכי מתאים?", ["(created_at)", "(tenant_id, status, created_at)", "(created_at, status, tenant_id)", "(status)"], 1, "Equality (tenant_id, status) קודם, range ומיון (created_at) אחרון."),
      mcq("רשימה של 100 התראות, וכל אחת טוענת את פרטי ה-domain שלה בשאילתה נפרדת. איך נקראת הבעיה?", ["Hot partition", "N+1", "Deadlock", "Stampede"], 1, "101 שאילתות במקום 1–2."),
      mcq("למה UUIDv4 כ-primary key בטבלה עם 20K הכנסות בשנייה פוגע בביצועים?", ["UUID ארוך מדי", "ערכים אקראיים מתפזרים בכל ה-B-tree ופוגעים ב-locality וב-cache", "UUID לא ייחודי", "Postgres לא תומך ב-UUID"], 1, "UUIDv7/ULID ממוינים לפי זמן ומוסיפים בסוף האינדקס."),
      mcq("מה הבעיה ב-PgBouncer במצב transaction pooling?", ["הוא לא תומך ב-SELECT", "אין session state בין transactions: prepared statements, SET ו-advisory locks לא מתנהגים כרגיל", "הוא מגדיל connections", "הוא לא עובד עם Lambda"], 1, "connection אמיתי מתחלף בין transactions."),
      mcq("verdicts נקראים 40K פעמים בשנייה לפי domain בודד, בלי joins. מה מתאים כ-store?", ["Elasticsearch כמקור אמת", "Key-value כמו DynamoDB עם partition key לפי hash של ה-domain (ו-cache מעליו)", "Data warehouse", "קובץ ב-S3"], 1, "Access pattern של מפתח בודד בסקייל גבוה."),
    ],
    "הסבירו במילים שלכם: פלטפורמת אבטחה שומרת לקוחות והגדרות, verdicts של URLs, ומיליארדי אירועים. לכל סוג נתון: איזה store הייתם בוחרים, מה ה-access pattern שמצדיק את זה, ומה הבעיה הראשונה שהייתם צופים בסקייל.",
    "תשובה חזקה: (1) לקוחות/הגדרות: relational (Postgres), joins/constraints/transactions, ובעיה צפויה: connections מ-Lambda/autoscaling → proxy; (2) verdicts: key-value, קריאה לפי מפתח בסקייל, ו-hot keys → cache; (3) אירועים: append-only, partitioning לפי זמן, ולאנליטיקה store עמודתי או pre-aggregation; חיפוש ב-Elasticsearch מ-stream, לא כמקור אמת; (4) ציון של access pattern לכל אחד; (5) אינדקסים ו-N+1 כנושאים לבדיקה. ניקוד נמוך ל-'NoSQL כי מתרחב'."),
  }),

  "db-transactions": lesson({
    title: "Transactions, Isolation Levels ו-Locking",
    intro: "Transactions נראות כמו פרט מימוש, עד שמגיעה שאלה כמו 'שני workers מעדכנים את אותה מכסה במקביל, מה קורה?'. בשיעור: האנומליות שכל רמת isolation מונעת, ומתי לנעול אופטימית ומתי פסימית.",
    blocks: [
      text("הבעיה", `שתי בקשות קוראות ומעדכנות את אותם נתונים במקביל. בלי הגנה מקבלים **אנומליות**:

- **Dirty read:** קוראים שינוי של transaction שעוד לא עשתה commit (ואולי תעשה rollback).
- **Non-repeatable read:** קוראים אותה שורה פעמיים באותה transaction ומקבלים ערכים שונים.
- **Phantom read:** אותה שאילתת טווח מחזירה פעם 5 שורות ופעם 6, כי מישהו הכניס שורה.
- **Lost update:** שתיים קוראות 100, כל אחת מוסיפה 10 וכותבת 110. אחת העדכונים אבד.
- **Write skew:** שתיים בודקות תנאי על נתונים משותפים ("יש לפחות רופא אחד בתורנות"), כל אחת משנה שורה **אחרת**, ויחד הן שוברות את התנאי.`),
      text("רמות Isolation", `| רמה | Dirty read | Non-repeatable | Phantom | Lost update / write skew |
|---|---|---|---|---|
| **Read Uncommitted** | אפשרי (ב-Postgres מתנהג כמו Read Committed) | אפשרי | אפשרי | אפשרי |
| **Read Committed** (ברירת מחדל ב-Postgres) | לא | אפשרי | אפשרי | אפשרי |
| **Repeatable Read** (ברירת מחדל ב-MySQL InnoDB) | לא | לא | ב-Postgres לא (snapshot); ב-MySQL בדרך כלל לא | lost update: Postgres מזהה ומבטל; write skew אפשרי |
| **Serializable** | לא | לא | לא | לא (Postgres SSI מבטל transactions מתנגשות) |

**מה חשוב לזכור:**
- **ההגדרות של התקן וההתנהגות בפועל שונות בין DBs.** Postgres מממש Repeatable Read כ-snapshot isolation. MySQL InnoDB מתנהג אחרת בחלק מהמקרים. כדאי לומר את זה ולא לדקלם טבלה.
- **Serializable ב-Postgres (SSI)** לא נועל הכול. הוא עוקב אחרי תלויות ומבטל transaction עם \`serialization_failure\`. **האפליקציה חייבת לעשות retry.** זה המחיר.
- **ברירת המחדל (Read Committed) לא מונעת lost update** בקוד של read-modify-write. זו הטעות הכי נפוצה.`),
      text("Lost update ו-read-modify-write", `**הבאג:**
~~~sql
-- transaction A and B both run:
SELECT used FROM quota WHERE tenant_id = 42;      -- both read 990
-- app: if used + 20 <= 1000 then ...
UPDATE quota SET used = 1010 WHERE tenant_id = 42; -- both write; one update lost, limit broken
~~~

**ארבעה פתרונות:**
1. **Atomic update:** מעבירים את החישוב ל-DB.
~~~sql
UPDATE quota SET used = used + 20
WHERE tenant_id = 42 AND used + 20 <= 1000
RETURNING used;   -- 0 rows → over quota
~~~
הכי פשוט והכי טוב, כשהלוגיקה נכנסת בשאילתה.

2. **Pessimistic locking:** \`SELECT ... FOR UPDATE\` נועל את השורה עד ה-commit. השנייה מחכה.

3. **Optimistic locking:** עמודת version.
~~~sql
UPDATE quota SET used = 1010, version = version + 1
WHERE tenant_id = 42 AND version = 17;   -- 0 rows → someone else won; re-read and retry
~~~

4. **Serializable isolation** עם retry על serialization failure.`),
      text("Optimistic מול Pessimistic", `| | **Optimistic (version / CAS)** | **Pessimistic (SELECT FOR UPDATE)** |
|---|---|---|
| ההנחה | התנגשויות נדירות | התנגשויות נפוצות |
| מה קורה בהתנגשות | העדכון נכשל, retry | ממתינים ל-lock |
| עלות בלי התנגשות | כמעט אפס | נעילה, גם כשלא הייתה צריכה |
| תחת contention גבוה | הרבה retries, בזבוז | תור, latency, deadlocks אפשריים |
| מתאים ל | עריכת הגדרות, מסמכים, רוב ה-web | מכסות או מלאי חמים, transactions קצרות |
| מעבר למערכות | עובד גם ב-DynamoDB (condition expressions), ב-HTTP (ETag / If-Match) | רק בתוך DB אחד |

**כלל אצבע:** optimistic כברירת מחדל. pessimistic כשההתנגשויות תכופות **וה-transaction קצרה מאוד**. ואם מדובר במונה חם (counter שכולם מעדכנים), אף אחד מהם לא אידיאלי: atomic update, sharded counters (N שורות ומחברים), או Redis.`),
      check("10 workers מעדכנים במקביל את המכסה של אותו לקוח, מאות פעמים בשנייה. Optimistic locking עם version. מה תראו?",
        ["הכול יעבוד מצוין", "הרבה עדכונים נכשלים על version ועושים retry. contention גבוה = בזבוז, ועדיף atomic update או counter מפוצל", "Deadlock", "Dirty reads"], 1,
        "Optimistic טוב כשהתנגשויות נדירות. על מפתח חם, רוב הניסיונות מתנגשים."),
      text("Deadlocks", `**איך נוצר:** A נועלת שורה 1 ומחכה לשורה 2. B נועלת שורה 2 ומחכה לשורה 1. ה-DB מזהה מחזור ומבטל אחת מהן (\`deadlock detected\`).

**מניעה:**
- **סדר נעילה עקבי:** תמיד נועלים לפי סדר (למשל לפי id עולה). עדכון של כמה שורות ממוין לפני ה-UPDATE.
- **Transactions קצרות:** בלי קריאות רשת (HTTP ל-API חיצוני) בתוך transaction. זה גם מחזיק connection וגם מאריך נעילות.
- **Timeout לנעילה:** \`lock_timeout\` ב-Postgres.
- **Retry** על deadlock error, כי הוא יקרה לפעמים.

**דפוס מסוכן שמראיינים אוהבים:** "פותחים transaction, קוראים ל-payment provider, ואז עושים commit." אם ה-provider מאט, ה-transaction מחזיקה נעילות ו-connection. פתרון: לצאת מה-transaction, להשתמש ב-idempotency key וב-state machine (pending → confirmed).`),
      example("דוגמה: מכסה חודשית ל-API של B2B", `**הדרישה (היפותטית):** לכל לקוח מכסה של סריקות בחודש, לפי החבילה. מותר לחרוג ב-1%, לא יותר. הסריקות מגיעות מ-40 שרתים.

**אופציה A, Postgres עם atomic update:**
~~~sql
UPDATE monthly_usage SET used = used + :n
WHERE tenant_id = :t AND month = :m AND used + :n <= quota * 1.01
RETURNING used;
~~~
פשוט ומדויק. אבל כל סריקה = כתיבה ל-DB, ולקוח ענק = שורה חמה עם contention.

**אופציה B, Redis לאכיפה + DB לחיוב:** Redis \`INCRBY\` לאכיפה מהירה (מה שלמדנו ב-rate limiting), ו-stream של usage events שמסוכם ל-DB כל דקה למקור האמת של החיוב. מקבלים חריגה זמנית קטנה. מסכמים בסוף החודש מה-DB.

**אופציה C, sharded counter:** 16 שורות לכל לקוח, כל עדכון לשורה אקראית, וסכום לבדיקה. מקטין contention, ומסבך את הבדיקה.

**בראיון:** "מה המחיר של חריגה של 0.5%?" אם הוא נמוך, B. אם זה חוזה קשיח, A, ושורה חמה ללקוחות הגדולים מטופלת ב-C.`),
      text("Edge cases ותרחישי כשל", `- **Retry של transaction שכבר עשתה commit:** ה-commit הצליח, התשובה אבדה, וה-retry מבצע שוב. idempotency key גם כאן.
- **Serializable בלי retry בקוד:** שגיאות שמגיעות למשתמש כ-500.
- **SELECT FOR UPDATE על טווח:** נועל הרבה שורות (וב-MySQL גם gap locks). משתמשים בזהירות.
- **Long transactions ב-Postgres:** חוסמות VACUUM, ומייצרות bloat ו-latency.
- **Isolation שונה בין סביבות:** טסטים על SQLite, פרודקשן על Postgres. ההתנהגות שונה.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "שני requests מנכים מהמכסה של אותו לקוח במקביל. איך מונעים חריגה?"

> **חלשה:** "עוטפים בתוך transaction."

transaction ב-Read Committed לא מונעת lost update בקוד של read-modify-write.

> **חזקה:** "Transaction לבד לא מספיקה, כי ב-Read Committed שתיהן יקראו את אותו ערך. הכי פשוט: atomic update עם התנאי בתוך ה-WHERE, כך שה-DB מבצע את הבדיקה והעדכון יחד. אם הלוגיקה מורכבת מדי לשאילתה אחת, optimistic locking עם version ו-retry, כל עוד ההתנגשויות נדירות. אם זו שורה חמה שמתעדכנת מאות פעמים בשנייה, אעבור ל-Redis לאכיפה ול-DB רק לחיוב, או לפצל את ה-counter."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה זה lost update, ולמה Read Committed לא מונעת אותו?", a: "שתי transactions קוראות אותו ערך, כל אחת מחשבת וכותבת, ועדכון אחד נדרס. Read Committed רק מבטיחה שקוראים ערכים שעברו commit, לא שאף אחד לא שינה אותם מאז. פתרון: atomic update, FOR UPDATE, version, או Serializable." },
        { q: "2 · מה ההבדל בין optimistic ל-pessimistic locking, ומתי כל אחד?", a: "Optimistic: מניחים שאין התנגשות, ובודקים version בעדכון. retry אם נכשל. זול כשהתנגשויות נדירות. Pessimistic: נועלים לפני (FOR UPDATE). מתאים להתנגשויות תכופות ול-transactions קצרות." },
        { q: "3 · מה זה write skew? תנו דוגמה.", a: "שתי transactions קוראות נתונים משותפים, בודקות תנאי, ומעדכנות שורות שונות, ויחד שוברות את התנאי. דוגמה: 'לפחות admin אחד חייב להישאר פעיל', ושני admins מבטלים את עצמם במקביל. snapshot isolation לא מונע. Serializable או נעילה מפורשת כן." },
        { q: "4 · איך מונעים deadlocks?", a: "סדר נעילה עקבי, transactions קצרות בלי קריאות רשת, lock_timeout, ו-retry על deadlock error." },
        { q: "5 · למה לא לקרוא ל-API חיצוני בתוך transaction?", a: "ה-transaction מחזיקה נעילות ו-connection כל זמן הקריאה. אם ה-API מאט, נעילות ו-pool מתמלאים. ואם ה-API הצליח וה-commit נכשל, יש חוסר עקביות. פתרון: state machine (pending → done), idempotency key, ו-outbox." },
        { q: "6 · מה המחיר של Serializable ב-Postgres?", a: "SSI מבטל transactions שעלולות ליצור אנומליה (serialization_failure), גם כשבפועל לא הייתה בעיה. האפליקציה חייבת לעשות retry, וב-contention גבוה יש הרבה ביטולים. יש גם overhead של מעקב." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'בחרתם SELECT FOR UPDATE על שורת המכסה. בשיא, ה-latency של הסריקות של הלקוח הגדול קפץ ל-2 שניות.'",
          choices: [
            { label: "כל הבקשות של אותו לקוח עומדות בתור על נעילה אחת. עוברים ל-atomic update (קצר יותר), או ל-counter ב-Redis עם reconciliation ל-DB", outcome: "נכון. pessimistic על שורה חמה = serialization של כל הלקוח. מקצרים או מוציאים את החלק החם מה-DB.", good: true },
            { label: "להגדיל את ה-connection pool", outcome: "יותר connections שמחכות לאותה נעילה. זה מחמיר.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- אנומליות: dirty read, non-repeatable, phantom, lost update, write skew.
- Read Committed (ברירת מחדל ב-Postgres) לא מונעת lost update ב-read-modify-write.
- Atomic update עם תנאי ב-WHERE הוא הפתרון הפשוט ביותר.
- Optimistic כשהתנגשויות נדירות, pessimistic כשהן תכופות וה-transaction קצרה.
- שורה חמה: Redis, sharded counter, או אכיפה + reconciliation.
- בלי קריאות רשת בתוך transaction. Deadlocks: סדר עקבי ו-retry.`),
    ],
    takeaways: [
      "Transaction בברירת המחדל לא מגינה מ-lost update. צריך atomic update, נעילה או version.",
      "Optimistic מול pessimistic היא החלטה לפי שכיחות ההתנגשויות ואורך ה-transaction.",
      "Serializable ב-Postgres מחייב retry בקוד. אחרת המשתמשים יראו שגיאות.",
      "קריאת רשת בתוך transaction היא מקור קלאסי לנעילות ארוכות ולחוסר עקביות.",
    ],
    interview_tips: [
      "כשמישהו אומר 'נעטוף ב-transaction', שאלו: 'באיזו רמת isolation, ומה עם read-modify-write?'.",
      "כתבו את ה-UPDATE עם התנאי ב-WHERE. זה פתרון אלגנטי שמראיינים אוהבים.",
      "ציינו שההתנהגות שונה בין Postgres ל-MySQL. זה מראה ניסיון אמיתי.",
    ],
    test: quizTest([
      mcq("Read Committed. שתי transactions מריצות SELECT used ואחר כך UPDATE used = :new. מה יכול לקרות?", ["כלום", "Lost update: אחד העדכונים נדרס", "Dirty read", "Deadlock בטוח"], 1, "Read Committed לא מגינה על read-modify-write."),
      mcq("מה הפתרון הכי פשוט לניכוי ממכסה בלי חריגה?", ["SELECT ואז UPDATE", "UPDATE ... SET used = used + n WHERE used + n <= quota RETURNING", "Read Uncommitted", "INSERT חדש לכל ניכוי בלי בדיקה"], 1, "הבדיקה והעדכון אטומיים בשאילתה אחת."),
      mcq("עריכת הגדרות מדיניות בדשבורד, שני admins לפעמים עורכים יחד. מה מתאים?", ["SELECT FOR UPDATE לכל זמן העריכה", "Optimistic locking עם version (או ETag), והודעה למי שנכשל", "Serializable על כל המערכת", "בלי הגנה"], 1, "התנגשויות נדירות, ועריכה ארוכה. נעילה לכל זמן העריכה אסורה."),
      mcq("Transaction נועלת שורות לפי סדר אקראי, ולפעמים מתקבל deadlock detected. מה התיקון העיקרי?", ["להגדיל timeout", "לנעול תמיד באותו סדר (למשל id עולה) ולעשות retry על deadlock", "Read Uncommitted", "להוסיף אינדקס"], 1, "סדר עקבי שובר את המחזור."),
      mcq("ב-Serializable ב-Postgres, transaction נכשלת עם serialization_failure. מה צריך?", ["לשנות ל-Read Committed", "שהאפליקציה תעשה retry ל-transaction", "להוסיף FOR UPDATE", "זה באג ב-Postgres"], 1, "זה חלק מהחוזה של SSI."),
    ],
    "הסבירו במילים שלכם: יש מכסה חודשית ללקוח, וסריקות מנכות ממנה מ-40 שרתים במקביל. הראו איפה read-modify-write נשבר, ותנו שלושה פתרונות שונים עם המחיר של כל אחד, כולל מה עושים ללקוח ענק שמעדכן את השורה מאות פעמים בשנייה.",
    "תשובה חזקה: (1) תיאור lost update ב-Read Committed עם דוגמה; (2) atomic update עם התנאי ב-WHERE: פשוט, מדויק, אבל שורה חמה; (3) optimistic עם version: טוב בהתנגשויות נדירות, מבזבז בחמות; (4) pessimistic FOR UPDATE: תור על הנעילה, latency; (5) ללקוח ענק: Redis לאכיפה + reconciliation ל-DB לחיוב, או sharded counter, עם ההכרה בחריגה זמנית. ניקוד נמוך ל-'נשתמש ב-transaction'."),
  }),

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
