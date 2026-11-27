function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function getQueryString(query, key) {
    const value = query[key];
    if (value === undefined) {
        return "";
    }
    if (typeof value !== "string") {
        throw httpError(400, `${key} must be provided once.`);
    }
    return value.trim();
}

function getPositiveInteger(value, name, max = 4294967295) {
    const number = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1 || number > max) {
        throw httpError(400, `${name} must be a whole number from 1 to ${max}.`);
    }
    return number;
}

function getPage(query) {
    const value = getQueryString(query, "page");
    return value ? getPositiveInteger(value, "page") : 1;
}

module.exports = { httpError, getQueryString, getPositiveInteger, getPage };
