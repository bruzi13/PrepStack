// Module 1: Rate Limiting. The topic the recruiter named, so it gets the most depth.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";
import { RL_ALGORITHMS } from "./m1/rl-algorithms";
import { RL_WHY } from "./m1/rl-why";

export const M1_LESSONS: Record<string, LessonContent> = {
  // Rewritten to the lesson standard; the other lessons follow one by one.
  "rl-why": RL_WHY,

  "rl-algorithms": RL_ALGORITHMS,

  "rl-distributed": lesson({
    title: "Rate Limiting מבוזר עם Redis: אטומיות ו-Lua",
    intro: "על שרת אחד, rate limiter הוא counter בזיכרון. על 40 שרתים מאחורי load balancer, כל שרת רואה רק חלק מהבקשות, וה-counter צריך להיות משותף, אטומי ומהיר. כאן רוב המועמדים נופלים: הם יודעים להגיד 'Redis', אבל לא למה INCR ואחריו EXPIRE זה באג.",
    blocks: [
      text("הבעיה", `נניח limit של 100 בקשות לדקה ל-API key, ו-40 שרתים מאחורי load balancer שמפזר round robin.

- **limiter מקומי בכל שרת עם 100/min:** בפועל הלקוח מקבל עד 4,000 לדקה (100 × 40).
- **limiter מקומי עם 100/40 = 2.5 לכל שרת:** עובד רק אם הפיזור אחיד בדיוק. עם sticky sessions, keep-alive connections או מעט בקשות, לקוח אחד יכול לפגוע תמיד באותו שרת ולהיחסם אחרי 3 בקשות. וכשמוסיפים שרת ב-autoscaling, החשבון משתנה.
- **counter משותף (Redis):** מדויק, אבל כל בקשה משלמת round trip לרשת, ו-Redis הופך לרכיב קריטי במסלול הבקשה.

השאלות של השיעור: איך עושים את ה-counter המשותף נכון (אטומיות), מהר (latency), ומה עושים כשהוא לא מדויק או לא זמין.`),
      diagram("המבנה הבסיסי", `sequenceDiagram
  participant C as Client
  participant LB as Load Balancer
  participant S as Service instance
  participant R as Redis
  C->>LB: "GET /v1/url-check"
  LB->>S: "forward"
  S->>R: "EVALSHA token_bucket key cost now"
  R-->>S: "allowed, remaining, retry_after"
  alt allowed
    S-->>C: "200 + RateLimit headers"
  else rejected
    S-->>C: "429 + Retry-After"
  end`),
      text("Race condition: למה GET ואחריו SET זה באג", `הגרסה הנאיבית:

~~~
count = GET rl:key
if count < limit:
    SET rl:key count+1
    allow
~~~

שני שרתים קוראים \`count = 99\` באותו זמן, שניהם רואים 99 < 100, שניהם כותבים 100 ושניהם מאשרים. עברו 101 בקשות. תחת עומס גבוה על מפתח אחד, זה קורה כל הזמן. זו race condition קלאסית של read-modify-write.

**הפתרון הראשון: INCR.** \`INCR\` ב-Redis הוא אטומי: Redis מריץ פקודות אחת אחרי השנייה (ה-command execution הוא single-threaded), ולכן שני INCR לא יכולים לקרוא את אותו ערך. INCR מחזיר את הערך החדש, ואם הוא גדול מה-limit, דוחים.

~~~
count = INCR rl:key:window
if count == 1: EXPIRE rl:key:window 60
if count > limit: reject
~~~`),
      text("הבאג שמראיינים מחפשים: INCR ואחריו EXPIRE", `בקוד למעלה יש שתי פקודות נפרדות. אם השרת קורס, נקטע ברשת או מקבל timeout אחרי ה-INCR ולפני ה-EXPIRE, המפתח נשאר **בלי TTL לנצח**. ב-Fixed Window זה אומר שהלקוח ייחסם לתמיד אחרי שיגיע ל-limit. לחלופין, המפתח נשאר ולא נמחק, ו-Redis מתמלא.

**תיקונים:**
1. **Lua script** שמבצע את שתיהן אטומית (הכי נפוץ).
2. \`SET key 0 EX 60 NX\` ואחריו \`INCR\`: ה-SET יוצר את המפתח עם TTL רק אם הוא לא קיים, וה-INCR לא משנה TTL קיים.
3. **MULTI/EXEC** (transaction): מבצע את הפקודות יחד בלי התערבות של לקוחות אחרים. אבל אי אפשר לקבל החלטה באמצע לפי תוצאת INCR, כי התוצאות חוזרות רק בסוף.

**עוד מלכודת:** לא קוראים ל-\`EXPIRE\` על כל בקשה. ב-Fixed Window זה מאריך את החלון כל הזמן, ולקוח פעיל לא יתאפס לעולם.`),
      text("Lua scripts: אטומיות של לוגיקה שלמה", `Redis מריץ סקריפט Lua כיחידה אחת: אף פקודה של לקוח אחר לא רצה באמצע. כך אפשר לממש read-modify-write מלא, כמו Token Bucket, בלי race:

~~~lua
-- KEYS[1] = bucket key, ARGV = capacity, refill_per_sec, cost
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local cost     = tonumber(ARGV[3])
local t        = redis.call('TIME')            -- one clock: Redis's
local now      = t[1] + t[2] / 1000000

local state  = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(state[1]) or capacity
local ts     = tonumber(state[2]) or now

tokens = math.min(capacity, tokens + math.max(0, now - ts) * rate)
local allowed = tokens >= cost
if allowed then tokens = tokens - cost end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('EXPIRE', KEYS[1], math.ceil(capacity / rate) * 2)
local retry_after = allowed and 0 or (cost - tokens) / rate
return { allowed and 1 or 0, tokens, tostring(retry_after) }
~~~

**מה חשוב לדעת על Lua ב-Redis:**
- **הסקריפט חוסם את כל ה-shard בזמן שהוא רץ.** לכן הוא חייב להיות קצר: O(1), בלי לולאות על אוספים גדולים. סקריפט של 1ms על Redis שמקבל 50K פעולות בשנייה הוא אסון.
- **EVALSHA:** טוענים את הסקריפט פעם אחת (\`SCRIPT LOAD\`) ושולחים רק את ה-hash. חוסך bandwidth. אם מקבלים \`NOSCRIPT\` (למשל אחרי failover), טוענים מחדש.
- **Redis Cluster:** כל המפתחות שהסקריפט נוגע בהם חייבים להיות באותו hash slot. אחרת מקבלים \`CROSSSLOT\` error. משתמשים ב-hash tags: \`rl:{tenant42}:user7\` ו-\`rl:{tenant42}:total\` נוחתים על אותו slot כי רק מה שבתוך \`{}\` עובר hash.
- **השעון:** \`redis.call('TIME')\` בתוך הסקריפט נותן מקור זמן אחד, במקום שכל שרת אפליקציה ישלח את השעון שלו. בגרסאות ישנות של Redis היה צריך לשים לב לזה בגלל replication של סקריפטים. מ-Redis 5 ואילך ברירת המחדל היא effects replication, וזה תקין.`),
      check("ב-Redis Cluster, סקריפט Lua בודק גם limit ל-user וגם limit ל-tenant, עם המפתחות rl:user:7 ו-rl:tenant:42. מה יקרה?",
        ["יעבוד, Lua אטומי תמיד", "שגיאת CROSSSLOT, כי המפתחות כנראה ב-slots שונים. צריך hash tag כמו rl:{t42}:user:7 ו-rl:{t42}:total", "Redis יעתיק את המפתחות לאותו node", "רק המפתח הראשון ייבדק"], 1,
        "ב-Cluster, סקריפט רץ על node אחד, ולכן כל המפתחות שלו חייבים להיות באותו slot. hash tags פותרים את זה. המחיר: כל המפתחות של tenant אחד נוחתים על shard אחד, וזה יכול ליצור hot shard."),
      text("Latency: מה זה עולה לכל בקשה", `round trip ל-Redis באותו AZ: בערך 0.2–1ms. הסקריפט עצמו: מיקרו-שניות. ב-P99, עם תורים ו-GC, זה יכול להגיע לכמה ms. לבקשה שכל התקציב שלה 20ms, זה מקובל.

**איך מקטינים:**
- **Connection pool עם pipelining.** לא פותחים connection לכל בקשה.
- **Redis באותו AZ** (או replica קרובה לקריאות, אם מקבלים stale).
- **Timeout קצר מאוד** על הקריאה (2–5ms) ומדיניות ברורה כשהוא פג (שיעור 4).
- **ביצוע במקביל:** שולחים את בדיקת ה-limit יחד עם תחילת העבודה, ומבטלים אם נדחתה. מתאים רק כשהעבודה זולה ולא משנה מצב.
- **Local + Global hybrid** (הסעיף הבא).`),
      text("Local + Global hybrid: לא כל בקשה חייבת ללכת ל-Redis", `כשהדיוק המלא לא הכרחי, אפשר לחסוך את ה-round trip ברוב הבקשות:

1. **Local batching / leasing:** כל שרת "לוקח" מ-Redis מנה של tokens (למשל 10% מהמכסה, או 50 tokens), ומשרת ממנה מהזיכרון. כשהמנה נגמרת, הוא מבקש עוד. מספר הקריאות ל-Redis קטן פי 50. המחיר: tokens שנשארו בשרת שנפל אובדים, והחלוקה פחות הוגנת בין שרתים.
2. **Async sync:** כל שרת סופר מקומית ומדווח ל-Redis כל 100–500ms, ומקבל בחזרה את הסכום הגלובלי. ה-limit מתעדכן באיחור קטן, ואפשרית חריגה בגודל (קצב × זמן הסנכרון × מספר השרתים). כך עובדים הרבה limiters ב-edge, כולל רכיבים ב-Envoy.
3. **Local pre-filter:** limiter מקומי גס וזול (למשל פי 2 מה-limit לשרת) שעוצר הצפות לפני שבכלל פונים ל-Redis. Redis מטפל בדיוק.

**איך מחליטים:** "האם חריגה של 5% מה-limit למשך שנייה מזיקה?" ל-API ציבורי, כמעט אף פעם. ל-OTP או ל-login, כן, ושם משלמים את ה-round trip.`),
      example("דוגמה: 40 שרתים, 30K RPS, limit לפי API key", `**נתונים (הנחות תכנון):** 30K RPS בשיא, 200K API keys פעילים ביום, רוב הלקוחות קטנים, ו-20 לקוחות ענקיים שמייצרים 40% מהתעבורה.

**החלטה:**
- Token Bucket ב-Lua, מפתח \`rl:{apikey}\`, שעון של Redis, TTL קצר.
- 30K בדיקות בשנייה = 30K הרצות סקריפט. Redis node אחד עומד בזה (סדר גודל של 100K פעולות פשוטות בשנייה, וסקריפט קצר הוא כמה פעולות), אבל זה בלי מרווח. מתכננים Redis Cluster עם 3 shards ו-replica לכל אחד.
- ל-20 הלקוחות הענקיים: lease של tokens לכל שרת (שיעור 4 מרחיב על hot keys), אחרת מפתח אחד מקבל 12K פעולות בשנייה על shard אחד.
- Timeout של 3ms על קריאת Redis. כשהוא פג: fail open עם limiter מקומי שמרני.

**מה מראים בראיון:** מספר (30K/s), צוואר בקבוק צפוי (hot key), ומדיניות כשל. שלושה משפטים שמבדילים תשובה של Senior.`),
      text("Edge cases ותרחישי כשל", `- **Retry של הקריאה ל-Redis:** אם הסקריפט רץ ו-Redis החזיר תשובה שאבדה ברשת, retry יוריד token פעמיים. לרוב זה מקובל (הלקוח נחסם קצת מוקדם). אם לא, מוסיפים request id ו-dedup קצר בתוך הסקריפט.
- **Failover של Redis:** replication ב-Redis היא אסינכרונית. אחרי failover, ה-replica שעלתה אולי לא ראתה את הכתיבות האחרונות. ה-counters "חוזרים אחורה" ולקוחות מקבלים קצת יותר מכסה. בדרך כלל מקבלים את זה, כי rate limiting סובל חוסר דיוק קטן.
- **Hot shard בגלל hash tags:** כל המפתחות של tenant ענק על slot אחד.
- **Lua איטי:** סקריפט שעושה \`ZRANGE\` על sorted set ענק (Sliding Log) חוסם את כל ה-shard. בודקים בקוד ש-O(1) נשמר, ומודדים עם SLOWLOG.
- **Eviction:** אם Redis מגיע ל-maxmemory עם מדיניות \`allkeys-lru\`, הוא ימחק counters, וזה "משחרר" לקוחות חסומים. מגדירים זיכרון ו-policy בהתאם, ושמים את ה-limiter על Redis נפרד מ-cache כללי.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "יש לכם 40 שרתים. איך מממשים limit של 100 לדקה ללקוח?"

> **חלשה:** "שומרים counter ב-Redis. כל בקשה עושה INCR, ואם עבר 100 דוחים. מוסיפים EXPIRE של דקה."

נכון בכיוון, אבל לא מזהה את ה-race של INCR ו-EXPIRE, לא מדבר על latency, ולא אומר מה קורה כש-Redis איטי.

> **חזקה:** "limiter מקומי לא יעבוד, כי ה-LB מפזר, אז צריך state משותף. אשתמש ב-Redis עם Lua script שמבצע את כל הלוגיקה אטומית, עם השעון של Redis, כדי שלא יהיו race conditions בין שרתים ולא יישאר מפתח בלי TTL. ב-Cluster אדאג שהמפתחות של בקשה אחת יהיו באותו slot. כל בקשה משלמת round trip של פחות ממילישנייה. אם זה יקר מדי, או שיש לקוחות ענקיים, אעבור ל-hybrid: lease של tokens לכל שרת. על הקריאה ל-Redis יהיה timeout של כמה מילישניות ומדיניות כשל מוגדרת מראש."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · למה limiter בזיכרון של כל שרת לא מספיק?", a: "כל שרת רואה רק חלק מהתעבורה. עם N שרתים הלקוח מקבל עד N × limit. חלוקה של limit/N תלויה בפיזור אחיד, שלא קיים עם sticky connections, ומשתנה עם autoscaling." },
        { q: "2 · מה הבעיה ב-INCR ואחריו EXPIRE, ואיך מתקנים?", a: "שתי פקודות נפרדות. כשל ביניהן משאיר מפתח בלי TTL, והלקוח נחסם לתמיד ב-Fixed Window. תיקון: Lua script, או SET key 0 EX ttl NX ואחריו INCR. בנוסף, לא קוראים ל-EXPIRE בכל בקשה, כי זה מאריך את החלון." },
        { q: "3 · למה Lua script אטומי, ומה המחיר?", a: "Redis מריץ פקודות באופן סדרתי, וסקריפט רץ כיחידה אחת בלי פקודות אחרות באמצע. המחיר: בזמן הריצה הוא חוסם את כל ה-shard, ולכן חייב להיות קצר ו-O(1). ב-Cluster כל המפתחות חייבים להיות באותו slot." },
        { q: "4 · מה זה hash tag ב-Redis Cluster, ומה הסיכון שלו?", a: "רק החלק שבתוך {} נכנס ל-hash, כך שכמה מפתחות נוחתים על אותו slot ואפשר להשתמש בהם יחד בסקריפט. הסיכון: אם ה-tag הוא tenant ענק, כל העומס שלו על shard אחד, וזה hot shard." },
        { q: "5 · איך מקטינים את העומס על Redis כש-90% מהבקשות הן של לקוחות שרחוקים מה-limit?", a: "Hybrid: limiter מקומי שמטפל ברוב הבקשות, עם lease של tokens או סנכרון תקופתי ל-Redis. חריגה מקסימלית בערך quota_per_lease × שרתים, או rate × sync_interval × שרתים. מקובל ל-API ציבורי, לא ל-login." },
        { q: "6 · אחרי failover של Redis, לקוחות עוברים את ה-limit לכמה שניות. למה, והאם זה בעיה?", a: "Replication ב-Redis אסינכרונית, וה-replica שקודמה לא קיבלה את הכתיבות האחרונות. ה-counters ירדו. ל-rate limiting זה בדרך כלל מקובל (חוסר דיוק זמני). אם לא, צריך WAIT (סינכרוני חלקי, יקר) או store אחר. כדאי להגיד את זה במפורש: זו בחירה, לא באג." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'ה-P99 של ה-API עלה מ-18ms ל-40ms אחרי שהוספתם את ה-limiter. Redis CPU על 85%. מה בודקים קודם?'",
          choices: [
            { label: "SLOWLOG ו-latency של Redis: האם יש סקריפט או פקודה איטית, ו-hot key על shard אחד", outcome: "נכון. Redis מריץ פקודות סדרתית. פקודה אחת של 2ms או shard אחד עמוס מעכבים את כולם. בודקים את ה-CPU לפי shard, את ה-SLOWLOG ואת המפתחות החמים (redis-cli --hotkeys, או metrics לפי prefix).", good: true },
            { label: "להוסיף עוד שרתי אפליקציה", outcome: "יותר שרתים ישלחו יותר בקשות ל-Redis, שכבר עמוס. זה מחמיר.", good: false },
            { label: "להעביר את ה-limiter ל-DB", outcome: "DB יהיה איטי עוד יותר לפעולות כאלה. קודם מאבחנים, אחר כך מחליטים.", good: false },
          ] },
        { situation: "מצאתם: לקוח אחד מייצר 15K פעולות בשנייה על מפתח אחד. מה עושים?",
          choices: [
            { label: "Lease: כל שרת לוקח מנה של tokens של הלקוח ומשרת מהזיכרון, ופונה ל-Redis רק כשהמנה נגמרת", outcome: "נכון. מספר הפעולות על המפתח יורד פי גודל המנה. המחיר: חוסר דיוק קטן ו-tokens שאובדים כששרת נופל. ללקוח ענק זה הטרייד-אוף הנכון.", good: true },
            { label: "להעביר את הלקוח ל-Redis משלו", outcome: "מעביר את הבעיה בלי לפתור אותה. עדיין 15K פעולות על מפתח אחד. זה יכול להתאים כשלב ביניים, אבל לא כפתרון.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- מבוזר = state משותף. Redis, כי הוא מהיר, אטומי ופשוט.
- GET+SET = race. INCR אטומי, אבל INCR ואחריו EXPIRE = מפתח בלי TTL. פותרים ב-Lua או SET NX EX.
- Lua אטומי וחוסם את ה-shard. קצר, O(1), שעון של Redis, ומפתחות באותו slot (hash tags).
- כל בקשה = round trip. מקטינים עם pool, AZ קרוב, timeout קצר ו-hybrid (lease או סנכרון).
- failover = counters חוזרים אחורה. זה חוסר דיוק מקובל, ואומרים את זה בקול.`),
    ],
    takeaways: [
      "Race condition של read-modify-write נפתרת באטומיות בצד של Redis: INCR, או Lua לכל הלוגיקה.",
      "INCR ואחריו EXPIRE כשתי פקודות הוא באג קלאסי: כשל ביניהן משאיר מפתח בלי TTL.",
      "Lua חוסם את ה-shard. חייב להיות O(1), עם המפתחות באותו slot ושעון של Redis.",
      "Hybrid (lease או סנכרון תקופתי) מחליף דיוק בעומס ו-latency, ומתאים ל-hot keys ול-API ציבורי.",
    ],
    interview_tips: [
      "הזכירו את ה-race של GET/SET ואת הבאג של INCR/EXPIRE לפני שהמראיין שואל. זה מראה ניסיון.",
      "אמרו מספרים: round trip של פחות מ-1ms, 30K בדיקות בשנייה, כמה shards.",
      "תמיד סיימו ב: 'ומה קורה כש-Redis איטי או נופל?' ותנו את התשובה שלכם בעצמכם.",
    ],
    test: quizTest([
      mcq("שני שרתים מריצים במקביל GET (מקבלים 99), בודקים < 100, ומריצים SET 100. limit = 100. מה קרה?", ["Redis דחה את אחד ה-SET", "עברו 101 בקשות בגלל race condition", "המפתח נמחק", "שתי הבקשות נדחו"], 1, "read-modify-write לא אטומי. שניהם ראו 99. INCR או Lua פותרים את זה."),
      mcq("הקוד מריץ INCR ואם התוצאה היא 1 מריץ EXPIRE 60. השרת קרס מייד אחרי ה-INCR הראשון. מה המצב?", ["המפתח יפוג אחרי 60 שניות", "המפתח נשאר בלי TTL והלקוח עלול להיחסם לתמיד אחרי שיגיע ל-limit", "Redis מוסיף TTL אוטומטית", "ה-INCR בוטל"], 1, "EXPIRE לא רץ, ולא ירוץ שוב כי הספירה כבר לא 1. הפתרון: Lua או SET NX EX."),
      mcq("למה חשוב שסקריפט Lua של ה-limiter יהיה O(1)?", ["כי Lua לא תומך בלולאות", "כי Redis מריץ אותו כיחידה אחת וחוסם את כל הפקודות האחרות על ה-shard", "כי EVALSHA מוגבל בגודל", "כי replication לא עובד עם לולאות"], 1, "אטומיות = חסימה. סקריפט איטי מעכב כל לקוח אחר של אותו shard."),
      mcq("limit גלובלי ל-tenant ו-limit ל-user באותו סקריפט ב-Redis Cluster. מה נדרש?", ["שני סקריפטים נפרדים בלי קשר", "hash tag משותף כמו {tenant42} בשני המפתחות", "MULTI/EXEC בין nodes", "replica נוספת"], 1, "סקריפט רץ על node אחד. המפתחות חייבים להיות באותו slot."),
      mcq("API ציבורי, 30K RPS, רוב הלקוחות רחוקים מה-limit, ו-latency חשוב מאוד. מה האופטימיזציה הנכונה?", ["להעביר את ה-limiter ל-DB", "Hybrid: limiter מקומי עם lease של tokens או סנכרון תקופתי, וקבלת חריגה קטנה", "Sliding Log לכולם", "לבטל את ה-limiter"], 1, "חוסר דיוק קטן תמורת הרבה פחות round trips. ל-login לא הייתי עושה את זה."),
    ],
    "הסבירו במילים שלכם: למה limiter מבוזר צריך אטומיות בצד של Redis, מה בדיוק השתבש ב-INCR ואחריו EXPIRE, ואיך Lua פותר את זה. מה המחיר של Lua, ומה תעשו אם לקוח אחד מייצר 15K פעולות בשנייה על מפתח אחד?",
    "תשובה חזקה: (1) race של read-modify-write בין שרתים, עם דוגמה; (2) INCR+EXPIRE = שתי פקודות. כשל ביניהן משאיר מפתח בלי TTL. תיקון ב-Lua או SET NX EX; (3) Lua רץ כיחידה אחת, אבל חוסם את ה-shard, ולכן O(1). ב-Cluster: אותו slot (hash tags) ושעון של Redis; (4) hot key: lease/batching של tokens לכל שרת, או פיצול המפתח, וההכרה בחוסר הדיוק שזה יוצר. ניקוד נמוך לתשובה שאומרת רק 'Redis אטומי' בלי להסביר."),
  }),

  "rl-scale-failure": lesson({
    title: "Redis תחת עומס וכשל: Hot Keys, Fail Open/Closed ו-Multi-region",
    intro: "השאלה שמבדילה Mid מ-Senior בראיון rate limiter היא כמעט תמיד: 'ומה קורה כש-Redis נופל?'. בשיעור הזה: איך Redis הופך לצוואר בקבוק, איך מגדילים אותו, ואיך מחליטים מראש מה קורה כשהוא לא זמין, גם בתוך region אחד וגם בין regions.",
    blocks: [
      text("הבעיה", `ה-limiter נמצא במסלול של **כל** בקשה. לכן:
- אם הוא איטי, כל ה-API איטי.
- אם הוא נופל, צריך להחליט אם כל ה-API נופל (fail closed) או ממשיך בלי הגנה (fail open).
- אם יש מפתח אחד חם, shard אחד של Redis עמוס בזמן ששאר ה-shards רגועים.

Redis הוא single-threaded בביצוע פקודות (Redis 6+ הוסיף I/O threads לרשת, אבל הביצוע עצמו נשאר על thread אחד). המשמעות: יש תקרה לכל shard, ופקודה איטית אחת מעכבת את כולם.`),
      text("Hot Keys ו-Bottlenecks ב-Redis", `**Hot key** = מפתח אחד שמקבל חלק לא פרופורציונלי מהפעולות. ב-rate limiter זה כמעט תמיד לקוח ענק, או limit גלובלי (\`rl:global:url-check\`) שכל בקשה נוגעת בו.

**למה זה בעיה:** מפתח אחד נמצא על shard אחד. הוספת shards לא עוזרת לו. אם shard מטפל ב-80K פעולות בשנייה ומפתח אחד מייצר 60K, ה-shard הזה ב-75% בגלל לקוח אחד.

**איך מזהים:** CPU לא אחיד בין shards; \`redis-cli --hotkeys\` (דורש LFU policy); metrics באפליקציה לפי prefix של המפתח; ו-latency גבוה רק לחלק מהבקשות.

**פתרונות:**
1. **Lease/batching מקומי** (משיעור 3): השרת לוקח N tokens בבת אחת. העומס על המפתח יורד פי N.
2. **פיצול המפתח (key splitting):** \`rl:{bigcust}:0\` עד \`rl:{bigcust}:9\`, כל אחד עם 1/10 מה-limit, וכל בקשה בוחרת אחד באקראי. עכשיו הם על shards שונים (כל אחד עם hash tag אחר). המחיר: החלוקה אקראית, ולקוח יכול להיחסם על sub-key מלא כשאחר ריק. מקובל עם הרבה בקשות.
3. **Limit גלובלי כ-local:** limit גלובלי של המערכת לא צריך להיות counter אחד ב-Redis. מחלקים אותו בין השרתים (total / N) ומעדכנים את N עם ה-autoscaling, או משתמשים ב-load shedding מקומי לפי מצב השרת.
4. **Replica לקריאות:** לא עוזר ל-limiter, כי כל בדיקה גם כותבת.`),
      text("Sharding ו-Replication", `**Redis Cluster:** 16,384 hash slots מחולקים בין ה-primaries. הלקוח (smart client) יודע איזה slot נמצא על איזה node. הוספת node מעבירה slots, ומפתחות זזים איתם.

**Replication:** לכל primary יש replica (או יותר). ה-replication אסינכרונית. ב-failover, replica מקודמת אוטומטית (ב-Cluster או עם Sentinel) תוך שניות. בזמן הזה:
- הכתיבות האחרונות שלא הגיעו ל-replica **אובדות**. counters חוזרים קצת אחורה.
- יש חלון של כמה שניות שבו ה-shard לא זמין לכתיבה.

**לגבי rate limiter:** בדרך כלל לא צריך durability. אם כל ה-counters נמחקו, הלקוחות מקבלים מכסה מלאה לכמה שניות. לכן:
- persistence (AOF/RDB) לא קריטי, ולפעמים מכבים אותו בשביל ביצועים.
- מעדיפים Redis נפרד ל-limiter ולא את ה-cache הכללי, כדי ש-eviction של cache לא ימחק counters, ושעומס על ה-cache לא יאט את ה-limiter.
- ב-AWS: ElastiCache/MemoryDB עם Cluster mode, Multi-AZ ו-replica בכל AZ.

**כמה shards?** מחשבים: RPS × פעולות לבקשה ÷ מה ש-shard עומד בו בבטחה (נניח 50% מהמקסימום). 30K × 1 סקריפט ÷ ~40K = 1 shard, אבל מתכננים 3 בשביל hot keys, failover ו-peak פי 2.`),
      text("מה קורה כש-Redis נופל: Fail Open מול Fail Closed", `| | **Fail Open** | **Fail Closed** |
|---|---|---|
| ההתנהגות | בלי limiter, כל הבקשות עוברות | כל הבקשות שתלויות ב-limiter נדחות |
| הסיכון | abuse, עלויות, עומס על downstream בדיוק כשמשהו כבר שבור | outage מלא בגלל רכיב עזר |
| מתי | API עם ערך גבוה למשתמש, כשהנזק מעבירת limit נמוך ומוגבל בזמן | פעולות רגישות: login, OTP, שליחת SMS, פעולות שעולות כסף אמיתי |

**התשובה החזקה היא לא לבחור אחד באופן עיוור, אלא degraded mode:**
- **Fallback ל-limiter מקומי שמרני:** כל שרת אוכף limit/N בזיכרון (עם N לפי מספר השרתים). פחות מדויק, אבל עדיין מגן מלקוח שהשתגע.
- **Circuit breaker סביב Redis:** אחרי כמה timeouts מפסיקים לפנות ל-Redis לכמה שניות (לא מוסיפים latency של timeout לכל בקשה), ואז בודקים שוב.
- **Timeout קצר מאוד:** 2–5ms. Redis "איטי" מסוכן יותר מ-Redis "למטה", כי בלי timeout כל בקשה מחכה ושרתי האפליקציה נחנקים.
- **Load shedding מקומי** כרשת ביטחון: גם בלי limiter, שרת שעמוס מעבר לסף זורק בקשות.
- **Metrics ו-alert:** "limiter in degraded mode" הוא אירוע שצריך לראות.

**במוצר אבטחה (היפותטי):** בבדיקת URL מהתוסף, fail open עם limiter מקומי, כי משתמש בלי הגנה גרוע יותר ממשתמש שקיבל עוד כמה בקשות. ב-login לפורטל ובשליחת OTP, fail closed (אולי עם הודעה ברורה), כי שם ה-limiter הוא בקרת אבטחה.`),
      diagram("זרימת החלטה כש-Redis לא עונה", `flowchart TD
  A["Request"] --> B{"Breaker open?"}
  B -- "yes" --> L["Local fallback limiter"]
  B -- "no" --> C["Call Redis, timeout 3ms"]
  C -- "ok" --> D{"Allowed?"}
  C -- "timeout or error" --> E["Count failure, maybe open breaker"]
  E --> F{"Endpoint policy"}
  F -- "fail open" --> L
  F -- "fail closed" --> X["Reject 503"]
  L --> D
  D -- "yes" --> OK["Serve"]
  D -- "no" --> R["429 + Retry-After"]`),
      text("Multi-region Rate Limiting ו-Consistency", `נניח שהמערכת רצה ב-us-east, eu-west ו-ap-south, ולקוח B2B שולח מכל ה-regions. ה-limit שלו 10K RPS **בסך הכול**.

**אופציה 1: Redis מרכזי אחד.** מדויק. אבל בקשה מ-ap-south משלמת round trip של 100–200ms לבדיקת limit. כמעט תמיד לא מקובל.

**אופציה 2: מכסה סטטית לכל region.** 10K מחולקים לפי התעבורה הצפויה (5K/3K/2K). אין תקשורת בין regions. הבעיה: אם הלקוח מעביר תעבורה ל-region אחד, הוא נחסם שם בזמן שיש לו מכסה פנויה במקום אחר.

**אופציה 3: מכסה מקומית + סנכרון אסינכרוני.** כל region אוכף מקומית ומפרסם כל שנייה כמה הוא צרך. כל region מחשב את המכסה שלו לפי הצריכה הגלובלית, ומחלק מחדש. מגיבים לשינוי תוך כמה שניות. חריגה אפשרית בגודל (קצב × זמן סנכרון). זו פשרה של **eventual consistency** מודעת.

**אופציה 4: CRDT counters.** כל region מחזיק counter משלו, והמיזוג הוא סכום (G-Counter/PN-Counter). Redis Enterprise Active-Active תומך בזה. מקבלים מיזוג בלי התנגשויות, אבל עדיין לא limit מדויק ברגע נתון.

**איך לנסח בראיון:** "limit גלובלי מדויק בין regions דורש תיאום סינכרוני, שעולה latency של עשרות עד מאות ms לכל בקשה. לרוב הלקוחות חריגה קטנה וזמנית מה-limit לא מזיקה, אז הייתי בוחר מכסות מקומיות עם סנכרון אסינכרוני ומחלק אותן מחדש לפי השימוש. רק בבקרות אבטחה, כמו ניסיונות login על אותו חשבון, הייתי מתאם יותר קפדנית, ובדרך כלל זה גם קל יותר, כי אפשר לנתב את כל הבקשות של חשבון ל-region הבית שלו."`),
      check("ה-limiter של endpoint שליחת OTP ב-SMS לא מצליח להגיע ל-Redis כבר 30 שניות. מה ההתנהגות הנכונה?",
        ["Fail open: לא חוסמים משתמשים", "Fail closed (או limiter מקומי קפדני מאוד), כי כל SMS עולה כסף ו-SMS pumping הוא הונאה נפוצה", "לנסות שוב את Redis בלולאה עד שיענה", "להעביר את הבקשות ל-region אחר בלי limit"], 1,
        "כאן ה-limiter הוא בקרת אבטחה ועלות. fail open פותח דלת להונאה (SMS pumping). לולאת retry תחנק את השרתים."),
      example("דוגמה: הכשל שקרה בשלב הכי גרוע", `**תרחיש (היפותטי):** בשעת שיא, shard של Redis נכנס ל-failover. 6 שניות בלי כתיבות.

**מה קרה במערכת בלי תכנון:** ה-client של Redis מחכה ל-timeout ברירת מחדל של 1 שנייה. כל בקשה ל-API מחכה שנייה. thread pools מתמלאים, ה-health checks של ה-LB נכשלים, ה-instances מוצאים מהסבב, ושאר ה-instances מקבלים יותר עומס. outage של 4 דקות בגלל failover של 6 שניות.

**מה קרה במערכת עם תכנון:**
- timeout של 3ms. אחרי 20 כשלים ב-100ms ה-circuit breaker נפתח.
- url-check ממשיך עם limiter מקומי (limit/N), latency לא משתנה.
- login נדחה עם 503 ו-Retry-After של 10 שניות. רוב המשתמשים לא מרגישים.
- alert "limiter degraded" ב-Slack. אחרי 6 שניות, half-open, ו-Redis חוזר.

**הלקח לראיון:** "Redis איטי מסוכן יותר מ-Redis למטה. timeout קצר ו-breaker הם חלק מהעיצוב של ה-limiter, לא תוספת."`),
      text("Edge cases ותרחישי כשל", `- **Thundering herd אחרי התאוששות:** כשה-breaker נסגר, כל השרתים פונים ל-Redis בבת אחת, ואולי עם מפתחות ריקים. half-open הדרגתי ו-jitter.
- **Limiter מקומי אחרי autoscaling:** limit/N עם N ישן נותן מכסה לא נכונה. N צריך להגיע מ-service discovery או מקונפיג דינמי.
- **Split brain בין regions:** אם הסנכרון בין regions נקטע, כל region ממשיך עם המכסה האחרונה שלו. מגבילים כמה זמן מותר לעבוד ככה לפני שמקטינים את המכסה.
- **Failover שמחזיר counters:** לקוח שנחסם מקבל מכסה מלאה. ל-login זה אומר עוד כמה ניסיונות לתוקף. אם זה קריטי, נועלים בנוסף ב-DB (נעילת חשבון אחרי N כישלונות), שהוא durable.
- **Memory:** מיליוני מפתחות עם TTL. מודדים: מפתח Token Bucket עם hash של שני שדות הוא בערך 100 בתים. 5M מפתחות = כחצי GB. בסדר, אבל צריך לדעת.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "ומה קורה כש-Redis נופל?"

> **חלשה:** "יש replica, אז זה לא קורה." או: "אז נחסום את כולם, ליתר ביטחון."

> **חזקה:** "קודם, failover לוקח כמה שניות ומאבד כתיבות אחרונות, וזה מקובל ל-limiter. הסכנה האמיתית היא Redis איטי, אז יש timeout של כמה מילישניות ו-circuit breaker, כדי שהתלות לא תפיל את ה-API. ההתנהגות בזמן הזה מוגדרת לכל endpoint: ב-API של הלקוחות fail open עם limiter מקומי שמרני, כדי לא להפסיק את ההגנה למשתמשים. ב-login וב-OTP fail closed, כי שם ה-limiter הוא בקרת אבטחה. ובכל מקרה יש load shedding מקומי ו-alert על degraded mode."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · למה Redis איטי מסוכן יותר מ-Redis שנפל?", a: "כשל מהיר (connection refused) מחזיר שליטה מייד. איטיות גורמת לכל בקשה לחכות ל-timeout, threads ו-connections מתמלאים, ו-health checks נכשלים. כך תלות עזר מפילה את כל השירות. לכן timeout קצר ו-circuit breaker." },
        { q: "2 · מתי fail open ומתי fail closed? תנו דוגמה לכל אחד.", a: "Fail open כשהשירות חשוב יותר מהגנה זמנית, והנזק מחריגה מוגבל (API ציבורי, בדיקת URL). Fail closed כשה-limiter הוא בקרת אבטחה או עלות (login, OTP, SMS, תשלום). הכי טוב: degraded mode עם limiter מקומי שמרני." },
        { q: "3 · מה זה hot key, איך מזהים, ומה הפתרונות?", a: "מפתח שמקבל חלק לא פרופורציונלי מהפעולות, ולכן shard אחד עמוס. מזהים לפי CPU לא אחיד, --hotkeys, ו-metrics לפי prefix. פתרונות: lease/batching מקומי, פיצול ל-sub-keys עם hash tags שונים, ו-limit גלובלי שמחולק לשרתים במקום counter אחד." },
        { q: "4 · למה לא לשים את ה-limiter על אותו Redis של ה-cache?", a: "Eviction של cache (allkeys-lru) ימחק counters ו'ישחרר' לקוחות. עומס של cache (פקודות כבדות, מפתחות גדולים) יעלה את ה-latency של ה-limiter. ודרישות הזמינות שונות. בדרך כלל מפרידים." },
        { q: "5 · איך מממשים limit גלובלי ללקוח שמגיע מ-3 regions?", a: "Redis מרכזי = latency בין regions, לא מקובל. מכסה סטטית לכל region = לא גמיש. מקובל: מכסה מקומית לכל region וסנכרון אסינכרוני כל שנייה עם חלוקה מחדש, ומקבלים חריגה קטנה (eventual consistency). אפשרות נוספת: CRDT counters. לבקרות אבטחה: ניתוב ל-home region." },
        { q: "6 · אחרי failover, לקוחות שנחסמו מקבלים שוב מכסה מלאה. מתי זה בעיה ומה עושים?", a: "בעיה כשה-limiter הוא בקרת אבטחה (brute force על login). פתרון: בקרה durable נוספת, כמו נעילת חשבון ב-DB אחרי N כישלונות, או counters של אבטחה ב-store עם replication סינכרונית. ל-API רגיל מקבלים את זה כחוסר דיוק זמני." },
      ]),
      scenario("שאלות המשך: המראיין משנה דרישות", [
        { situation: "המראיין: 'עכשיו ה-limit צריך להיות מדויק, כי הוא קשור לחיוב. לקוח משלם על כל בקשה מעל המכסה.' מה משתנה?",
          choices: [
            { label: "משאירים את Redis כמו שהוא, הוא מספיק מדויק", outcome: "ל-rate limiting כן, לחיוב לא. failover מאבד counters, וזה כסף. צריך מקור durable.", good: false },
            { label: "מפרידים: Redis ממשיך לאכוף בזמן אמת, ומונה החיוב נבנה מ-log durable של בקשות (stream → aggregation ב-DB), שמתעדכן באיחור", outcome: "נכון. אכיפה ומדידה לחיוב הן שתי מערכות עם דרישות שונות: אחת מהירה ומקבלת חוסר דיוק, השנייה מדויקת ו-durable ומקבלת איחור. ערבוב שלהן מקלקל את שתיהן.", good: true },
          ] },
        { situation: "המראיין: 'התנועה גדלה פי 10, ל-300K RPS.' מה הצוואר הבקבוק הראשון ב-limiter?",
          choices: [
            { label: "הרשת בין השרתים ל-Redis, ו-hot keys. צריך hybrid מקומי לרוב הבקשות ועוד shards", outcome: "נכון. 300K סקריפטים בשנייה = הרבה shards, ו-hot keys גדלים יחד עם הלקוחות. Hybrid (lease) מוריד את רוב הקריאות, ומשאירים Redis לסנכרון.", good: true },
            { label: "ה-CPU של שרתי האפליקציה", outcome: "יגדל, אבל זה scaling אופקי פשוט. החלק שלא מתרחב לבד הוא ה-state המשותף.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- Redis single-threaded בביצוע: shard = תקרה. hot key לא נפתר בהוספת shards.
- Hot key → lease מקומי, פיצול ל-sub-keys, limit גלובלי מחולק לשרתים.
- Replication אסינכרונית: failover מאבד כתיבות. ל-limiter זה מקובל, לחיוב לא.
- Redis איטי מסוכן מנפילה: timeout של כמה ms, circuit breaker, degraded mode.
- Fail open ל-API של ערך, fail closed לבקרות אבטחה ועלות, וכמעט תמיד limiter מקומי באמצע.
- Multi-region: מכסות מקומיות + סנכרון אסינכרוני. מדויק = latency.`),
    ],
    takeaways: [
      "הכשל המסוכן הוא איטיות, לא נפילה: timeout קצר ו-circuit breaker הם חלק מה-limiter.",
      "מדיניות כשל לכל endpoint: fail open עם limiter מקומי ל-API, fail closed ל-login/OTP/עלויות.",
      "Hot keys נפתרים בצמצום הפעולות על המפתח (lease, פיצול), לא בעוד shards.",
      "בין regions: limit מדויק = latency סינכרוני. ברירת מחדל: מכסה מקומית וסנכרון אסינכרוני.",
    ],
    interview_tips: [
      "אמרו 'Redis איטי מסוכן יותר מ-Redis למטה' ותסבירו למה. זה משפט שמראיינים זוכרים.",
      "תנו מדיניות כשל שונה לשני endpoints שונים. זה מראה שאתם מבינים שזה החלטה עסקית.",
      "בשאלת multi-region, אמרו במפורש: 'אני בוחר eventual consistency כאן, והמחיר הוא חריגה של בערך X'.",
    ],
    test: quizTest([
      mcq("ל-client של Redis יש timeout ברירת מחדל של שנייה. Redis נתקע ל-10 שניות. מה הסיכון הגדול ביותר?", ["אובדן counters", "כל בקשה ל-API מחכה שנייה, ה-pools מתמלאים ו-health checks נכשלים: outage מלא", "Redis יימחק", "לקוחות יקבלו 429"], 1, "תלות איטית בלי timeout קצר מפילה את השירות. timeout של כמה ms ו-breaker."),
      mcq("לקוח אחד מייצר 70% מהפעולות על shard אחד. הוספתם 3 shards. מה קרה?", ["העומס התחלק", "כלום, המפתח שלו עדיין על shard אחד", "Redis פיצל את המפתח אוטומטית", "ה-latency עלה לכולם"], 1, "מפתח הוא היחידה. צריך lease מקומי או פיצול המפתח."),
      mcq("ה-limiter של API ציבורי לבדיקת URL לא זמין. מה ההתנהגות המומלצת?", ["Fail closed: 503 לכולם", "Fail open מוחלט בלי שום הגבלה", "Fail open עם limiter מקומי שמרני (limit/N), circuit breaker ו-alert", "לנסות שוב את Redis עד שיצליח"], 2, "degraded mode: ממשיכים לשרת, ועדיין מגבילים לקוח שהשתגע."),
      mcq("limit של 10K RPS ללקוח שמגיע מ-3 regions, latency חשוב. מה הגישה המקובלת?", ["Redis אחד ב-us-east לכולם", "מכסה מקומית לכל region עם סנכרון אסינכרוני וחלוקה מחדש", "בלי limit בין regions", "Sliding Log גלובלי"], 1, "מדויק = round trip בין regions. eventual consistency מודעת היא הפשרה הנכונה."),
      mcq("למה persistence (AOF) של Redis ל-limiter הוא בדרך כלל לא קריטי?", ["כי Redis לא תומך ב-AOF בקלאסטר", "כי אובדן counters רק נותן ללקוחות מכסה מלאה לזמן קצר, וזה מקובל", "כי AOF מוחק מפתחות", "כי TTL לא עובד עם AOF"], 1, "ל-rate limiting מספיק state זמני. אם יש דרישת דיוק (חיוב), זו מערכת נפרדת."),
    ],
    "מראיין שואל: 'ה-Redis של ה-rate limiter נופל באמצע שעת שיא. ספר לי מה קורה במערכת שלך, שנייה אחרי שנייה, ומה החלטת מראש.' ענו במילים שלכם, כולל ההבדל בין שני endpoints שונים.",
    "תשובה חזקה: (1) failover של כמה שניות, כתיבות אחרונות אובדות, וזה מקובל; (2) הסכנה: איטיות. timeout של כמה ms ו-circuit breaker, כדי שה-API לא יחכה; (3) מדיניות לכל endpoint: fail open עם limiter מקומי ל-API של ערך, fail closed ל-login/OTP/עלות, עם נימוק; (4) alert/metrics על degraded mode; (5) התאוששות: half-open הדרגתי, הימנעות מ-thundering herd; (6) בונוס: load shedding מקומי כרשת ביטחון, ובקרה durable נוספת לאבטחה. ניקוד נמוך ל'יש replica אז לא קורה כלום' או לבחירה אחת לכל המערכת בלי נימוק."),
  }),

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
