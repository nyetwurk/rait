import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../background.js", import.meta.url), "utf8");

const defaultNodes = {
    folder: {
        id: "folder",
        type: "folder",
        children: [{ id: "nested", type: "folder", children: [] }]
    },
    empty: { id: "empty", type: "folder" },
    bookmark: { id: "bookmark", type: "bookmark", url: "https://example.org/" },
    separator: { id: "separator", type: "separator" }
};

function treeFromNodes(nodes) {
    return [{
        id: "root",
        type: "folder",
        children: Object.values(nodes).map(node => ({
            ...node,
            children: node.type === "folder" ? (node.children ?? []) : undefined
        }))
    }];
}

export function loadExtension(opts = {}) {
    const menu = {};
    const events = {};
    const updated = [];
    const created = [];
    const removed = [];
    const queries = [];
    const windowUpdates = [];
    let nextTabId = 100;
    const nodes = opts.nodes ?? defaultNodes;
    const children = opts.children ?? { folder: [], empty: [] };
    const openTabs = opts.tabs ?? [{ id: 1 }, { id: 2 }];
    let releaseTree;
    const treeGate = opts.deferTree ? new Promise(resolve => { releaseTree = resolve; }) : Promise.resolve();
    const browser = {
        contextMenus: {
            create: props => Object.assign(menu, props),
            update: async (_id, props) => { Object.assign(menu, props); },
            refresh: async () => { menu.refreshed = true; },
            onShown: { addListener: fn => { events.show = fn; } },
            onHidden: { addListener: fn => { events.hide = fn; } },
            onClicked: { addListener: fn => { events.click = fn; } }
        },
        bookmarks: {
            get: async id => {
                if (!nodes[id]) throw new Error("Bookmark not found");
                return [nodes[id]];
            },
            getChildren: async id => children[id] ?? [],
            getTree: () => treeGate.then(() => opts.tree ?? treeFromNodes(nodes)),
            onCreated: { addListener: fn => { events.created = fn; } },
            onRemoved: { addListener: fn => { events.removed = fn; } }
        },
        storage: {
            local: {
                get: async () => opts.storage ?? { options: ["keepPinnedTabs", "closeOtherTabs"] }
            }
        },
        windows: {
            getAll: async () => opts.windows ?? [{ id: 1, focused: true, type: "normal" }],
            update: async (id, props) => { windowUpdates.push({ id, ...props }); }
        },
        runtime: {
            getURL: path => `moz-extension://test/${path}`,
            onMessage: { addListener: fn => { events.message = fn; } }
        },
        tabs: {
            query: async query => {
                queries.push(query);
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
            remove: async ids => { removed.push(...(Array.isArray(ids) ? ids : [ids])); }
        }
    };
    runInNewContext(source, { browser, console });
    return {
        menu, events, bookmarks: browser.bookmarks, updated, created, removed, queries, windowUpdates, children, nodes,
        ready: (async () => {
            await treeGate;
            for (let i = 0; i < 20 && typeof events.show !== "function"; i++) {
                await Promise.resolve();
            }
        })(),
        releaseTree: () => releaseTree()
    };
}
