const positiveEnglish = [
    "good value", "value for money", "good", "great", "delicious", "excellent",
    "friendly", "amazing", "helpful", "fresh", "clean", "comfortable", "tasty",
    "affordable", "impressive", "cozy", "cosy", "quick"
].join("|");

const negativeEnglish = [
    "bad", "terrible", "expensive", "overpriced", "slow", "dirty", "rude", "bland",
    "stale", "noisy", "salty", "awful", "poor", "disappointing", "too long",
    "long wait", "wait (?:was|is) (?:very )?long", "took (?:a )?long time", "cold food"
].join("|");

const englishNegation = "\\b(?:not|never|isn't|wasn't|weren't|aren't|didn't|doesn't|don't)\\s+";
const englishModifiers = "(?:(?:very|really|quite|too|particularly|taste|seem|look|feel)\\s+){0,3}";
const negatedEnglishPositive = new RegExp(englishNegation + englishModifiers + "(?:" + positiveEnglish + ")\\b", "gu");
const negatedEnglishNegative = new RegExp(englishNegation + englishModifiers + "(?:" + negativeEnglish + ")\\b", "gu");
const positiveEnglishPattern = new RegExp("\\b(?:" + positiveEnglish + ")\\b", "u");
const negativeEnglishPattern = new RegExp("\\b(?:" + negativeEnglish + ")\\b", "u");

const negatedThaiPositive = /ไม่\s*(?:(?:ค่อย|ได้)\s*)?(?:อร่อย|ดี|สะอาด|สด|คุ้ม(?:ค่า)?|ประทับใจ|เป็นมิตร)/gu;
const negatedThaiNegative = /ไม่\s*(?:(?:ค่อย|ได้)\s*)?(?:แพง|แย่|สกปรก)|ไม่ต้อง\s*รอ(?:นาน)?|รอ(?:อาหาร|คิว|โต๊ะ)?\s*ไม่\s*นาน/gu;
const positiveThaiPattern = /อร่อย|บริการ\s*ดี|รสชาติ\s*ดี|อาหาร\s*สด|วัตถุดิบ\s*สด|สะอาด|ประทับใจ|เป็นมิตร|คุ้มค่า|ดีมาก|ดีเยี่ยม|(?:^|\s)ดี(?=$|\s)/u;
const negativeThaiPattern = /รอ(?:อาหาร|คิว|โต๊ะ)?\s*นาน|คิว\s*ยาว|แพง|ช้า|สกปรก|แย่|จืด|เค็มเกินไป|เสียงดัง/u;

function inspectClause(text) {
    let positive = false;
    let negative = false;

    // แยกวลีปฏิเสธออกก่อน ให้คำอย่าง good หรือ อร่อย ในวลีเดิมไม่นับเป็นคำชมซ้ำ
    function markNegative() {
        negative = true;
        return " ";
    }

    function markPositive() {
        positive = true;
        return " ";
    }

    const remaining = text
        .replace(negatedThaiPositive, markNegative)
        .replace(negatedEnglishPositive, markNegative)
        .replace(negatedThaiNegative, markPositive)
        .replace(negatedEnglishNegative, markPositive);

    return {
        text,
        positive: positive || positiveThaiPattern.test(remaining) || positiveEnglishPattern.test(remaining),
        negative: negative || negativeThaiPattern.test(remaining) || negativeEnglishPattern.test(remaining)
    };
}

function getClauses(text) {
    const clauses = text.split(/[.!?,;:\n]+|\b(?:but|however|although|though|yet)\b|อย่างไรก็ตาม|แต่/u);

    return clauses.flatMap(clause => {
        const parts = clause.split(/\band\b|และ/u).map(part => part.trim()).filter(Boolean);
        const evidence = parts.map(inspectClause);

        // ถ้าคำชมเดียวขยายหลายหัวข้อ ให้เก็บข้อความรวม เช่น food and service were excellent
        if (evidence.length > 1 && evidence.some(part => !part.positive && !part.negative)) {
            return [inspectClause(clause.trim())];
        }

        return evidence;
    });
}

function sentimentFromEvidence(clauses) {
    const positive = clauses.some(clause => clause.positive);
    const negative = clauses.some(clause => clause.negative);

    // ทั้งความเห็นแบบผสมและข้อความที่ไม่พบคำบ่งชี้แสดงเป็น Neutral
    if (positive === negative) {
        return "Neutral";
    }
    return positive ? "Positive" : "Negative";
}

function analyzeSentiment(comment, rating) {
    const text = (comment ?? "").normalize("NFC").toLowerCase().replace(/[’‘]/gu, "'").trim();
    if (!text) {
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            throw new RangeError("A rating from 1 to 5 is required for a review without text.");
        }

        let sentiment = "Neutral";
        if (rating <= 2) {
            sentiment = "Negative";
        } else if (rating >= 4) {
            sentiment = "Positive";
        }
        return { sentiment, source: "Rating", clauses: [] };
    }

    const clauses = getClauses(text);
    return { sentiment: sentimentFromEvidence(clauses), source: "Text", clauses };
}

module.exports = { analyzeSentiment, sentimentFromEvidence };
