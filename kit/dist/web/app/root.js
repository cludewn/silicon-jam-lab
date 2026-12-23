import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { Link, Links, Outlet, Scripts, useLocation } from "react-router";
import probe from "../probe.json";
import stylesheet from "./style.css?url";
export default function Root() {
    const [clicks, setClicks] = useState(0);
    const home = useLocation().pathname === "/";
    return (_jsxs("html", { lang: "en", children: [_jsxs("head", { children: [_jsx("meta", { charSet: "utf-8" }), _jsx("link", { rel: "stylesheet", href: stylesheet }), _jsx(Links, {})] }), _jsxs("body", { children: [home ? (_jsxs("main", { children: [_jsx("title", { children: "SSG probe" }), _jsx("meta", { property: "og:title", content: "SSG probe" }), _jsx("h1", { children: "SSG probe" }), _jsx("ul", { children: probe.pages.map(({ path, title }) => (_jsx("li", { children: _jsx(Link, { to: path + "/", children: title }) }, path))) })] })) : (_jsx(Outlet, {})), _jsxs("button", { type: "button", onClick: () => setClicks(clicks + 1), children: ["Clicks: ", clicks] }), _jsx(Scripts, {})] })] }));
}
