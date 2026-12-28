import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../background.js", import.meta.url), "utf8");

const defaultNodes = {
    folder: { id: "folder", type: "folder" },
    empty: { id: "empty", type: "folder" },
    bookmark: { id: "bookmark", type: "bookmark", url: "https://example.org/" },
    separator: { id: "separator", type: "separator" }
};

export function loadExtension(opts = {}) {
    const menu = {};
    const events = {};
    const updated = [];
    const created = [];
    const removed = [];
    const queries = [];
    let nextTabId = 100;
    const nodes = opts.nodes ?? defaultNodes;
    const children = opts.children ?? { folder: [], empty: [] };
    const openTabs = opts.tabs ?? [{ id: 1 }, { id: 2 }];
    const browser = {
        contextMenus: {
            create: props => Object.assign(menu, props),
            onClicked: { addListener: fn => { events.click = fn; } }
        },
        bookmarks: {
            get: async id => {
                if (!nodes[id]) throw new Error("Bookmark not found");
                return [nodes[id]];
            },
            getChildren: async id => children[id] ?? []
        },
        storage: {
            local: {
                get: async () => opts.storage ?? { options: ["keepPinnedTabs", "closeOtherTabs"] }
            }
        },
        tabs: {
            query: async info => {
                queries.push(info);
                return openTabs.map(tab => ({ ...tab }));
            },
            update: async (id, prop) => {
                if (opts.failUpdate?.includes(id) && !String(prop.url).startsWith("/error.html")) {
                    throw new Error("update failed");
                }
                updated.push({ id, ...prop });
                return { id, ...prop };
            },
            create: async prop => {
                const tab = { id: nextTabId++, ...prop };
                created.push(tab);
                return tab;
            },
            remove: async ids => { removed.push(...ids); }
        }
    };
    runInNewContext(source, { browser, console });
    return { menu, events, bookmarks: browser.bookmarks, updated, created, removed, queries, children };
}
