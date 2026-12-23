import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link, useParams } from "react-router";
import probe from "../probe.json";
export default function Page() {
    const { collection, id } = useParams();
    const page = probe.pages.find(({ path }) => path === `/${collection}/${id}`);
    if (!page)
        throw new Error("Unknown probe page");
    return (_jsxs("main", { children: [_jsx("title", { children: page.title }), _jsx("meta", { property: "og:title", content: page.title }), _jsx("h1", { children: page.title }), _jsx(Link, { to: "/", children: "SSG probe" })] }));
}
