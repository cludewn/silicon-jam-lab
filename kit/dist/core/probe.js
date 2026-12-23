// M1 fixture only. Tuple rows avoid object keys and user-supplied file names.
const reservedName = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
export function parseProbe(input) {
    if (!Array.isArray(input) || input.length < 1 || input.length > 10) {
        throw new Error("Expected 1 to 10 probe rows");
    }
    const paths = new Set();
    return input.map((row) => {
        if (!Array.isArray(row) || row.length !== 3) {
            throw new Error("Expected [collection, id, title]");
        }
        const fields = row;
        const [collection, id, title] = fields;
        if ((collection !== "jams" && collection !== "agents") ||
            typeof id !== "string" ||
            !/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) ||
            reservedName.test(id) ||
            typeof title !== "string" ||
            // HTML parsing changes NUL and CR (including CRLF) before hydration.
            !title.isWellFormed() ||
            title.includes("\0") ||
            title.includes("\r") ||
            !title.trim() ||
            title.length > 120) {
            throw new Error("Invalid probe row");
        }
        const path = `/${collection}/${id}`;
        if (paths.has(path))
            throw new Error("Duplicate probe path");
        paths.add(path);
        return { path, title };
    });
}
export function probeBase(value) {
    if (!value ||
        !/^\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\/$/.test(value) ||
        reservedName.test(value.slice(1, -1)) ||
        value.toLowerCase() === "/assets/") {
        throw new Error("Expected a project base such as /demo/");
    }
    return value;
}
