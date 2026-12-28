import assert from "node:assert/strict";
import test from "node:test";
import { loadExtension } from "./load-extension.js";

const folderClick = { menuItemId: "replace-all-in-tabs", bookmarkId: "folder" };

function urls(entries) {
    return entries.map(entry => entry.url);
}

test("default options reuse unpinned tabs and leave pinned tabs unused", async () => {
    const { events, updated, created } = loadExtension({
        storage: {},
        tabs: [{ id: 1, pinned: true }, { id: 2 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(updated, [{ id: 2, url: "https://a.example/" }]);
    assert.deepEqual(created, []);
});

test("extra bookmarks open in new tabs", async () => {
    const { events, updated, created } = loadExtension({
        storage: {},
        tabs: [{ id: 1 }],
        children: { folder: [{ url: "https://a.example/" }, { url: "https://b.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(updated, [{ id: 1, url: "https://a.example/" }]);
    assert.deepEqual(urls(created), ["https://b.example/"]);
});

test("activateFirstTab activates the first opened tab", async () => {
    const { events, updated } = loadExtension({
        storage: { options: ["keepPinnedTabs", "activateFirstTab"] },
        tabs: [{ id: 1 }],
        children: { folder: [{ url: "https://a.example/" }, { url: "https://b.example/" }] }
    });
    await events.click(folderClick);
    assert.equal(updated[0].active, true);
});

test("nested folders stay closed unless recurse is on", async () => {
    const nested = {
        folder: [{ id: "sub", type: "folder" }, { url: "https://a.example/" }],
        sub: [{ url: "https://b.example/" }]
    };
    const closed = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        tabs: [{ id: 1 }, { id: 2 }],
        children: nested
    });
    await closed.events.click(folderClick);
    assert.deepEqual(urls(closed.updated), ["https://a.example/"]);

    const opened = loadExtension({
        storage: { options: ["keepPinnedTabs", "recurse"] },
        tabs: [{ id: 1 }, { id: 2 }],
        children: nested
    });
    await opened.events.click(folderClick);
    assert.deepEqual(urls(opened.updated).sort(), ["https://a.example/", "https://b.example/"]);
});

test("closeOtherTabs with keepPinnedTabs closes leftover unpinned tabs", async () => {
    const { events, removed } = loadExtension({
        storage: { options: ["keepPinnedTabs", "closeOtherTabs"] },
        tabs: [{ id: 1, pinned: true }, { id: 2 }, { id: 3 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(removed, [3]);
});

test("closeOtherTabs without keepPinnedTabs closes leftover tabs", async () => {
    const { events, removed } = loadExtension({
        storage: { options: ["closeOtherTabs"] },
        tabs: [{ id: 1 }, { id: 2 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(removed, [2]);
});

test("closeOtherTabs keeps a safety tab when every unpinned tab would close", async () => {
    const { events, removed } = loadExtension({
        storage: { options: ["closeOtherTabs"] },
        tabs: [{ id: 1 }, { id: 2 }],
        failUpdate: [1, 2],
        children: { folder: [{ url: "https://a.example/" }, { url: "https://b.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(removed, [2]);
});

test("empty folders and recurse-off subfolders do not change tabs", async () => {
    const empty = loadExtension({
        children: { folder: [] },
        tabs: [{ id: 1 }, { id: 2 }]
    });
    await empty.events.click(folderClick);
    assert.deepEqual(empty.updated, []);
    assert.deepEqual(empty.removed, []);

    const nested = loadExtension({
        storage: { options: ["keepPinnedTabs", "closeOtherTabs"] },
        children: {
            folder: [{ id: "sub", type: "folder" }],
            sub: [{ url: "https://a.example/" }]
        }
    });
    await nested.events.click(folderClick);
    assert.deepEqual(nested.updated, []);
    assert.deepEqual(nested.removed, []);
});

test("a failed tab update opens the error page", async () => {
    const { events, updated } = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        tabs: [{ id: 1 }],
        failUpdate: [1],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.equal(updated.length, 1);
    assert.equal(updated[0].id, 1);
    assert.equal(updated[0].url, "/error.html#url=https%3A%2F%2Fa.example%2F&isNew=false");
});

test("saved empty options reuse pinned tabs", async () => {
    const { events, updated } = loadExtension({
        storage: { options: [] },
        tabs: [{ id: 1, pinned: true }, { id: 2 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(updated, [{ id: 1, url: "https://a.example/" }]);
});

test("tabs are replaced in the window the menu was used in", async () => {
    const { events, created, queries } = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        tabs: [],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick, { windowId: 7 });
    // The query object comes from another VM context, so compare field by field.
    assert.equal(queries.length, 1);
    assert.equal(queries[0].windowId, 7);
    assert.equal(created[0].windowId, 7);
});

test("the focused window is used when the menu carries no tab", async () => {
    const { events, created, queries } = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        tabs: [],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.equal(queries.length, 1);
    assert.equal(queries[0].currentWindow, true);
    assert.equal(created[0].windowId, undefined);
});
