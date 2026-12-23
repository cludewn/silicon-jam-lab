import probe from "./probe.json";
export default {
    ssr: false,
    basename: probe.base,
    prerender: ["/", ...probe.pages.map(({ path }) => path)],
};
