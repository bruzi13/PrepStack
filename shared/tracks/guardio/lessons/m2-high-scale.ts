// Module 2: High Scale Architecture.
import type { LessonContent } from "../../../../src/domain/records";
import { check, diagram, example, lesson, mcq, questions, quizTest, scenario, text, writtenTest } from "../../blocks";

export const M2_LESSONS: Record<string, LessonContent> = {
  "hs-latency-capacity": lesson({
    title: "Throughput, Latency, P99 ו-Capacity Planning",
    intro: "בראיון System Design, המספרים הם מה שהופך 'זה יתרחב' לטענה שאפשר לבדוק. בשיעור הזה: איך מעריכים עומס תוך דקה, למה ממוצע משקר, ואיך Little's Law מסביר למה מערכת קורסת דווקא כשהיא 'רק' ב-85%.",
    blocks: [
      text("הבעיה", `שתי מערכות עם אותו throughput יכולות להיות שונות לגמרי: אחת עונה ב-5ms, השנייה ב-500ms, ושתיהן "מטפלות ב-10K RPS". ולהפך: אפשר לשפר latency ולפגוע ב-throughput (למשל לבטל batching).

- **Throughput:** כמה עבודה בזמן (RPS/QPS, events/s, MB/s).
- **Latency:** כמה זמן לוקחת יחידת עבודה אחת, מנקודת המבט של מי שמחכה.

בראיון צריך לדעת להעריך את שניהם מהר, ולזהות איזה מהם מגביל.`),
      text("RPS והערכת עומסים בדקה אחת", `**כללי אצבע:**
- יום = 86,400 שניות ≈ 10⁵. לכן **מיליון ביום ≈ 12 RPS**, ו**מיליארד ביום ≈ 12K RPS**.
- **Peak ≈ פי 2–3 מהממוצע** לתעבורה של משתמשים (יום/לילה). לתעבורה של מכונות, או לאירועים (הודעה ששולחים לכל המשתמשים), אפשר פי 10.
- תמיד מחשבים גם **פעולות למטה**: בקשה אחת = 1 בדיקת limit + 1 קריאה ל-cache + 0.1 קריאות ל-DB (cache miss של 10%).

**דוגמה:** 5M משתמשים פעילים ביום, כל אחד פותח 200 דפים ביום, ולכל דף בקשת url-check אחת.
- 5M × 200 = 10⁹ בקשות ביום ≈ 11.6K RPS ממוצע.
- Peak (פי 3) ≈ 35K RPS.
- cache hit של 95% → 1.75K RPS שמגיעים ל-backend של המוניטין בשיא.
- אם תשובה = 200 bytes → 35K × 200B ≈ 7 MB/s. רוחב פס זניח.

**המטרה היא לא דיוק**, אלא להבין איזה רכיב צריך לחשוב עליו. 7 MB/s אומר "רוחב פס לא בעיה". 35K RPS ל-DB אומר "חייבים cache".`),
      text("Percentiles: למה ממוצע משקר", `התפלגות של latency היא כמעט אף פעם לא נורמלית. יש לה **זנב ארוך**: GC pause, cache miss, retry, דיסק איטי, נעילה.

- **P50 (median):** חצי מהבקשות מהירות יותר. מתאר את החוויה ה"רגילה".
- **P95 / P99:** 5% / 1% מהבקשות איטיות יותר. מתאר את החוויה הרעה, שהיא בדרך כלל זו שהלקוחות זוכרים.
- **P99.9:** חשוב כשיש הרבה בקשות לכל משתמש.

**למה P99 חשוב יותר ממה שנראה:** משתמש שטוען דף עם 30 בקשות ל-backend יפגוש כמעט בוודאות לפחות בקשה אחת מה-P99 של המערכת (1 - 0.99³⁰ ≈ 26%). ובמערכת עם **fan-out**, שבה בקשה אחת קוראת ל-10 שירותים ומחכה לכולם, ה-latency שלה היא המקסימום שלהם. P99 של כל שירות הופך ל-P90 של הבקשה כולה.

**ממוצע לא עובד:** 99 בקשות של 10ms ובקשה אחת של 5s = ממוצע של 60ms. המספר לא מתאר אף בקשה אמיתית.

**נקודה טכנית שמראיינים אוהבים:** אי אפשר לעשות ממוצע של percentiles. ה-P99 של 10 שרתים הוא לא ממוצע ה-P99 שלהם. צריך histograms (כמו ב-Prometheus או HDR Histogram) ולחשב על כולם יחד.`),
      text("Little's Law ולמה utilization גבוה מסוכן", `**Little's Law:** \`L = λ × W\`. מספר הבקשות במערכת (concurrency) = קצב הכניסה × הזמן שכל אחת שוהה.

דוגמה: 35K RPS × 20ms = **700 בקשות במקביל** בכל רגע. אם לכל instance יש 100 workers, צריך לפחות 7 instances, ובפועל יותר בשביל headroom.

**ומה קורה כש-latency עולה?** אם downstream מאט ל-200ms, אותו 35K RPS דורש 7,000 בקשות במקביל. ה-pools מתמלאים, בקשות מחכות בתור, ה-latency עולה עוד, ונוצרת לולאה. כך downstream איטי מפיל שירות בריא.

**Utilization ותורים:** בתור פשוט, זמן ההמתנה גדל בערך כמו \`1 / (1 - ρ)\`, כאשר ρ = utilization. ב-50% זה פי 2, ב-80% פי 5, וב-95% פי 20. לכן מתכננים לרוץ ב-~60–70% בשיא, ולא ב-95%. זה גם מסביר למה שינוי קטן בעומס ב-utilization גבוה גורם לקפיצה גדולה ב-latency.`),
      check("שירות מקבל 20K RPS, ה-latency הממוצעת 50ms. כמה בקשות נמצאות בו במקביל בממוצע?",
        ["400", "1,000", "20,000", "50"], 1,
        "Little's Law: 20,000 × 0.05 = 1,000. זה הבסיס לחישוב pools ו-instances."),
      text("Capacity Planning", `**השלבים:**
1. **מודל עומס:** RPS בשיא ובעוד 12–18 חודשים, פיזור לפי endpoints, גודל בקשה ותגובה.
2. **מדידת קיבולת לכל instance:** בעזרת load test (לא ניחוש). "instance אחד מחזיק 2,000 RPS עם P99 מתחת ל-50ms ו-CPU של 65%."
3. **חישוב:** instances = peak ÷ capacity_per_instance ÷ target_utilization, ועוד N+1 (או N+2, או AZ שלם) בשביל כשל.
4. **הרכיבים המשותפים:** DB, Redis, תורים. בדרך כלל הם מגבילים לפני שרתי האפליקציה, ולא מתרחבים אופקית בקלות.
5. **מה מגביל ראשון:** CPU? connections ל-DB? רוחב פס? מכסות של ספק ענן (Lambda concurrency, מכסת IP)?

**דוגמה ל-AZ failure:** 3 AZs, כל אחד מחזיק 1/3 מהתעבורה. אם אחד נופל, השניים האחרים צריכים להחזיק 50% כל אחד. לכן כל AZ צריך קיבולת של 50% מהשיא ולא 33%. זה עלות של כ-50% יותר, וזו החלטה עסקית.`),
      text("Load Testing ו-Performance Testing", `| סוג | מה בודקים | איך |
|---|---|---|
| **Load test** | עמידה בעומס הצפוי | ramp לשיא הצפוי, מחזיקים, מודדים P99 ושגיאות |
| **Stress test** | איפה ואיך נשברים | ממשיכים להעלות עד כשל. בודקים *איך* נכשלים |
| **Soak test** | דליפות לאורך זמן | עומס בינוני לשעות: זיכרון, connections, דיסק |
| **Spike test** | קפיצה פתאומית | פי 5 בתוך שניות. בודקים autoscaling, cold starts ותורים |

**טעויות נפוצות:**
- **Coordinated omission:** כלי שמחכה לתשובה לפני שהוא שולח את הבקשה הבאה מאט יחד עם המערכת, ולכן מסתיר את ה-latency האמיתי. משתמשים בכלים במודל open (קצב קבוע, למשל k6 עם \`constant-arrival-rate\`, wrk2, Gatling).
- **Cache חם מדי:** אותם 100 URLs שוב ושוב = hit rate של 100%. צריך התפלגות מציאותית של מפתחות.
- **לבדוק רק שרת אחד:** הצוואר הוא כמעט תמיד ברכיב משותף.
- **לבדוק מאותו AZ:** לא מודד latency אמיתי של לקוחות.`),
      example("דוגמה: חישוב קיבולת ל-url-check", `**הנתונים (הנחות):** 35K RPS בשיא, בעוד שנה 60K. load test הראה: instance (4 vCPU) מחזיק 2,500 RPS ב-CPU של 65%, P99 = 25ms.

- **היום:** 35K ÷ 2,500 = 14 instances. 3 AZs, ואם אחד נופל צריך 14 בשניים הנותרים, כלומר 7 לכל AZ, 21 בסך הכול.
- **בעוד שנה:** 60K ÷ 2,500 = 24, עם עמידות ל-AZ: 36.
- **Redis של ה-cache:** 35K GET בשנייה. shard אחד מחזיק, אבל עם 3 shards ו-replicas יש headroom ועמידות.
- **ה-DB של המוניטין:** רק cache misses, 5% = 1.75K RPS. זה מה שמגדיר את גודל ה-DB, ולא ה-35K.
- **Concurrency:** 35K × 25ms ≈ 875 בקשות במקביל. ה-pool ל-Redis בכל instance צריך להתאים לזה (875 ÷ 21 ≈ 42 לכל instance, עם מרווח).

**מה אומרים בראיון:** "הצוואר הבקבוק הראשון שאני צופה הוא ה-hit rate. אם הוא יורד מ-95% ל-80%, ה-DB מקבל פי 4 עומס. לכן אני רוצה alert על hit rate, ולא רק על CPU."`),
      text("Edge cases ותרחישי כשל", `- **Cold start:** Lambda או instances חדשים אחרי scale-out מגיבים לאט בדקות הראשונות (JIT, caches ריקים, connections). spike test חושף את זה.
- **Retry amplification:** downstream מאט, ה-clients עושים retry, והעומס גדל פי 2–3 בדיוק כשהמערכת חלשה.
- **Head-of-line blocking:** בקשה איטית אחת תופסת worker או connection ובקשות מהירות מחכות מאחוריה.
- **Percentile בלי volume:** P99 על 50 בקשות בדקה לא אומר כלום. מסתכלים על מספר הבקשות לצד ה-percentile.
- **מכסות של ספק:** מכסת concurrency של Lambda לחשבון, מכסת connections של RDS, ENI/IPs ב-subnet. הן מגבילות לפני שה-CPU מגביל.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "כמה שרתים צריך ל-API שמקבל מיליארד בקשות ביום?"

> **חלשה:** "בערך 100 שרתים, תלוי בשרת."

> **חזקה:** "מיליארד ביום זה בערך 12K RPS בממוצע. בשיא נניח פי 3, 35K. אם load test יראה ש-instance מחזיק 2,500 RPS ב-65% CPU עם P99 סביר, צריך 14 בשיא. עם עמידות לנפילת AZ אחד מתוך 3, זה 21. אבל לפני מספר השרתים, הייתי בודק את הרכיבים המשותפים: כמה מגיע ל-DB אחרי ה-cache, וכמה connections זה דורש. שם הצוואר יהיה."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה ההבדל בין throughput ל-latency? תנו דוגמה שבה משפרים אחד ופוגעים בשני.", a: "Throughput = עבודה בזמן, latency = זמן לבקשה. batching משפר throughput (פחות overhead לפריט) ומעלה latency (מחכים שה-batch יתמלא). לחלופין, ביטול batching או עיבוד מיידי משפר latency ומוריד throughput." },
        { q: "2 · למה מודדים P99 ולא ממוצע?", a: "לתפלגות של latency יש זנב ארוך, והממוצע לא מתאר שום בקשה אמיתית. P99 מתאר את החוויה הרעה, ובמערכות עם הרבה בקשות לכל משתמש או fan-out, כמעט כל משתמש פוגש אותה." },
        { q: "3 · 50K RPS, P99 של downstream עלה מ-10ms ל-300ms. מה קורה לשירות שלכם?", a: "Little's Law: concurrency עולה מ-500 ל-15,000 (בזנב). ה-pools מתמלאים, בקשות ממתינות בתור, ה-latency עולה גם לבקשות שלא תלויות ב-downstream, ועוד retries מגבירים את העומס. לכן: timeouts, bulkheads, circuit breaker ו-load shedding." },
        { q: "4 · למה לא להריץ שרתים על 90% CPU אם זה חוסך כסף?", a: "זמן המתנה בתור גדל כמו 1/(1-ρ): ב-90% פי 10. שינוי קטן בעומס = קפיצה גדולה ב-latency. אין מרווח ל-spike, לנפילת instance או ל-GC. מתכננים 60–70% בשיא." },
        { q: "5 · איך מחשבים P99 גלובלי מ-20 שרתים?", a: "לא עושים ממוצע של P99s. אוספים histograms (buckets) מכל השרתים, ממזגים ומחשבים. Prometheus histogram_quantile על סכום ה-buckets, או HDR/t-digest." },
        { q: "6 · ה-load test הראה 10K RPS בלי בעיה, אבל בפרודקשן נפלתם ב-6K. מה הסיבות האפשריות?", a: "התפלגות מפתחות לא מציאותית (cache חם מדי); coordinated omission בכלי; בדיקה בלי ה-downstream האמיתי; גודל נתונים שונה ב-DB; תעבורה עם spikes; connections מ-NAT או מכסות ענן; retries של לקוחות אמיתיים; ו-noisy neighbors." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "הערכתם 35K RPS בשיא. המראיין: 'בבוקר שבו יוצאת התראה על פישינג גדול, כל הלקוחות הארגוניים מריצים סריקה מלאה בבת אחת. פי 10 לחצי שעה.'",
          choices: [
            { label: "Autoscaling יטפל בזה", outcome: "Autoscaling מגיב בדקות, ובינתיים יש cold starts. הרכיבים המשותפים (DB, Redis) לא מתרחבים אוטומטית בכלל. צריך תוכנית לרגע הראשון.", good: false },
            { label: "להפריד את ה-bulk לתור עם workers בקצב מבוקר, להשאיר את url-check של התוסף בעדיפות גבוהה, ולהחזיר ל-bulk תשובה אסינכרונית (job id)", outcome: "נכון. תעבורה של bulk לא צריכה להיות סינכרונית. תור מנתק את ה-spike מהקיבולת, ועדיפויות מגינות על הבקשות שחשובות למשתמשים.", good: true },
          ] },
        { situation: "המראיין: 'ה-P50 מצוין, 8ms, אבל ה-P99 הוא 900ms. איפה מתחילים לחפש?'",
          choices: [
            { label: "בהגדלת ה-instances", outcome: "אם ה-P50 טוב, הבעיה לא בקיבולת הכללית. זה זנב, ולזנב יש סיבות ספציפיות.", good: false },
            { label: "בסיבות של זנב: GC pauses, cache misses שהולכים ל-DB, retries עם timeout ארוך, lock contention, או downstream ספציפי. מסתכלים על traces של הבקשות האיטיות", outcome: "נכון. distributed tracing על דגימה של הבקשות האיטיות מראה באיזה span הזמן הולך. לעיתים קרובות זה timeout של שנייה על retry.", good: true },
          ] },
      ]),
      text("סיכום קצר", `- מיליון ביום ≈ 12 RPS. מיליארד ביום ≈ 12K RPS. Peak פי 2–3.
- P99 ולא ממוצע. ב-fan-out הזנב של כל שירות הופך לחוויה הרגילה.
- Little's Law: concurrency = RPS × latency. downstream איטי ממלא את ה-pools.
- Utilization גבוה = תורים. מתכננים 60–70% בשיא, ועמידות לנפילת AZ.
- Load test אמיתי: מודל open, התפלגות מפתחות מציאותית, ו-downstream אמיתי.`),
    ],
    takeaways: [
      "הערכת עומס היא כלי לזיהוי הרכיב שצריך לחשוב עליו, לא תרגיל בדיוק.",
      "Little's Law מסביר למה downstream איטי מפיל שירות בריא, וכמה workers או connections צריך.",
      "Percentiles מחושבים מ-histograms. אסור לעשות ממוצע של P99s.",
      "Capacity planning כולל N+1 ברמת AZ ואת הרכיבים המשותפים, שהם בדרך כלל המגבלה האמיתית.",
    ],
    interview_tips: [
      "חשבו בקול עם מספרים עגולים: '10⁹ ביום זה 12K לשנייה, פי 3 בשיא'.",
      "אחרי כל חישוב, אמרו מה הוא אומר על התכנון: 'רוחב פס לא בעיה, ה-DB כן'.",
      "השתמשו ב-Little's Law כדי להסביר למה צריך timeouts. זה מחבר בין קיבולת לאמינות.",
    ],
    test: quizTest([
      mcq("2 מיליארד אירועים ביום. בערך כמה בממוצע לשנייה?", ["2,300", "23,000", "230,000", "230"], 1, "2×10⁹ ÷ 86,400 ≈ 23K."),
      mcq("בקשה של משתמש קוראת במקביל ל-5 שירותים ומחכה לכולם. לכל שירות, 1% מהבקשות איטיות. בערך כמה מבקשות המשתמש יהיו איטיות?", ["1%", "5%", "0.2%", "50%"], 1, "1 - 0.99⁵ ≈ 4.9%. ב-fan-out, הזנב של הרכיבים מצטבר."),
      mcq("15K RPS, latency ממוצעת 40ms. כמה בקשות במקביל?", ["375", "600", "15,000", "40"], 1, "15,000 × 0.04 = 600."),
      mcq("כלי ה-load test מחכה לתשובה לפני שליחת הבקשה הבאה. מה הבעיה?", ["הוא שולח יותר מדי בקשות", "Coordinated omission: הכלי מאט יחד עם המערכת ומסתיר את ה-latency האמיתי", "הוא לא מודד throughput", "הוא לא תומך ב-HTTPS"], 1, "במודל closed, כשהמערכת מאטה הכלי שולח פחות. משתמשים אמיתיים לא מאטים ככה."),
      mcq("3 AZs, כל אחד מחזיק 1/3 מהשיא. איזו קיבולת צריך כל AZ כדי לשרוד נפילה של אחד?", ["33% מהשיא", "50% מהשיא", "100% מהשיא", "66% מהשיא"], 1, "שניים נשארים וכל אחד מחזיק חצי."),
    ],
    "הסבירו במילים שלכם, כאילו למראיין: למה שירות שרץ ב-85% CPU והכול נראה תקין יכול לקרוס כש-downstream אחד מאט מ-10ms ל-200ms? השתמשו ב-Little's Law ובמספרים.",
    "תשובה חזקה: (1) Little's Law, concurrency = RPS × latency, עם חישוב (למשל 20K × 0.2s = 4,000 במקום 200); (2) pools של threads/connections מתמלאים, בקשות ממתינות בתור, וה-latency עולה גם לבקשות שלא תלויות ב-downstream; (3) utilization גבוה = אין מרווח, וזמן ההמתנה גדל לא לינארית; (4) retries מגבירים את העומס; (5) פתרונות: timeouts, bulkheads, circuit breaker, load shedding. ניקוד נמוך לתשובה שאומרת 'צריך עוד שרתים' בלי מנגנון."),
  }),

  "hs-scaling-lb": lesson({
    title: "Scaling ו-Load Balancing",
    intro: "להוסיף שרתים זה החלק הקל. החלק הקשה הוא לדאוג שהם באמת יכולים לחלוק עבודה: שאין state שתקוע בשרת אחד, שה-load balancer מפזר נכון, ושה-autoscaling מגיב לפני שהמשתמשים מרגישים.",
    blocks: [
      text("הבעיה", `שירות מתחיל על שרת אחד. כשהעומס גדל, יש שתי דרכים:
- **Vertical (scale up):** שרת גדול יותר. פשוט, בלי שינוי בקוד. אבל יש תקרה, המחיר עולה לא לינארית, וזה עדיין single point of failure.
- **Horizontal (scale out):** עוד שרתים. כמעט בלי תקרה ועמיד לכשלים. אבל דורש שהשירות יהיה **stateless**, ו-load balancer שמפזר.

**הנקודה החשובה בראיון:** horizontal scaling לא פותר רכיבים עם state. DB, Redis ותורים צריכים אסטרטגיה משלהם (replication, sharding, partitions). לכן כשאומרים "נוסיף עוד שרתים", צריך גם לומר מה קורה לרכיב המשותף.

ולגבי vertical: ל-DB זה לעיתים קרובות הצעד הראשון הנכון. מכונה עם 64 cores ו-512GB מחזיקה הרבה, ו-sharding מוקדם מוסיף מורכבות גדולה.`),
      text("Stateless Services ו-Sticky Sessions", `**Stateless:** כל instance יכול לטפל בכל בקשה. ה-state (session, עגלה, התקדמות) נמצא בחוץ: ב-DB, ב-Redis, או ב-token חתום אצל הלקוח (JWT).

**Sticky sessions (session affinity):** ה-LB שולח את אותו לקוח תמיד לאותו instance (לפי cookie או hash של IP).
- **למה משתמשים:** WebSockets, cache מקומי חם לכל משתמש, state שקשה להוציא החוצה.
- **המחיר:** פיזור לא אחיד (לקוח כבד אחד = instance עמוס); scale-in או deploy מנתקים משתמשים; ה-state אובד כש-instance נופל; ו-autoscaling לא מאזן מייד, כי לקוחות קיימים נשארים במקום.

**במקום sticky:** state ב-Redis; או **consistent hashing** כשרוצים locality (למשל cache מקומי לפי מפתח). כשמוסיפים או מורידים node, רק כ-1/N מהמפתחות זזים.`),
      text("אלגוריתמים לחלוקת עומס", `| אלגוריתם | איך | מתי טוב | בעיה |
|---|---|---|---|
| **Round robin** | לפי הסדר | בקשות דומות, שרתים זהים | בקשה כבדה ובקשה קלה נחשבות אותו דבר |
| **Weighted RR** | לפי משקל | שרתים בגדלים שונים, canary | משקלים סטטיים |
| **Least connections / least outstanding requests** | למי שיש הכי פחות בקשות פתוחות | בקשות באורך שונה | צריך state ב-LB. ב-LBs מבוזרים כל אחד רואה רק חלק |
| **Power of two choices** | בוחרים 2 באקראי, שולחים לפחות עמוס מביניהם | LBs מבוזרים, הרבה שרתים | כמעט כמו least-conn, בלי state גלובלי |
| **Consistent hashing** | לפי hash של מפתח | locality, cache לכל מפתח | hot key = שרת חם. מוסיפים virtual nodes |
| **Latency-aware (EWMA)** | לפי latency שנמדד | שרתים עם ביצועים משתנים | יכול לגרום לתנודות |

**Power of two choices** שווה להזכיר: הוא מקטין דרמטית את העומס המקסימלי לעומת בחירה אקראית, בלי שה-LB צריך לדעת את המצב של כולם. Envoy ו-gRPC משתמשים בגרסאות שלו.`),
      text("L4 מול L7, Reverse Proxy, API Gateway ו-CDN", `- **L4 LB (TCP/UDP),** כמו AWS NLB: מעביר connections בלי להבין HTTP. מהיר מאוד, latency נמוך, IP סטטי. לא יכול לנתב לפי path או header. connection ארוך (keep-alive, HTTP/2, gRPC) נשאר על אותו backend, וזה יכול לגרום לחוסר איזון.
- **L7 LB (HTTP),** כמו ALB, Envoy, NGINX: מבין בקשות. ניתוב לפי path/header, סיום TLS, retries, איזון לפי בקשה (חשוב ל-HTTP/2 ול-gRPC).
- **Reverse proxy:** רכיב שמקבל בקשות בשם השרתים: TLS, compression, caching, buffering של לקוחות איטיים. NGINX, Envoy.
- **API Gateway:** reverse proxy עם לוגיקה של API: אימות, API keys, rate limiting, ניתוב לגרסאות, transformations. AWS API Gateway, Kong. המחיר: עוד hop, ולפעמים עלות לכל בקשה שבסקייל גבוה היא משמעותית.
- **CDN:** cache ב-edge, קרוב למשתמש. לתוכן סטטי, ולפעמים לתשובות API ציבוריות שזהות לכולם (למשל רשימת דומיינים זדוניים שמתעדכנת כל דקה). גם מגן מ-DDoS.

**במוצר אבטחה (היפותטי):** CDN מגיש לתוסף קובץ של רשימת חסימה בסיסית שמתעדכן כל כמה דקות (התוסף בודק מקומית), כך שרק URLs לא מוכרים מגיעים ל-API. זה מוריד את ה-RPS ל-backend בסדר גודל.`),
      diagram("שכבות בדרך לשירות", `flowchart LR
  U["Users"] --> DNS["DNS / GeoDNS"]
  DNS --> CDN["CDN edge: static, cached API, WAF"]
  CDN --> NLB["L4 NLB"]
  NLB --> GW["L7: Envoy / API Gateway: TLS, auth, routing"]
  GW --> S1["Service pod"]
  GW --> S2["Service pod"]
  GW --> S3["Service pod"]
  S1 --> R[("Redis")]
  S2 --> R
  S3 --> R`),
      text("Auto Scaling", `**על מה מבססים את ההחלטה:**
- **CPU:** פשוט ונפוץ, אבל לא מתאים לשירות שמחכה ל-I/O (CPU נמוך, latency גבוה).
- **Requests per target / concurrency:** טוב לשירותי API.
- **אורך תור (queue depth / lag):** מתאים ל-workers. ב-SQS: ApproximateNumberOfMessagesVisible לכל worker. ב-Kafka: consumer lag.
- **Latency:** מגיב לתסמין, אבל רועש.

**הבעיות האמיתיות:**
- **זמן תגובה:** מדידה (1–3 דק׳) + הפעלה (דקות ל-VM, שניות ל-container) + warm-up. spike של 30 שניות נגמר לפני שה-scale-out מסתיים. לכן צריך headroom, או **scheduled/predictive scaling** לשעות ידועות.
- **Flapping:** scale-in מהיר מדי ואז scale-out שוב. cooldown ו-scale-in איטי יותר מ-scale-out.
- **רכיבים משותפים:** 100 instances חדשים פותחים 100 × pool connections ל-DB. autoscaling של האפליקציה יכול להפיל את ה-DB. צריך proxy (RDS Proxy, PgBouncer) או תקרה.
- **מכסות:** max instances, Lambda concurrency, IPs ב-subnet.

**Lambda:** מתרחב לבד, אבל יש מכסת concurrency לחשבון ולכל region, cold starts, וכל invocation עם connection ל-DB משלו (מכאן RDS Proxy).`),
      check("שירות שרוב הזמן מחכה לתשובות מ-API חיצוני. ה-CPU על 15%, אבל ה-latency עולה ובקשות נדחות. מה ה-metric הנכון ל-autoscaling?",
        ["CPU", "Concurrency / in-flight requests לכל instance", "זיכרון", "מספר ה-deploys"], 1,
        "בשירות I/O-bound ה-CPU לא משקף עומס. concurrency (או latency) כן."),
      example("דוגמה: למה ה-gRPC לא התאזן", `**התרחיש:** שירות פנימי עם 20 pods, מאחורי L4 LB. הלקוחות מתחברים עם gRPC (HTTP/2, connection ארוך אחד לכל client). אחרי scale-out ל-40 pods, ה-pods החדשים כמעט לא מקבלים תעבורה, והישנים עמוסים.

**למה:** L4 מאזן connections, לא בקשות. ה-connections הקיימים נשארים על ה-pods הישנים, ו-HTTP/2 מעביר את כל הבקשות על connection אחד.

**פתרונות:**
- L7 LB שמאזן לפי בקשה (Envoy, ALB עם gRPC, service mesh).
- Client-side load balancing: ה-client מכיר את כל ה-pods ומאזן בעצמו (gRPC תומך בזה).
- \`max connection age\` בשרת, כדי שה-clients יתחברו מחדש מדי פעם ויתפזרו.

**בראיון:** סיפור כזה מראה שאתם יודעים ש"להוסיף שרתים" לא עובד אוטומטית.`),
      text("Edge cases ותרחישי כשל", `- **Health checks שקריים:** health check שבודק רק שהתהליך חי מחזיר OK כשה-DB למטה. ה-LB ממשיך לשלוח. מצד שני, health check שבודק את ה-DB יוציא את **כל** ה-instances כשה-DB מאט, ותהיה outage מלאה. בדרך כלל: liveness פשוט, readiness שבודק תלויות קריטיות, ו-LB ש"נכשל פתוח" כשכל היעדים לא בריאים.
- **Connection draining:** בלי draining, scale-in או deploy חותכים בקשות באמצע.
- **Retries ב-LB:** LB שמנסה שוב בקשות POST יכול לבצע אותן פעמיים. retries רק ל-idempotent.
- **Thundering herd ב-deploy:** כל ה-pods החדשים עולים עם cache ריק יחד. rolling deploy הדרגתי ו-warm-up.
- **Hot shard ב-consistent hashing:** מפתח פופולרי אחד. virtual nodes מפזרים *מפתחות*, לא עוזרים למפתח אחד. משכפלים מפתחות חמים או מוסיפים cache מקומי.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "התעבורה הכפילה את עצמה. מה עושים?"

> **חלשה:** "מוסיפים עוד שרתים מאחורי ה-load balancer ומגדירים auto scaling."

> **חזקה:** "שרתי האפליקציה stateless, אז אוסיף instances, ו-autoscaling לפי concurrency ולא לפי CPU, כי השירות I/O-bound. אבל הכפלה של האפליקציה מכפילה גם את ה-connections ל-DB ואת הפעולות על Redis. אבדוק את שניהם: ה-DB כנראה צריך proxy ל-connections ו-read replicas, ו-Redis אולי עוד shard. אם התעבורה מגיעה ב-spikes, autoscaling לא יספיק בזמן, ואשאיר headroom או scaling מתוזמן. ואם יש gRPC על L4, אוודא שהאיזון הוא לפי בקשה."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מתי vertical scaling הוא הבחירה הנכונה?", a: "כשהרכיב קשה לפיצול (DB יחיד), כשהעומס עדיין בתוך מה שמכונה גדולה מחזיקה, וכשמורכבות של sharding לא מוצדקת. החסרונות: תקרה, מחיר לא לינארי, SPOF (מתמודדים עם replica ו-failover)." },
        { q: "2 · מה המחיר של sticky sessions?", a: "פיזור לא אחיד, ניתוק בזמן scale-in/deploy, אובדן state כש-instance נופל, ו-autoscaling שמאזן לאט. חלופות: state חיצוני (Redis), token חתום, או consistent hashing כשצריך locality." },
        { q: "3 · מה ההבדל בין L4 ל-L7 load balancer, ומתי L4 עושה בעיה?", a: "L4 מאזן connections בלי להבין HTTP: מהיר, latency נמוך. L7 מבין בקשות: ניתוב, TLS, retries, איזון לפי בקשה. עם connections ארוכים (HTTP/2, gRPC, keep-alive) L4 משאיר את כל הבקשות על אותו backend, ו-pods חדשים לא מקבלים תעבורה." },
        { q: "4 · למה power of two choices עובד כל כך טוב?", a: "בחירה אקראית יוצרת עומס מקסימלי גבוה בגלל צירופי מקרים. בחירה של הפחות עמוס מבין שניים אקראיים מורידה את העומס המקסימלי בסדר גודל, בלי state גלובלי. מתאים ל-LBs מבוזרים שכל אחד רואה רק חלק מהתמונה." },
        { q: "5 · איך autoscaling של שירות יכול להפיל את ה-DB?", a: "כל instance חדש פותח pool של connections. 10 → 100 instances × 20 = 2,000 connections, ו-Postgres קורס מ-connections (כל אחד הוא process עם זיכרון). פתרון: connection proxy (PgBouncer/RDS Proxy), pool קטן לכל instance, ותקרה ל-scaling." },
        { q: "6 · health check צריך לבדוק את ה-DB או לא?", a: "פשרה. אם כן, תקלה ב-DB מוציאה את כל ה-instances וה-LB לא שולח לאף אחד, גם לבקשות שלא צריכות DB. אם לא, instance שלא מצליח להגיע ל-DB ממשיך לקבל תעבורה. מקובל: liveness פשוט, readiness עם בדיקה זולה של תלות מקומית, ו-LB שמתנהג fail open כשכל היעדים לא בריאים." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "הצעתם autoscaling לפי CPU ב-60%. המראיין: 'כל בוקר ב-9:00 יש קפיצה פי 4 תוך 20 שניות, והמשתמשים מקבלים 503 לשלוש דקות.'",
          choices: [
            { label: "להוריד את הסף ל-40% CPU", outcome: "ה-scale-out עדיין לוקח דקות. מתחילים מוקדם יותר, אבל זה לא פותר spike של 20 שניות.", good: false },
            { label: "Scheduled scaling לפני 9:00, headroom קבוע, ו-load shedding או תור לחלק שלא דחוף בזמן ה-spike", outcome: "נכון. כשהדפוס ידוע, מתכוננים מראש. autoscaling ריאקטיבי איטי מדי ל-spikes קצרים.", good: true },
          ] },
        { situation: "המראיין: 'יש לכם cache מקומי בזיכרון בכל instance. ה-hit rate נמוך, 30%, כי כל בקשה נוחתת על instance אקראי.'",
          choices: [
            { label: "Consistent hashing לפי מפתח ב-LB, כך שאותו URL מגיע לאותו instance, עם virtual nodes ושכבת Redis משותפת", outcome: "נכון. locality מעלה את ה-hit rate של ה-cache המקומי. המחיר: hot key על instance אחד, ומפתחות שזזים בזמן scaling. Redis משותף מאחור מכסה את ה-misses.", good: true },
            { label: "להגדיל את הזיכרון של כל instance", outcome: "כל instance עדיין רואה את כל המפתחות, אז הזיכרון מתמלא בכפילויות. locality או cache משותף פותרים, לא עוד זיכרון.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- Horizontal דורש stateless. רכיבים עם state צריכים אסטרטגיה משלהם.
- Sticky sessions עולים בפיזור ובזמינות. מעדיפים state חיצוני או consistent hashing.
- L4 מאזן connections, L7 מאזן בקשות. gRPC/HTTP2 על L4 = חוסר איזון.
- Least outstanding requests / power of two choices עדיפים על round robin כשהבקשות לא שוות.
- Autoscaling: metric נכון (concurrency או queue depth), זמן תגובה, flapping, והגנה על ה-DB מ-connections.`),
    ],
    takeaways: [
      "'נוסיף שרתים' נכון רק לשכבה ה-stateless. התשובה צריכה לכלול את מה שקורה לרכיב המשותף.",
      "האלגוריתם של ה-LB חשוב כשהבקשות לא שוות: least outstanding requests או power of two choices.",
      "L4 מול L7: connections ארוכים (gRPC) דורשים איזון לפי בקשה.",
      "Autoscaling איטי מ-spikes. headroom, scheduled scaling ו-load shedding משלימים אותו.",
    ],
    interview_tips: [
      "כשאומרים 'auto scaling', אמרו לפי איזה metric ולמה. זה ההבדל בין סיסמה לתכנון.",
      "הזכירו את ה-connections ל-DB בכל פעם שמתרחבים. מראיינים מחפשים את זה.",
      "סיפור קצר אמיתי (gRPC שלא התאזן, health check שהפיל הכול) שווה יותר מהגדרות.",
    ],
    test: quizTest([
      mcq("שירות gRPC מאחורי NLB (L4). אחרי scale-out מ-10 ל-30 pods, ה-pods החדשים כמעט ריקים. למה?", ["NLB לא תומך ב-gRPC", "L4 מאזן connections, וה-connections הארוכים הקיימים נשארים על ה-pods הישנים", "ה-pods החדשים לא עברו health check", "gRPC עובד רק עם sticky sessions"], 1, "צריך L7 או client-side balancing, או max connection age."),
      mcq("worker שקורא מ-SQS. מה ה-metric הטוב ביותר ל-autoscaling?", ["CPU", "מספר ההודעות הממתינות בתור לכל worker (backlog per worker)", "זיכרון", "מספר ה-errors"], 1, "backlog משקף ישירות את הפער בין קצב ההגעה לקצב העיבוד."),
      mcq("מה היתרון של power of two choices על בחירה אקראית?", ["הוא מבטיח פיזור מושלם", "הוא מוריד מאוד את העומס המקסימלי בלי צורך במצב גלובלי של כל השרתים", "הוא שומר sticky sessions", "הוא עובד רק ב-L4"], 1, "בחירה בין שניים אקראיים כמעט מבטלת את ה'צירופים הרעים' של אקראיות."),
      mcq("health check של ה-instances בודק query ל-DB. ה-DB מאט ל-3 שניות. מה הסיכון?", ["אין סיכון", "כל ה-instances מסומנים לא בריאים ומוצאים מהסבב, ומתקבלת outage מלאה גם לבקשות שלא צריכות DB", "ה-DB יתאושש מהר יותר", "ה-LB יעבור ל-round robin"], 1, "health check עמוק מדי הופך תקלה חלקית לכוללת."),
      mcq("שירות Lambda מתרחב ל-800 invocations במקביל, כל אחד פותח connection ל-Postgres. מה הבעיה ומה הפתרון?", ["אין בעיה, Postgres מתרחב", "יותר מדי connections ל-Postgres. RDS Proxy / PgBouncer ותקרת concurrency", "Lambda לא יכול להתחבר ל-Postgres", "צריך sticky sessions"], 1, "כל connection ב-Postgres הוא process. proxy משתף מעט connections בין הרבה clients."),
    ],
    "הסבירו במילים שלכם: שירות stateless מקבל פי 3 תעבורה. מה משתנה בכל שכבה (LB, instances, autoscaling, Redis, DB), ומה עלול להישבר למרות ש'הוספתם שרתים'? תנו לפחות שתי דוגמאות קונקרטיות.",
    "תשובה חזקה: (1) instances: horizontal, autoscaling לפי concurrency או RPS, ו-headroom ל-spikes; (2) LB: האלגוריתם (least outstanding / P2C), L7 ל-connections ארוכים; (3) DB: connections מתפוצצים, ולכן proxy ו-pool קטן, read replicas, ובדיקה של מה שמגיע אחרי ה-cache; (4) Redis/cache: פעולות לשנייה, hot keys, shards; (5) דוגמאות קונקרטיות כמו gRPC על L4, connections מ-Lambda, או health check עמוק. ניקוד נמוך ל'מוסיפים שרתים ו-auto scaling' בלי רכיבים משותפים."),
  }),

  "hs-caching": lesson({
    title: "Caching בסקייל: אסטרטגיות, Invalidation ו-Stampede",
    intro: "Cache הוא הכלי הכי חזק לסקייל, והמקור הכי נפוץ לבאגים מוזרים: נתונים ישנים, DB שקורס כשה-cache מתרוקן, ו-shard אחד ש'נשרף' בגלל מפתח אחד. בשיעור: איך בוחרים אסטרטגיה, איך מבטלים נתונים, ואיך מגינים על ה-DB כשה-cache נכשל.",
    blocks: [
      text("הבעיה", `ה-backend של המוניטין (מאיפה מגיעה התשובה "ה-URL הזה זדוני") עומד ב-2K RPS. התוסף שולח 35K RPS. בלי cache אין מערכת. עם cache של 95% hit rate, ה-DB מקבל 1.75K RPS ועומד בזה.

אבל עכשיו המערכת **תלויה** ב-cache. אם ה-hit rate יורד ל-80%, ה-DB מקבל 7K, פי 4. אם ה-cache מתרוקן (restart, deploy, failover), ה-DB מקבל 35K והוא קורס. ה-cache הפך מאופטימיזציה לחלק מהקיבולת.

ובמוצר אבטחה יש עוד שאלה: **כמה stale מותר להיות?** URL שהיה בטוח לפני שעה והפך לפישינג לפני דקה. cache עם TTL של שעה יגיד "בטוח" עוד 59 דקות. זו לא שאלה טכנית, זו דרישה של המוצר.`),
      text("שלוש אסטרטגיות הכתיבה והקריאה", `**Cache-aside (lazy loading):** האפליקציה קוראת מה-cache. ב-miss היא קוראת מה-DB וכותבת ל-cache. בכתיבה: מעדכנים את ה-DB ו**מוחקים** את המפתח מה-cache (לא מעדכנים אותו).
- הכי נפוץ. ה-cache מכיל רק מה שבאמת נקרא. כשל של ה-cache = איטיות, לא שגיאות.
- החסרונות: ה-miss הראשון איטי, ויש race שיכול להשאיר ערך ישן (בהמשך).

**Write-through:** כל כתיבה הולכת ל-cache ול-DB יחד (בדרך כלל שכבת cache שכותבת ל-DB באופן סינכרוני).
- ה-cache תמיד מעודכן. קריאה אחרי כתיבה מחזירה את הערך החדש.
- כתיבות איטיות יותר (שני יעדים), וה-cache מלא בנתונים שאולי לא ייקראו.

**Write-behind (write-back):** הכתיבה הולכת ל-cache, וה-cache כותב ל-DB באופן אסינכרוני, ב-batches.
- כתיבות מהירות מאוד, ו-batching מוריד עומס מה-DB.
- **סיכון לאובדן נתונים** אם ה-cache נופל לפני שהוא כתב. מתאים למונים, analytics, ו-state שאפשר לשחזר. לא מתאים לתשלומים.

**Read-through:** כמו cache-aside, אבל ה-cache (או ספרייה) טוען מה-DB בעצמו ב-miss. מפשט את הקוד ומאפשר request coalescing במקום אחד.`),
      text("Invalidation: הבעיה הקשה", `**1. TTL:** הפשוט ביותר. stale לכל היותר TTL. מגדירים לפי מה שהמוצר מרשה. מוסיפים **jitter** ל-TTL (למשל 300s ± 10%), אחרת מפתחות שנטענו יחד יפוגו יחד.

**2. מחיקה בכתיבה (cache-aside):** מוחקים ולא מעדכנים. למה? כי עדכון יוצר race: שתי כתיבות מקבילות יכולות לכתוב ל-DB בסדר אחד ול-cache בסדר הפוך.

**3. ה-race שנשאר גם עם מחיקה:**
1. קורא A מקבל miss, קורא מה-DB את הערך הישן (v1).
2. כותב B מעדכן את ה-DB ל-v2 ומוחק את המפתח.
3. A כותב v1 ל-cache.
עכשיו ה-cache מחזיק v1 עד ה-TTL. פתרונות: TTL קצר כרשת ביטחון; כתיבה ל-cache עם version או timestamp ובדיקה שלא דורסים ערך חדש יותר; או "delayed double delete" (מוחקים שוב אחרי כמה מאות ms). אף אחד לא מושלם, וכדאי לומר את זה.

**4. Event-driven invalidation:** כל שינוי ב-DB מפרסם אירוע (CDC: Debezium, DynamoDB Streams), ו-consumer מוחק או מעדכן את ה-cache. מנתק בין הכותב ל-cache, ועובד גם כשיש הרבה כותבים. המחיר: עוד רכיב, ו-lag של שניות.

**במוצר אבטחה:** פיד של threat intel מסמן דומיין כזדוני. אירוע \`verdict_changed\` מוחק את המפתח מה-cache בכל region, ו-TTL קצר (נניח 5 דקות) תופס את מה שהאירוע פספס. ל-verdict "זדוני" אפשר TTL ארוך יותר, כי שינוי מזדוני לבטוח פחות דחוף.`),
      text("Cache Stampede, Thundering Herd ו-Hot Keys", `**Cache stampede (dog-piling):** מפתח פופולרי פג. באותה מילישנייה 2,000 בקשות מקבלות miss ו-2,000 שאילתות זהות הולכות ל-DB.

**פתרונות:**
- **Request coalescing / single-flight:** רק בקשה אחת לכל מפתח הולכת ל-DB, והשאר מחכות לתוצאה שלה. בתוך תהליך: map של promises לפי מפתח. בין שרתים: lock קצר ב-Redis (\`SET lock:key NX PX 2000\`). מי שלא קיבל את ה-lock מחכה קצת או מחזיר ערך ישן.
- **Stale-while-revalidate:** שומרים את הערך גם אחרי ה"תפוגה הרכה". בקשות מקבלות את הערך הישן מייד, ובקשה אחת מרעננת ברקע. ה-latency נשאר נמוך, וה-DB רואה בקשה אחת.
- **Probabilistic early expiration (XFetch):** כל בקשה, ככל שמתקרבים ל-TTL, "מגרילה" אם לרענן מוקדם. הרענון מתפזר בזמן ולא קורה בבת אחת.
- **TTL עם jitter:** מונע תפוגה סינכרונית של הרבה מפתחות.

**Thundering herd** הוא המקרה הכללי: הרבה לקוחות מתעוררים יחד (אחרי restart, אחרי ש-circuit breaker נסגר, בתחילת חלון). אותם כלים: jitter, coalescing, וחזרה הדרגתית.

**Cold cache אחרי restart:** Redis ריק = כל הבקשות ל-DB. לכן: replicas ו-failover (לא restart ריק), **cache warming** של המפתחות החמים לפני שמעבירים תעבורה, ו-load shedding על miss כשה-DB עמוס.

**Hot keys ב-cache:** דומיין אחד (למשל google.com) מקבל 5% מכל הבקשות. כל הבקשות האלה על shard אחד.
- **Local in-process cache** (L1) עם TTL קצר (1–5 שניות) מעל Redis (L2). המפתחות הכי חמים כמעט לא מגיעים ל-Redis.
- **שכפול המפתח:** \`verdict:google.com:{0..9}\` וקריאה מאחד אקראי.
- **Read replicas** של Redis לקריאות.`),
      diagram("שכבות cache עם הגנה מ-stampede", `flowchart LR
  REQ["Request"] --> L1["L1 in-process cache, TTL 2s"]
  L1 -- "miss" --> L2[("Redis L2, TTL 5m + jitter")]
  L2 -- "hit, soft-expired" --> SWR["Serve stale, refresh in background"]
  L2 -- "miss" --> SF{"Single-flight lock acquired?"}
  SF -- "yes" --> DB[("Reputation DB")]
  SF -- "no" --> WAIT["Wait briefly or serve stale"]
  DB --> FILL["Fill L2"]
  EVT["verdict_changed events"] --> DEL["Delete keys in all regions"]`),
      check("מפתח פופולרי פג, ו-3,000 בקשות מגיעות ל-DB בבת אחת. מה הפתרון הכי ישיר?",
        ["להגדיל את ה-TTL לשבוע", "Single-flight / request coalescing, ו-stale-while-revalidate", "להוסיף read replica ל-DB", "להחליף ל-write-through"], 1,
        "הבעיה היא כפילות של אותה עבודה. coalescing משאיר בקשה אחת ל-DB. SWR מגיש ערך ישן בינתיים. TTL ארוך רק מזיז את הבעיה ומגדיל stale."),
      text("Negative caching ומה לא לשים ב-cache", `- **Negative caching:** לשמור גם "לא נמצא" (למשל URL שאין עליו מידע). אחרת, URLs לא מוכרים (שהם רוב ה-long tail) תמיד מגיעים ל-DB, ותוקף יכול להפיל את ה-DB עם URLs אקראיים. TTL קצר יותר מתשובה חיובית.
- **Cache penetration:** בקשות למפתחות שלא קיימים ולא יתקיימו. Bloom filter של מפתחות קיימים לפני ה-DB, או negative caching.
- **מה לא לשים:** נתונים שה-stale שלהם מסוכן (הרשאות שהוסרו, יתרות), אלא אם יש invalidation אמין. וגם לא נתונים פרטיים במפתחות משותפים (cache key בלי tenant = דליפה בין לקוחות).
- **Cache key:** חייב לכלול את כל מה שמשפיע על התשובה: tenant, שפה, גרסת API, וגרסת המודל שמייצר את ה-verdict.`),
      example("דוגמה: מה עושים כש-Redis של ה-cache נופל?", `**ההנחה:** 35K RPS, hit rate של 95%, DB שעומד ב-3K RPS.

**בלי תכנון:** כל הבקשות הולכות ל-DB. 35K מול 3K. ה-DB קורס, וגם אחרי ש-Redis חוזר, הוא ריק, אז ה-DB ממשיך לקרוס.

**עם תכנון:**
1. **L1 מקומי** בכל instance מכסה את המפתחות הכי חמים, נניח 40% מהתעבורה.
2. **Concurrency limit מול ה-DB** (bulkhead): לכל היותר X שאילתות במקביל מכל instance. מעבר לזה, לא מחכים.
3. **Fallback של המוצר:** כשאין verdict בזמן, התוסף משתמש ברשימת החסימה המקומית ומסמן "לא נבדק". ההגנה מצטמצמת אבל לא נעלמת.
4. **Warming:** לפני שמחזירים תעבורה מלאה, טוענים את 100K המפתחות הכי חמים.
5. **Replica ו-failover** מקטינים את ההסתברות שזה יקרה בכלל.

**מה אומרים בראיון:** "ה-cache הוא חלק מהקיבולת, ולכן צריך תוכנית ליום שהוא ריק."`),
      text("Edge cases ותרחישי כשל", `- **Inconsistent invalidation בין regions:** האירוע הגיע ל-us-east אבל לא ל-eu-west. TTL כרשת ביטחון, ו-metric של lag לכל region.
- **ערכים גדולים:** מפתח של 5MB ב-Redis חוסם את ה-thread בזמן הקריאה ומעמיס את הרשת. מפצלים או דוחסים, ושומרים ב-object storage עם מצביע.
- **Serialization:** שינוי בפורמט בזמן deploy. גרסה במפתח (\`v3:verdict:...\`) מאפשרת rollout בלי לקרוא פורמט ישן.
- **Eviction:** LRU ב-maxmemory מוחק מפתחות לפני ה-TTL. hit rate יורד בלי סיבה נראית. מנטרים evictions.
- **Hit rate ממוצע מטעה:** 95% hit rate כללי יכול להסתיר 50% על endpoint אחד יקר. מנטרים לפי endpoint או prefix.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "איך הייתם עושים caching ל-API של מוניטין URLs?"

> **חלשה:** "Redis עם TTL של שעה. אם יש miss, הולכים ל-DB."

> **חזקה:** "Cache-aside עם Redis, ו-L1 מקומי קצר מעליו בשביל המפתחות החמים. ה-TTL נקבע לפי כמה stale המוצר מרשה. בגלל שזה מוצר אבטחה, verdict שמשתנה ל'זדוני' צריך להגיע מהר, אז יש invalidation לפי אירועים ו-TTL קצר כרשת ביטחון. כדי שה-DB לא יקרוס: single-flight לכל מפתח, stale-while-revalidate, jitter ב-TTL, negative caching ל-URLs לא מוכרים, ו-concurrency limit מול ה-DB. ואני מתייחס ל-cache כחלק מהקיבולת, אז יש תוכנית ל-cache ריק: warming, fallback של המוצר ו-alert על hit rate."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה ההבדל בין cache-aside, write-through ו-write-behind? מתי כל אחד?", a: "Cache-aside: האפליקציה טוענת ב-miss ומוחקת בכתיבה. ברירת מחדל לקריאות. Write-through: כתיבה ל-cache ול-DB יחד, cache תמיד מעודכן, כתיבות איטיות יותר. Write-behind: כתיבה ל-cache ואסינכרונית ל-DB, מהיר מאוד, סיכון לאובדן, מתאים למונים ו-analytics." },
        { q: "2 · למה בכתיבה מוחקים את המפתח ולא מעדכנים אותו?", a: "שתי כתיבות מקבילות יכולות לעדכן את ה-DB בסדר אחד ואת ה-cache בסדר הפוך, וה-cache נשאר עם ערך ישן. מחיקה פשוטה יותר, ותמיד מכריחה טעינה מה-DB. עדיין יש race של read-after-delete, ולכן TTL כרשת ביטחון או versioning." },
        { q: "3 · מה זה cache stampede ושלוש דרכים למנוע אותו?", a: "מפתח חם פג והרבה בקשות הולכות ל-DB יחד. מניעה: single-flight / lock לכל מפתח, stale-while-revalidate, probabilistic early expiration, TTL עם jitter." },
        { q: "4 · איך מתמודדים עם hot key ב-Redis של ה-cache?", a: "L1 מקומי עם TTL קצר; שכפול המפתח ל-N עותקים וקריאה אקראית; read replicas. הוספת shards לא עוזרת, כי מפתח אחד יושב על shard אחד." },
        { q: "5 · Redis של ה-cache נפל וחזר ריק. ה-DB קורס. מה הייתם עושים אחרת?", a: "Replicas ו-failover (לא restart ריק); L1 מקומי; concurrency limit ו-load shedding מול ה-DB; warming של המפתחות החמים לפני תעבורה מלאה; fallback של המוצר. ומבינים שה-cache הוא חלק מהקיבולת." },
        { q: "6 · איך מבטיחים ששינוי של verdict ל'זדוני' מגיע למשתמשים תוך פחות מדקה בכל ה-regions?", a: "אירוע verdict_changed על stream שמשוכפל לכל region, consumers שמוחקים או מעדכנים את המפתחות, ו-TTL קצר כרשת ביטחון למקרה שהאירוע אבד. מנטרים lag לכל region. ואם יש CDN או L1, גם אותם (TTL קצר או purge)." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'תוקף שולח מיליון URLs אקראיים בדקה. אף אחד מהם לא ב-cache.'",
          choices: [
            { label: "להגדיל את ה-cache", outcome: "URLs אקראיים לא יחזרו, אז cache גדול יותר לא עוזר. כל אחד מהם הוא miss.", good: false },
            { label: "Rate limit לפי מקור, negative caching, Bloom filter או בדיקה זולה מקדימה, ו-concurrency limit מול ה-DB", outcome: "נכון. זה cache penetration. מגינים על ה-DB בכמה שכבות, ומגבילים את מי ששולח את זה.", good: true },
          ] },
        { situation: "המראיין: 'קיבלתם ערך ישן מה-cache אחרי עדכון, למרות שמחקתם את המפתח. איך זה קרה?'",
          choices: [
            { label: "קורא קיבל miss, קרא ערך ישן מה-DB, ואז כתב אותו ל-cache אחרי שהכותב מחק", outcome: "נכון. זה ה-race הקלאסי של cache-aside. פתרונות: versioning, delayed double delete, TTL קצר, או invalidation מ-CDC.", good: true },
            { label: "Redis לא מוחק מפתחות מייד", outcome: "DEL ב-Redis מיידי. הבעיה היא סדר הפעולות בין קורא לכותב.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- Cache-aside כברירת מחדל: מוחקים בכתיבה, TTL כרשת ביטחון.
- Write-through לעקביות בקריאה אחרי כתיבה, write-behind לכתיבות מהירות שמותר לאבד.
- TTL נקבע לפי ה-staleness שהמוצר מרשה. במוצר אבטחה, verdict זדוני צריך invalidation מהיר.
- Stampede: single-flight, stale-while-revalidate, jitter.
- Hot keys: L1 מקומי, שכפול מפתחות.
- ה-cache הוא חלק מהקיבולת: warming, fallback ו-alert על hit rate.`),
    ],
    takeaways: [
      "TTL הוא החלטת מוצר: כמה stale מותר. במוצר אבטחה, שינוי ל'זדוני' צריך invalidation מבוסס אירועים.",
      "Cache-aside מוחק ולא מעדכן, ועדיין יש race. TTL ו-versioning מכסים אותו.",
      "Stampede ו-thundering herd נפתרים ב-coalescing, stale-while-revalidate ו-jitter.",
      "כשה-cache הוא חלק מהקיבולת, צריך תוכנית ל-cache ריק: warming, load shedding ו-fallback.",
    ],
    interview_tips: [
      "שאלו 'כמה stale מותר?' לפני שאתם בוחרים TTL. זו שאלה של מוצר, ומראיינים אוהבים אותה.",
      "הזכירו את ה-race של cache-aside בעצמכם. זה סימן לניסיון אמיתי.",
      "אמרו 'ה-cache הוא חלק מהקיבולת' והסבירו מה קורה כשהוא ריק.",
    ],
    test: quizTest([
      mcq("מונה צפיות שמתעדכן 50K פעמים בשנייה. מותר לאבד כמה שניות של עדכונים. מה מתאים?", ["Write-through", "Write-behind עם batching ל-DB", "Cache-aside עם מחיקה בכל עדכון", "בלי cache"], 1, "Write-behind מאחד הרבה עדכונים לכתיבה אחת. אובדן קטן מקובל כאן."),
      mcq("למה מוסיפים jitter ל-TTL?", ["כדי להצפין את המפתח", "כדי שמפתחות שנטענו יחד לא יפוגו יחד ויגרמו ל-stampede", "כדי לחסוך זיכרון", "כי Redis דורש את זה"], 1, "תפוגה סינכרונית = גל של misses."),
      mcq("URLs לא מוכרים הם 40% מהבקשות, ותמיד מגיעים ל-DB. מה עוזר?", ["TTL ארוך יותר לתשובות חיוביות", "Negative caching של 'אין מידע' עם TTL קצר", "Write-through", "להגדיל את ה-DB"], 1, "מבלי לשמור גם 'לא נמצא', ה-long tail תמיד מגיע ל-DB."),
      mcq("google.com מקבל 6% מכל הבקשות, ו-shard אחד של Redis ב-90% CPU. מה הפתרון?", ["עוד shards", "L1 cache מקומי עם TTL קצר, או שכפול המפתח לכמה עותקים", "TTL ארוך יותר", "write-behind"], 1, "מפתח אחד = shard אחד. מורידים את מספר הקריאות אליו."),
      mcq("עדכון verdict ל'זדוני' מגיע לחלק מה-regions אחרי 20 דקות. ה-TTL הוא 30 דקות. מה התיקון הנכון?", ["להעלות את ה-TTL", "invalidation מבוסס אירועים לכל region, ו-TTL קצר יותר כרשת ביטחון עם ניטור lag", "write-behind", "להסיר את ה-cache"], 1, "אירועים לעדכון מהיר, TTL לרשת ביטחון."),
    ],
    "מראיין שואל: 'יש לנו API לבדיקת מוניטין של URL ב-35K RPS ו-DB שעומד ב-3K. תאר לי את אסטרטגיית ה-caching, ומה קורה ביום ש-Redis חוזר ריק אחרי failover.' ענו במילים שלכם.",
    "תשובה חזקה: (1) cache-aside, L1 מקומי + Redis, חישוב של hit rate נדרש (35K → 3K מחייב לפחות ~91%); (2) TTL לפי staleness מותרת, invalidation לפי אירועים ל-verdict זדוני; (3) stampede: single-flight, SWR, jitter; (4) negative caching ל-URLs לא מוכרים; (5) cache ריק: warming, concurrency limit ו-load shedding מול ה-DB, fallback של המוצר, replicas כדי שזה לא יקרה; (6) מדידת hit rate לפי endpoint. ניקוד נמוך ל-'Redis עם TTL' בלי תוכנית כשל."),
  }),

  "hs-overload": lesson({
    title: "עומס יתר: Backpressure, Load Shedding ו-Graceful Degradation",
    intro: "כל מערכת תקבל יום אחד יותר תעבורה ממה שהיא יכולה לשרת. השאלה היא רק איך היא נכשלת: האם היא ממשיכה לשרת חלק מהבקשות היטב, או שכל הבקשות נכשלות לאט. השיעור הזה עוסק בהבדל בין שתי התוצאות, ובאיך מוצאים את צוואר הבקבוק לפני שזה קורה.",
    blocks: [
      text("הבעיה", `כשהביקוש גדול מהקיבולת, הבקשות העודפות לא נעלמות. הן ממתינות: בתור של ה-LB, ב-thread pool, ב-connection pool, בתור של ההודעות. ההמתנה הזאת היא הבעיה:
- **ה-latency עולה לכולם**, גם לבקשות שהמערכת הייתה יכולה לשרת.
- **ה-clients עושים timeout וחוזרים**, כך שהעומס גדל דווקא כשהמערכת חלשה.
- **עבודה מבוזבזת:** השרת מסיים לעבד בקשה שה-client כבר ויתר עליה לפני 3 שניות.
- **Goodput** (בקשות מוצלחות שהגיעו בזמן) יורד לאפס, למרות שה-throughput נראה גבוה.

**מערכת בריאה תחת עומס יתר** ממשיכה לשרת את מה שהיא יכולה, היטב, ודוחה את השאר מהר. זה מה שהשיעור מלמד.`),
      text("Backpressure", `**Backpressure** = מנגנון שבו רכיב עמוס מאותת למי שמזין אותו להאט, במקום לצבור עבודה בלי סוף.

**דוגמאות:**
- **תור חסום (bounded):** כשהתור מלא, ה-producer נחסם או מקבל שגיאה. תור לא חסום רק מזיז את הבעיה לזיכרון ואז ל-OOM.
- **TCP flow control:** receiver איטי מקטין את ה-window, וה-sender מאט.
- **Pull-based consumers:** worker מושך הודעות רק כשיש לו מקום (SQS, Kafka). ה-broker לא דוחף מעבר ליכולת. זה backpressure טבעי.
- **Reactive streams / gRPC flow control:** הצרכן מבקש N פריטים.
- **HTTP:** 429/503 עם Retry-After הם backpressure ללקוח.

**איפה זה נשבר:** שירות סינכרוני שמקבל HTTP לא יכול "להאט" את המשתמשים. backpressure עובד יפה בין רכיבים פנימיים, ומול הלקוח החיצוני מגיעים בסוף ל-load shedding.

**שאלה שכדאי לשאול בתכנון:** "מה קורה כשהצרכן איטי מהיצרן לאורך שעה?" אם התשובה היא "התור גדל", צריך לשאול גם עד כמה, ומה קורה אז.`),
      text("Load Shedding", `**Load shedding** = השרת דוחה בכוונה חלק מהבקשות כדי לשרת את השאר היטב.

**איך מחליטים מתי לזרוק:**
- **Concurrency limit:** יותר מ-N בקשות פעילות → דוחים. פשוט ויעיל. ה-N נקבע ב-load test, או באופן דינמי (adaptive concurrency, כמו ב-Netflix concurrency-limits או ב-Envoy, שמחפשים את ה-N שבו ה-latency מתחיל לעלות).
- **זמן בתור:** בקשה שהמתינה יותר מ-X ms נזרקת לפני שמתחילים לעבד אותה. ה-client כנראה כבר ויתר.
- **Deadline propagation:** ה-client שולח deadline (gRPC עושה את זה), וכל שירות בדרך בודק כמה זמן נשאר. אם לא נשאר מספיק, לא מתחילים.
- **מצב משאבים:** CPU, זיכרון, אורך תור.

**את מי זורקים (priority):**
- מגדירים עדיפויות מראש: critical (בדיקת URL של משתמש), normal (API של B2B), sheddable (analytics, prefetch, retries).
- זורקים קודם את הנמוכות.
- **LIFO תחת עומס:** כשיש תור, משרתים קודם את החדשות (שה-client עוד מחכה להן), ולא את הישנות. Facebook תיארו את זה ("adaptive LIFO").

**הדחייה חייבת להיות זולה:** 503 מהיר, בלי לקרוא ל-DB, בלי לוגים כבדים. אחרת, הדחייה עצמה מעמיסה.`),
      diagram("דחייה מוקדמת וזולה", `flowchart LR
  IN["Incoming request"] --> P{"Priority"}
  P --> C{"In-flight above limit?"}
  C -- "no" --> Q{"Deadline still ok?"}
  C -- "yes, low priority" --> D1["503 fast + Retry-After"]
  C -- "yes, critical" --> Q
  Q -- "yes" --> W["Do the work"]
  Q -- "no" --> D2["Drop: client already gave up"]
  W --> DEG{"Dependency slow?"}
  DEG -- "yes" --> FB["Degraded answer"]
  DEG -- "no" --> FULL["Full answer"]`),
      text("Graceful Degradation", `**Graceful degradation** = כשחלק מהמערכת לא זמין או עמוס, מחזירים תשובה פחות טובה במקום שגיאה.

**דוגמאות במוצר אבטחה (היפותטי):**
- **ניתוח עומק לא זמין:** מחזירים verdict לפי רשימות מוניטין בלבד, בלי סריקת התוכן. ומסמנים את ה-verdict כ"חלקי".
- **ה-threat intel החיצוני איטי:** משתמשים במידע מה-cache גם אם הוא בן שעה (stale-on-error).
- **ה-API לא זמין בכלל:** התוסף בודק מול רשימת חסימה מקומית שהוא הוריד מה-CDN.
- **ה-dashboard של הלקוח איטי:** מציגים נתונים מאתמול עם הודעה.

**העיקרון:** ה-fallback מתוכנן ונבדק **מראש**. fallback שלא הופעל אף פעם הוא כנראה שבור. וחשוב: ה-fallback לא צריך להיות יקר יותר מהמסלול הרגיל. fallback שקורא ל-DB כשה-cache נפל רק מעביר את הבעיה.

**Feature flags ו-"kill switches":** אפשרות לכבות תכונה לא קריטית (למשל העשרת תשובות עם מידע נוסף) תוך שניות, כשצריך לפנות קיבולת.`),
      check("ה-API מקבל פי 2 מהקיבולת שלו. מה עדיף?",
        ["לקבל את כל הבקשות לתור לא חסום, ובסוף כולן ייענו", "להגביל concurrency, לדחות מהר בקשות בעדיפות נמוכה, ולשרת את השאר בזמן", "להגדיל את ה-timeout של ה-clients", "לעשות restart לשרתים"], 1,
        "תור לא חסום מעלה את ה-latency לכולם ומבזבז עבודה על בקשות שה-clients כבר ויתרו עליהן. load shedding שומר על goodput."),
      text("איתור Bottlenecks", `**השיטה (USE, של Brendan Gregg):** לכל משאב בודקים **U**tilization (כמה הוא עסוק), **S**aturation (כמה עבודה ממתינה לו) ו-**E**rrors. משאבים: CPU, זיכרון, דיסק, רשת, וגם משאבים לוגיים: thread pools, connection pools, locks, file descriptors, מכסות.

**לשירותים: RED.** **R**ate, **E**rrors, **D**uration לכל endpoint ולכל תלות.

**איך מוצאים בפועל:**
1. **מתחילים מהתסמין:** איזה endpoint, איזה percentile, ממתי.
2. **Distributed tracing** על הבקשות האיטיות: באיזה span הזמן הולך?
3. **Saturation:** איפה יש תור? ב-pool של ה-DB? ב-event loop של Node.js (event loop lag)? ב-GC?
4. **מה השתנה:** deploy, עומס, נתונים, תלות.
5. **מודדים ולא מנחשים:** profiler (flame graph), slow query log, EXPLAIN.

**צווארי בקבוק נפוצים ב-backend:**
- connection pool ל-DB קטן מדי (או גדול מדי, ואז ה-DB קורס).
- שאילתה אחת בלי אינדקס, שהתחילה להיות איטית כשהטבלה גדלה.
- lock contention: שורה אחת שכולם מעדכנים (counter גלובלי).
- event loop חסום ב-Node.js בגלל JSON.parse של payload ענק או regex כבד.
- serialization ו-logging מוגזמים.
- מכסות: Lambda concurrency, throttling של DynamoDB לפי partition.

**חוק Amdahl:** שיפור של רכיב שתופס 10% מהזמן יכול לחסוך לכל היותר 10%. מוצאים קודם את הרכיב הגדול.`),
      example("דוגמה: ה-incident שבו ה-retries הפילו הכול", `**התרחיש (היפותטי):** בשעה 10:02 ה-threat intel החיצוני מאט מ-50ms ל-2s.

**מה קרה:**
- ה-service קורא לו עם timeout של 5s ו-3 retries. כל בקשה מחכה עד 15 שניות.
- Little's Law: concurrency עלה פי 40. ה-thread pool התמלא, וגם בקשות שלא צריכות את ה-threat intel (כמו URLs שכבר ב-cache) נתקעו בתור.
- ה-clients עשו timeout ו-retry. העומס על ה-service גדל פי 2.
- 10:06: outage מלא.

**מה היה צריך להיות:**
- **Timeout של 200ms** (פי 4 מה-P99 הרגיל), retry אחד עם jitter, ו-retry budget.
- **Bulkhead:** pool נפרד לקריאות ל-threat intel, כך שגם אם הוא מלא, בקשות אחרות ממשיכות.
- **Circuit breaker:** אחרי 50% כשלים, מפסיקים לקרוא לו ל-30 שניות.
- **Graceful degradation:** verdict ממקורות פנימיים בלבד, מסומן כחלקי.
- **Load shedding** של analytics ו-prefetch.

**התוצאה הצפויה:** ה-latency עולה מעט, חלק מה-verdicts פחות מלאים, ואין outage.`),
      text("Edge cases ותרחישי כשל", `- **Metastable failure:** המערכת לא חוזרת לבד גם אחרי שהטריגר נעלם, כי ה-retries שומרים על עומס גבוה. צריך לשבור את הלולאה: להוריד תעבורה, retry budgets, ולהחזיר בהדרגה.
- **Load shedding לא מתואם:** כל שכבה זורקת באקראי. בקשה שעברה 3 שכבות ונזרקת ברביעית בזבזה עבודה בכולן. מעדיפים לזרוק כמה שיותר מוקדם.
- **Priority inversion:** בקשה קריטית תלויה בשירות שזורק את הבקשות "הנמוכות", ושם היא מסווגת נמוך. העדיפות צריכה לעבור לאורך השרשרת (header).
- **Autoscaling מול shedding:** אם זורקים בקשות, ה-CPU לא עולה, וה-autoscaler לא מגיב. ה-autoscaler צריך לראות גם את הבקשות שנזרקו.
- **Fallback שמעמיס:** fallback שקורא ל-DB כשה-cache נפל, או לוג ענק על כל דחייה.`),
      text("תשובה חלשה מול תשובה חזקה", `**השאלה:** "מה קורה במערכת שלכם כשמגיעה פי 3 תעבורה מהקיבולת?"

> **חלשה:** "יש auto scaling, אז נוסיף שרתים."

> **חזקה:** "Autoscaling ייקח דקות, ולא יעזור לרכיבים המשותפים. בזמן הזה, המטרה היא לשמור על goodput. בתוך השירות יש concurrency limit, ומעבר לו דוחים מהר עם 503 ו-Retry-After. דוחים קודם תעבורה שאפשר לוותר עליה, כמו analytics ו-bulk, ושומרים את בדיקות ה-URL של המשתמשים. בקשות שחיכו בתור יותר מה-deadline נזרקות בלי עבודה. בין הרכיבים הפנימיים יש backpressure: תורים חסומים ו-workers ששולפים. ואם תלות לא קריטית איטית, יש degraded mode שמחזיר verdict חלקי."`),
      questions("שאלות ריאיון (מהקל לקשה)", [
        { q: "1 · מה ההבדל בין backpressure ל-load shedding?", a: "Backpressure: מאותתים ליצרן להאט, והעבודה מחכה או נחסמת אצלו (תורים חסומים, pull, flow control). Load shedding: זורקים בכוונה חלק מהעבודה כשאין אפשרות להאט את המקור (תעבורת משתמשים)." },
        { q: "2 · למה תור לא חסום הוא רעיון רע?", a: "הוא מסתיר את הבעיה עד שהזיכרון נגמר, ה-latency של כל פריט עולה בלי גבול, ובזמן שהפריט מעובד הלקוח כבר ויתר. תור צריך גבול, ומדיניות למה שקורה כשהוא מלא." },
        { q: "3 · מה זה goodput ולמה הוא חשוב יותר מ-throughput תחת עומס?", a: "Goodput = בקשות שהצליחו ובזמן. תחת עומס יתר, ה-throughput יכול להישאר גבוה בזמן שכל התשובות מגיעות אחרי ה-timeout, ואין בהן תועלת. load shedding שומר על goodput." },
        { q: "4 · איך מחליטים את מי לזרוק?", a: "עדיפויות מוגדרות מראש לפי ערך עסקי (critical, normal, sheddable), זורקים מהנמוכה. עדיפות מועברת בכל השרשרת. בקשות שה-deadline שלהן עבר נזרקות קודם. ותחת עומס, LIFO במקום FIFO." },
        { q: "5 · מה זה metastable failure?", a: "מצב שבו המערכת נשארת למטה גם אחרי שהטריגר עבר, כי העומס הנגרם (retries, cache ריק, תורים) מחזיק אותה שם. שוברים את הלולאה עם retry budgets, הורדה זמנית של תעבורה, ו-warm-up הדרגתי." },
        { q: "6 · ה-P99 קפץ אחרי deploy, ה-CPU נמוך. איך מאתרים את הצוואר?", a: "CPU נמוך + latency גבוה = המתנה. בודקים saturation: connection pool, locks, event loop lag, thread pool, תלות איטית. traces של הבקשות האיטיות, diff של ה-deploy (שאילתה חדשה, call סינכרוני חדש, timeout שהשתנה)." },
      ]),
      scenario("שאלות המשך: המראיין מאתגר", [
        { situation: "המראיין: 'הוספתם load shedding לפי concurrency של 200. איך יודעים ש-200 הוא המספר הנכון, ומה קורה כשה-instances משתנים?'",
          choices: [
            { label: "קובעים 200 לפי load test, ומשאירים", outcome: "נקודת התחלה סבירה, אבל ה-N הנכון משתנה עם הקוד, עם ה-downstream ועם סוג הבקשות. מספר סטטי יתיישן.", good: false },
            { label: "מתחילים ממספר מ-load test, ועוברים ל-adaptive concurrency שמחפש את ה-N שבו ה-latency מתחיל לעלות. ה-limit הוא לכל instance, אז הוא מתרחב עם ה-instances", outcome: "נכון. adaptive concurrency (בסגנון TCP Vegas/Gradient) מתאים את עצמו למצב. limit לכל instance מתרחב טבעית עם ה-autoscaling.", good: true },
          ] },
        { situation: "המראיין: 'אתם זורקים בקשות, אז ה-CPU נמוך, וה-autoscaler לא מוסיף instances. מה עושים?'",
          choices: [
            { label: "מבססים את ה-autoscaling גם על rate של הבקשות שנזרקו ועל concurrency, לא רק על CPU", outcome: "נכון. ה-autoscaler צריך לראות את הביקוש האמיתי, כולל מה שנדחה.", good: true },
            { label: "מבטלים את ה-load shedding", outcome: "ואז המערכת קורסת. הבעיה היא ה-metric של ה-autoscaler, לא ה-shedding.", good: false },
          ] },
      ]),
      text("סיכום קצר", `- תחת עומס יתר, המטרה היא goodput: לשרת היטב חלק, ולדחות מהר את השאר.
- Backpressure בין רכיבים: תורים חסומים, pull, flow control.
- Load shedding מול המשתמשים: concurrency limit, deadlines, עדיפויות, דחייה זולה.
- Graceful degradation: fallbacks מתוכננים ונבדקים, וזולים מהמסלול הרגיל.
- Bottlenecks: USE ו-RED, tracing של הבקשות האיטיות, saturation לפני utilization.
- Retries הם הדלק של metastable failures.`),
    ],
    takeaways: [
      "מערכת תחת עומס יתר צריכה להחליט מה היא לא עושה. אחרת היא נכשלת בכל דבר.",
      "Backpressure פנימי ו-load shedding חיצוני משלימים אחד את השני. תור חייב להיות חסום.",
      "דחייה חייבת להיות זולה ומוקדמת, ועם עדיפויות שעוברות לאורך השרשרת.",
      "צווארי בקבוק מאתרים לפי saturation (איפה יש המתנה) ו-tracing, לא לפי CPU בלבד.",
    ],
    interview_tips: [
      "אמרו 'goodput' ותסבירו. זה מראה שאתם מבינים למה throughput גבוה יכול להיות כישלון.",
      "בכל תכנון, הוסיפו משפט: 'תחת עומס יתר, אני זורק קודם את X ושומר את Y'.",
      "ספרו incident (אמיתי או היפותטי) עם timeouts ו-retries. זה מחבר את כל המושגים.",
    ],
    test: quizTest([
      mcq("worker קורא מתור, והיצרן מהיר ממנו פי 2 לאורך שעות. התור לא חסום. מה יקרה?", ["כלום, התור יספוג", "התור יגדל עד אובדן זיכרון או עלויות, וה-latency של כל הודעה יעלה בלי גבול", "היצרן יאט אוטומטית", "ה-worker יאיץ"], 1, "תור לא חסום מזיז את הבעיה. צריך גבול, backpressure, והגדלת הצרכנים."),
      mcq("בקשה חיכתה בתור הפנימי 4 שניות, וה-timeout של ה-client הוא 3 שניות. מה עושים?", ["מעבדים אותה, כבר הגיעה", "זורקים אותה בלי לעבד, כי ה-client כבר ויתר", "מעבירים לשרת אחר", "שולחים 429"], 1, "עבודה על בקשה שה-client ויתר עליה היא בזבוז בדיוק כשחסרה קיבולת."),
      mcq("CPU על 20%, P99 עלה פי 10, ה-thread pool מלא. מה הצוואר הסביר?", ["CPU", "המתנה לתלות איטית (DB/API) או ל-lock, שממלאת את ה-pool", "רוחב פס", "זיכרון"], 1, "CPU נמוך עם pool מלא = המתנה. Saturation של משאב לוגי."),
      mcq("ה-threat intel החיצוני נפל. מה graceful degradation נכון ל-API של verdicts?", ["להחזיר 500 לכל בקשה", "להחזיר verdict ממקורות פנימיים ו-cache (stale-on-error), מסומן כחלקי", "לנסות שוב בלולאה עד שיחזור", "להחזיר 'בטוח' לכל URL"], 1, "תשובה פחות מלאה, מסומנת, עדיפה על שגיאה. 'בטוח' תמיד מסוכן במוצר אבטחה."),
      mcq("אחרי שה-DB התאושש מתקלה של 2 דקות, המערכת ממשיכה להיות למטה עוד 20 דקות. מה התופעה?", ["Cache stampede רגיל", "Metastable failure: retries ו-cache ריק מחזיקים עומס גבוה גם אחרי שהטריגר עבר", "Clock skew", "Hot partition"], 1, "שוברים את הלולאה: retry budget, הורדת תעבורה, חזרה הדרגתית."),
    ],
    "הסבירו במילים שלכם, כאילו למראיין: ה-API לבדיקת URLs מקבל פי 3 מהקיבולת למשך 20 דקות. מה המערכת שלכם עושה כדי להמשיך להגן על משתמשים? התייחסו ל-load shedding, לעדיפויות, ל-backpressure ול-graceful degradation.",
    "תשובה חזקה: (1) המטרה: goodput, לא throughput; (2) load shedding: concurrency limit לכל instance, דחייה מהירה וזולה עם 503 ו-Retry-After, וזריקה של בקשות שעבר ה-deadline שלהן; (3) עדיפויות: url-check של משתמשים לפני bulk/analytics, עדיפות שעוברת בשרשרת; (4) backpressure: bulk עובר לתור חסום עם workers; (5) degradation: verdict חלקי ממקורות זמינים, fallback בתוסף (רשימה מקומית); (6) autoscaling לפי ביקוש אמיתי כולל הבקשות שנזרקו; (7) זהירות מ-retries. ניקוד נמוך ל'auto scaling יטפל'."),
  }),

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
