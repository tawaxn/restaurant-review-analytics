const express = require("express");
const { pool, demoRestaurantName } = require("../config/db");
const { getPositiveInteger, httpError } = require("../utils/validation");

const router = express.Router();
const demoBranchScope = `
    restaurant_id = (SELECT id FROM restaurants WHERE name = ?)
    AND google_location_id IS NULL
`;
const branchFields = "id, branch_name AS name, address";

function getBranchValues(body, requireName) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw httpError(400, "Send a JSON object with name or address.");
    }
    const keys = Object.keys(body);
    if (!keys.length || keys.some(key => key !== "name" && key !== "address")) {
        throw httpError(400, "Only name and address are accepted.");
    }

    const branch = {};
    if (requireName || Object.hasOwn(body, "name")) {
        if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 100) {
            throw httpError(400, "name must contain 1 to 100 characters.");
        }
        branch.name = body.name.trim();
    }
    if (Object.hasOwn(body, "address")) {
        if (body.address !== null && (typeof body.address !== "string" || body.address.trim().length > 255)) {
            throw httpError(400, "address must be null or text up to 255 characters.");
        }
        branch.address = body.address?.trim() || null;
    }
    return branch;
}

async function findBranch(id) {
    const [rows] = await pool.execute(
        `SELECT ${branchFields} FROM branches WHERE id = ? AND ${demoBranchScope}`,
        [id, demoRestaurantName]
    );
    return rows[0];
}

router.get("/", async (req, res) => {
    const [rows] = await pool.execute(`
        SELECT ${branchFields} FROM branches
        WHERE ${demoBranchScope} ORDER BY branch_name, id
    `, [demoRestaurantName]);
    res.json({ data: rows });
});

router.post("/", async (req, res) => {
    const { name, address = null } = getBranchValues(req.body, true);
    const [result] = await pool.execute(`
        INSERT INTO branches (restaurant_id, branch_name, address)
        SELECT id, ?, ? FROM restaurants WHERE name = ?
    `, [name, address, demoRestaurantName]);

    if (result.affectedRows === 0) {
        throw httpError(503, "Restaurant data is missing. Import database/seed.sql first.");
    }
    const branch = await findBranch(result.insertId);
    res.status(201).json({ data: branch });
});

router.patch("/:id", async (req, res) => {
    const id = getPositiveInteger(req.params.id, "id");
    const branch = getBranchValues(req.body, false);
    const assignments = [];
    const values = [];

    // เลือกชื่อคอลัมน์จากโค้ดและส่งค่าจากผู้ใช้ผ่านพารามิเตอร์
    if (branch.name !== undefined) {
        assignments.push("branch_name = ?");
        values.push(branch.name);
    }
    if (branch.address !== undefined) {
        assignments.push("address = ?");
        values.push(branch.address);
    }

    await pool.execute(`
        UPDATE branches SET ${assignments.join(", ")}
        WHERE id = ? AND ${demoBranchScope}
    `, [...values, id, demoRestaurantName]);
    const updated = await findBranch(id);
    if (!updated) {
        throw httpError(404, "Branch not found.");
    }
    res.json({ data: updated });
});

module.exports = router;
