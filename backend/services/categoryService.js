const { sentimentFromEvidence } = require("./sentimentService");

const categoryRules = [
    ["Food Quality", /คุณภาพอาหาร|วัตถุดิบ|อาหาร\s*(?:ไม่\s*)?สด|อาหารเสีย|\b(?:food|food quality|ingredients?|fresh|freshness|stale|portion size|undercooked|overcooked)\b/u],
    ["Taste", /รสชาติ|อร่อย|กลมกล่อม|จืด|เค็ม|\b(?:taste[ds]?|delicious|tasty|bland|salty|flavou?r(?:s|ful)?)\b/u],
    ["Service", /บริการ|พนักงาน|เป็นมิตร|\b(?:service|staff|server|waiter|waitress|friendly|helpful)\b/u],
    ["Price", /ราคา|ค่าอาหาร|คุ้มค่า|แพง|\b(?:prices?|expensive|overpriced|affordable|good value|cheap)\b/u],
    ["Cleanliness", /สะอาด|สกปรก|สุขอนามัย|ห้องน้ำ|\b(?:clean|cleanliness|dirty|hygiene|restroom|bathroom)\b/u],
    ["Atmosphere", /บรรยากาศ|ที่นั่ง|เสียงดัง|เงียบสงบ|ตกแต่ง|\b(?:atmosphere|ambience|ambiance|seating|comfortable|cozy|cosy|noisy|quiet|music)\b/u],
    ["Waiting Time", /รอ(?:อาหาร|คิว|โต๊ะ|\s*นาน|\s*ไม่นาน)|ไม่ต้องรอ|คิวยาว|\b(?:wait|waited|waiting|queue|long time|took too long)\b/u]
];

function analyzeCategories(analysis) {
    const categories = [];

    // ใช้ความรู้สึกจากเฉพาะข้อความที่พูดถึงหมวดนั้น แล้วรวมความเห็นของหมวดเดียวกัน
    for (const [category, pattern] of categoryRules) {
        const clauses = analysis.clauses.filter(clause => pattern.test(clause.text));
        if (clauses.length) {
            categories.push({ category, sentiment: sentimentFromEvidence(clauses) });
        }
    }

    return categories.length ? categories : [{ category: "Other", sentiment: analysis.sentiment }];
}

async function saveReviewCategories(connection, reviewId, categories, categoryIds, previousCategories = []) {
    const previousByCategory = new Map(previousCategories.map(row => [row.categoryId, row]));
    let changed = false;

    for (const { category, sentiment } of categories) {
        const categoryId = categoryIds.get(category);
        if (categoryId === undefined) {
            throw new Error(`Required category is missing: ${category}`);
        }

        const previous = previousByCategory.get(categoryId);
        if (!previous) {
            await connection.execute(
                "INSERT INTO review_categories (review_id, category_id, sentiment) VALUES (?, ?, ?)",
                [reviewId, categoryId, sentiment]
            );
            changed = true;
        } else if (previous.sentiment !== sentiment) {
            await connection.execute(
                "UPDATE review_categories SET sentiment = ? WHERE id = ?",
                [sentiment, previous.id]
            );
            changed = true;
        }
        previousByCategory.delete(categoryId);
    }

    // ลบเฉพาะการจัดหมวดเดิมที่กฎไม่พบแล้ว
    for (const { id } of previousByCategory.values()) {
        await connection.execute("DELETE FROM review_categories WHERE id = ?", [id]);
        changed = true;
    }
    return changed;
}

const categoryNames = [...categoryRules.map(([name]) => name), "Other"];

module.exports = { analyzeCategories, saveReviewCategories, categoryNames };
