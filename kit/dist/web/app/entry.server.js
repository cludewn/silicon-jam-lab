import { jsx as _jsx } from "react/jsx-runtime";
import { renderToReadableStream } from "react-dom/server";
import { ServerRouter } from "react-router";
// Only static generation runs this entry. Wait for the full document.
export default async function render(request, status, headers, context) {
    const body = await renderToReadableStream(_jsx(ServerRouter, { context: context, url: request.url }));
    await body.allReady;
    headers.set("Content-Type", "text/html; charset=utf-8");
    return new Response(body, { status, headers });
}
