const apiBase = (import.meta.env.VITE_API_URL || "http://localhost:3000/api").replace(/\/+$/, "");

export function createApiUrl(path, query = {}) {
    const url = new URL(apiBase + path, window.location.origin);

    for (const [key, value] of Object.entries(query)) {
        if (value !== "" && value !== null && value !== undefined) {
            url.searchParams.set(key, value);
        }
    }

    return url;
}

// ใช้ fetch จุดเดียวสำหรับการส่ง JSON การยกเลิกคำขอ และการอ่านข้อผิดพลาด
export async function fetchApi(path, { query, method = "GET", body, signal, credentials = "same-origin" } = {}) {
    const url = createApiUrl(path, query);
    const options = { method, signal, credentials, cache: "no-store" };
    if (body !== undefined) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(url, options);
    } catch (error) {
        if (signal?.aborted) {
            throw error;
        }
        throw new Error("Unable to reach the API. Check that the backend is running.");
    }

    const result = await response.json().catch(error => {
        if (signal?.aborted) {
            throw error;
        }
        return null;
    });

    if (!response.ok) {
        const error = new Error(result?.error || `Request failed (${response.status}).`);
        error.status = response.status;
        throw error;
    }
    if (result === null) {
        throw new Error("The API returned an invalid response.");
    }
    return result;
}
