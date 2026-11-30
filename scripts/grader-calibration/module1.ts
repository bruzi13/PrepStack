// Calibration set for the grader (content/GRADER-SPEC.md, section 7): for each Rate Limiting lesson, a strong, a
// medium and a weak answer to the written exercise, with the score range the grader should land in.
// "medium" is the case the spec was written for: good, reasoned choices with one explicit item missing. It must land
// at about 70, not around 40. "partial" answers leave two or more items out entirely and land in 50-69.
// First real run (2026-12-01): 12 of 15 in range; the three misses were partial answers labeled "medium". Relabeled,
// 14 of 15: rl-scale-failure/partial got 47, because "recover gradually" got level 1 where the spec's plain-words rule
// gives 2 (that would be 50). Watch it on the next run.

export interface CalibrationCase {
  id: string;
  lesson: string;
  /** Which written part of the lesson's test: the exercise of a quiz test, or the whole practical test. */
  part: "exercise" | "practical";
  answer: string;
  expected: [min: number, max: number];
}

const STRONG: [number, number] = [85, 100];
const MEDIUM: [number, number] = [65, 82];
const WEAK: [number, number] = [0, 45];
/** Right base, two or more rubric items not answered at all. Each unanswered item is a 0 (GRADER-SPEC.md, section 5),
 *  so with two of six missing even a perfect rest tops out at 67: the spec's 50-69 band ("significant parts missing"). */
const PARTIAL: [number, number] = [48, 69];

export const MODULE_1_CASES: CalibrationCase[] = [
  {
    id: "rl-why/strong", lesson: "rl-why", part: "exercise", expected: STRONG,
    answer: `מעקב משלוח: בלי התחברות, אז המפתח הוא IP (וב-IPv6 ה-prefix). מכסה נדיבה, נניח 60 לדקה, כי הרבה משתמשים יכולים לחלוק כתובת (משרד, סלולר). אוכפים בשכבה החיצונית (CDN/WAF), כי זו פעולה זולה וכל בקשה שנעצרת שם לא עולה לנו כלום.
יצירת משלוחים: המפתח הוא ה-API key של החנות. סופרים משלוחים ולא בקשות: בקשה של 200 משלוחים צורכת 200 יחידות, כי חישוב המסלול הוא המשאב היקר. אוכפים בתוך השירות, כי רק שם יודעים את החבילה של החנות ומספר המשלוחים.
SMS: מכסה קפדנית לפי חנות, נניח 10 בדקה, כי כל הודעה עולה כסף.
הגנה כוללת: 3,000 חנויות כפול המכסה שלהן הרבה יותר מ-1,500 משלוחים בשנייה, אז מכסה לכל חנות לא מגינה על שירות המסלולים. מוסיפים load shedding או תור לפני חישוב המסלולים, שמחזיק את הקצב הכולל.
תשובות: 429 עם Retry-After כשחנות עוברת את המכסה. 503 כשהשירות עמוס. ובקשה של יותר משלוחים מכל מכסה אפשרית מקבלת 400 עם הסבר לפצל, לא 429.`,
  },
  {
    id: "rl-why/medium", lesson: "rl-why", part: "exercise", expected: MEDIUM,
    answer: `מעקב משלוח: לפי IP, כי אין התחברות. כדאי מכסה נדיבה כי אנשים חולקים כתובת. אוכפים ב-CDN כדי שזה יהיה זול.
יצירת משלוחים: לפי API key של החנות, ובגלל שבקשה יכולה להכיל 200 משלוחים, סופרים לפי מספר המשלוחים ולא לפי בקשות. אוכפים בשירות.
SMS: מכסה נמוכה לכל חנות כי זה עולה כסף.
כשחנות עוברת את המכסה מחזירים 429 עם Retry-After כדי שלא ינסו שוב מייד.`,
  },
  {
    id: "rl-why/weak", lesson: "rl-why", part: "exercise", expected: WEAK,
    answer: `הייתי שם rate limiting של 100 בקשות לדקה על כל ה-API, ב-API Gateway. מי שעובר מקבל שגיאה. זה ימנע מהשרתים ליפול.`,
  },
  {
    id: "rl-algorithms/strong", lesson: "rl-algorithms", part: "exercise", expected: STRONG,
    answer: `חיפוש: Token Bucket לכל משתמש, capacity 15 ו-rate של 1 בשנייה (הנחה), כי כשמקלידים יש פרץ של 5–15 בקשות ואז שקט. זיכרון: 2 מיליון משתמשים כפול נניח 50 בתים לשני מספרים ומפתח, כ-100MB. קטן, וזה מה שמאפשר Token Bucket ולא Sliding Log (שהיה שומר רשומה לכל בקשה). המחיר: אין תקרה של N בכל חלון, בזמן T עוברות עד capacity + rate × T.
ייצוא: מכסה משוקללת לפי מספר התמונות, Token Bucket לפי ארגון, ובקשה שגדולה מכל מכסה נדחית עם הסבר לפצל. המחיר: צריך לחשב את העלות לפני העבודה.
איפוס סיסמה: Sliding Window Log לפי המשתמש שהמייל נשלח אליו, 3 בשעה, כי זו בקרת אבטחה ודיוק חשוב, והזיכרון זניח במכסה כזו נמוכה.
OCR: Leaky Bucket או תור עם worker בקצב קבוע של 16 בשנייה, מרווח מתחת ל-20, כי הספק חוסם על כל חריגה ופרץ אסור. המחיר: זמן המתנה בתור.`,
  },
  {
    // The case the spec was written for: good, reasoned choices, and the explicit memory estimate missing.
    id: "rl-algorithms/medium-missing-memory", lesson: "rl-algorithms", part: "exercise", expected: [68, 82],
    answer: `חיפוש: Token Bucket לכל משתמש לפי user_id, עם capacity של 15, כי כשמקלידים יש פרץ ואחר כך שקט, ו-Token Bucket מאפשר פרץ עם קצב ממוצע. המחיר: הפרץ עובר כמו שהוא למערכות שאחרינו.
ייצוא: Leaky Bucket לפי מזהה הארגון, ומפרקים כל בקשה ליחידות עבודה לפי מספר התמונות ומכניסים לתור, כדי לשלוט בקצב. המחיר: latency גבוה לייצוא גדול.
איפוס סיסמה: Sliding Window Log לפי המשתמש שמקבל את המייל, 3 בשעה, כי צריך דיוק במכסה נמוכה של אבטחה.
OCR: Leaky Bucket גלובלי, יציאה בקצב קבוע של 15 בשנייה, מתחת ל-20, כי גם חריגה של רגע גורמת לחסימה לשעה. המחיר: המתנה בתור, וזה שווה את זה.`,
  },
  {
    id: "rl-algorithms/weak", lesson: "rl-algorithms", part: "exercise", expected: WEAK,
    answer: `לכל הפעולות הייתי משתמש ב-Token Bucket, כי הוא הכי נפוץ והכי טוב. מכסה של 100 לדקה לכל משתמש. לספק החיצוני אפשר גם Token Bucket עם capacity גדול כדי לא לאבד בקשות.`,
  },
  {
    id: "rl-distributed/strong", lesson: "rl-distributed", part: "exercise", expected: STRONG,
    answer: `אלגוריתם: Sliding Window Log, כי המכסה נמוכה ורגישה (5 כישלונות ב-15 דקות). Fixed Window היה מתיר 10 בגבול, ו-Token Bucket לא נותן תקרה של N בחלון.
Lua אחד לכל מפתח: ZREMRANGEBYSCORE של ישנים מ-15 דקות, ZCARD, ואם מתחת ל-5 ZADD עם זמן מ-redis.call('TIME'), ו-EXPIRE של 15 דקות. הכול בסקריפט כדי שלא יהיה race בין 12 השרתים ולא יישאר מפתח בלי תפוגה.
Cluster: rl:login:{user} ו-rl:ip:{ip} נופלים ב-slots שונים, אז שני סקריפטים נפרדים. מריצים קודם את של ה-IP; אם עבר, את של המשתמש. ניסיון שנחסם באחד לא נרשם בשני.
רושמים רק ניסיונות שנכשלו (הצלחה מאפסת), ולא רושמים ניסיונות שנדחו, כדי שתוקף לא ינפח את ה-Sorted Set.
Retry-After: הזמן עד שהרשומה הוותיקה בחלון יוצאת ממנו (הישנה + 15 דקות פחות עכשיו).
timeout וניסיון חוזר: אם הקריאה ל-Redis פגה והשרת מנסה שוב, הניסיון עלול להיספר פעמיים. כאן זה מקובל, כי זה רק מחמיר מעט. מזהה ניסיון כ-member ב-ZADD היה מונע את זה.`,
  },
  {
    // Missing: the Cluster slots of the two keys, and double counting on a retry after a timeout.
    id: "rl-distributed/partial", lesson: "rl-distributed", part: "exercise", expected: PARTIAL,
    answer: `אלגוריתם: Sliding Window Log, כי צריך דיוק במכסה נמוכה של login, ו-Fixed Window מתיר פי 2 בגבול.
הלוגיקה בסקריפט Lua אחד: מוחקים רשומות ישנות, סופרים, ואם יש מקום מוסיפים, ושמים EXPIRE. בסקריפט כדי שלא יהיה race בין השרתים.
מפתחות: rl:login:user ו-rl:login:ip. בודקים את שניהם.
רושמים רק ניסיונות שנכשלו.
Retry-After: לפי הזמן שנשאר עד שהרשומה הוותיקה יוצאת מהחלון.`,
  },
  {
    id: "rl-distributed/weak", lesson: "rl-distributed", part: "exercise", expected: WEAK,
    answer: `שומרים ב-Redis מונה לכל משתמש. בכל ניסיון עושים GET, ואם קטן מ-5 עושים SET של הערך ועוד אחד, ו-EXPIRE של 15 דקות. אם עבר 5 מחזירים 429.`,
  },
  {
    id: "rl-scale-failure/strong", lesson: "rl-scale-failure", part: "exercise", expected: STRONG,
    answer: `timeout: ה-P99 של Redis הוא 0.4 מילישניות, אז timeout של 3 מילישניות, עם מרווח לקפיצות. ובנוסף circuit breaker: בלי breaker כל בקשה עדיין מחכה את ה-timeout, ו-Redis מקבל עוד עומס כשהוא חלש.
מדיניות: חיפוש במצב מוגבל (מכסה מקומית), כי הוא ההכנסה והנזק מחריגה קטן. הזמנה סגורה עם 503 ו-Retry-After, כי בוטים תופסים שולחנות. SMS סגור, כי כל הודעה עולה כסף. שותפים במצב מוגבל.
מכסה מקומית: המכסה חלקי מספר השרתים החיים (25), ממקור שמתעדכן. המחיר: לקוח שהבקשות שלו לא מתפזרות שווה ייחסם מוקדם.
השותף הגדול: 30% על מפתח אחד הוא מפתח חם. חכירה של אסימונים לכל שרת, או פיצול המפתח ל-10. עוד shards לא יעזרו.
חזרה: half-open, ו-jitter כדי שהשרתים לא יחזרו יחד. מדד והתראה על מצב מוגבל.`,
  },
  {
    // Missing: the big partner as a hot key, and a metric and alert on the degraded mode.
    id: "rl-scale-failure/partial", lesson: "rl-scale-failure", part: "exercise", expected: PARTIAL,
    answer: `timeout קצר, נניח 5 מילישניות, ו-circuit breaker כדי שלא נחכה ל-Redis בכל בקשה.
חיפוש: fail open עם מכסה מקומית, כי חשוב שהאתר יעבוד. הזמנה: fail closed, כי בוטים. SMS: fail closed, כי עולה כסף. שותפים: fail open.
מכסה מקומית: כל שרת אוכף את המכסה חלקי מספר השרתים.
כשהמערכת חוזרת, חוזרים בהדרגה.`,
  },
  {
    id: "rl-scale-failure/weak", lesson: "rl-scale-failure", part: "exercise", expected: WEAK,
    answer: `יש ל-Redis replica, אז אם הוא נופל ה-replica מחליפה אותו ולא קורה כלום. timeout של שנייה. לשותף הגדול נוסיף עוד shards ל-Cluster.`,
  },
  {
    id: "rl-design/strong", lesson: "rl-design", part: "practical", expected: STRONG,
    answer: `שאלות והנחות: על מה מגינים בכל תעבורה (תוסף: הוגנות ועלות; ארגונים: חבילה ועלות; login: אבטחה). אני מניח פרץ לגיטימי בתוסף, ו-2 מילישניות לבדיקה.
עומס: 30 אלף בדיקות בשנייה היום, 60 אלף בעוד שנה. נניח 5 מיליון התקנות פעילות × 100 בתים ≈ 500MB, כלומר זיכרון קבוע למפתח מתאים. מספר ה-shards: לפי מדידה של כמה הרצות סקריפט shard מחזיק, עם מרווח לשיא כפול.
אלגוריתמים: תוסף Token Bucket (פרץ בזיכרון קבוע). ארגונים Token Bucket משוקלל לפי מספר הקישורים. login Sliding Log (מדויק). המחיר של כל אחד אמרתי לעיל.
שכבות: IP ו-ASN בשכבה החיצונית, API key ב-gateway, חבילה ועלות בשירות. ובנפרד load shedding מול 45 אלף לכל region, כי סכום המכסות גדול מהקיבולת.
Redis: Lua אטומי עם השעון של Redis, hash tag לפי ארגון כשבודקים שתי מכסות, ולקוחות ענקיים בחכירה של אסימונים.
Regions: מכסה מקומית לכל region וסנכרון כל שנייה, חריגה של בערך קצב × שנייה.
Latency: Redis באותו AZ, סקריפט קצר, timeout של 2–3 מילישניות, וחכירה כדי שרוב הבקשות לא יפנו ל-Redis.
כשלים: breaker; תוסף במצב מוגבל כי ההגנה לא אמורה להיפסק; login סגור.
גדילה: המצב המשותף ומפתחות חמים נשברים ראשונים, לא שרתי האפליקציה.`,
  },
  {
    // Missing: clarifying questions and assumptions, and the load estimate; "add shards" is the lesson's named mistake.
    id: "rl-design/partial", lesson: "rl-design", part: "practical", expected: PARTIAL,
    answer: `אלגוריתמים: לתוסף Token Bucket כי יש פרצים, לארגונים Token Bucket משוקלל לפי מספר הקישורים, ל-login Sliding Log כי צריך דיוק.
שכבות: חסימה לפי IP בשכבה החיצונית, אימות ב-gateway, ומכסות לפי חבילה בשירות.
Redis: סקריפט Lua כדי שלא יהיה race בין השרתים, ו-Redis Cluster.
Regions: מכסה מקומית לכל region עם סנכרון, כי Redis מרכזי איטי מדי.
כשלים: timeout קצר ו-circuit breaker. התוסף ממשיך במכסה מקומית כי ההגנה חייבת להמשיך, login נסגר.
גדילה: נוסיף shards ל-Redis.`,
  },
  {
    id: "rl-design/weak", lesson: "rl-design", part: "practical", expected: WEAK,
    answer: `נשים rate limiter של Token Bucket ב-API Gateway לכל הבקשות, עם Redis. אם Redis נופל יש replica. בשביל regions נשים Redis אחד מרכזי כדי שיהיה מדויק.`,
  },
];
