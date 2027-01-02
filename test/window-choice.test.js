import assert from "node:assert/strict";
import test from "node:test";
import { loadExtension } from "./load-extension.js";

const folderClick = { menuItemId: "replace-all-in-tabs", bookmarkId: "folder" };
const twoWindows = [
    { id: 1, focused: true, type: "normal" },
    { id: 2, focused: false, type: "normal" }
];

test("with one window the menu click replaces tabs directly", async () => {
    const { events, updated, created } = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        tabs: [{ id: 1 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(updated, [{ id: 1, url: "https://a.example/" }]);
    assert.deepEqual(created, []);
});

test("with several windows the menu click asks instead of touching the focused window", async () => {
    const { events, updated, created, removed } = loadExtension({
        storage: { options: ["keepPinnedTabs", "closeOtherTabs"] },
        windows: twoWindows,
        tabs: [{ id: 1 }, { id: 2 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.click(folderClick);
    assert.deepEqual(updated, []);
    assert.deepEqual(removed, []);
    assert.equal(created.length, 1);
    assert.match(created[0].url, /choose-window\.html\?bookmarkId=folder$/);
});

test("choosing a window replaces that window's tabs and opens new tabs there", async () => {
    const { events, updated, created, removed, queries, windowUpdates } = loadExtension({
        storage: { options: ["keepPinnedTabs"] },
        windows: twoWindows,
        tabs: [{ id: 1 }, { id: 2 }],
        children: {
            folder: [
                { url: "https://a.example/" },
                { url: "https://b.example/" },
                { url: "https://c.example/" }
            ]
        }
    });
    await events.message(
        { type: "replace-all-in-tabs:choose-window", bookmarkId: "folder", windowId: 2 },
        { tab: { id: 99, windowId: 1 } }
    );
    assert.equal(queries.length, 1);
    assert.equal(queries[0].windowId, 2);
    assert.equal(queries[0].currentWindow, undefined);
    assert.deepEqual(windowUpdates, [{ id: 2, focused: true }]);
    assert.deepEqual(updated.map(entry => entry.id), [1, 2]);
    assert.equal(created.length, 1);
    assert.equal(created[0].url, "https://c.example/");
    assert.equal(created[0].windowId, 2);
    // The chooser tab is closed afterwards, and nothing else is removed.
    assert.deepEqual(removed, [99]);
});

test("the chooser tab is not itself replaced when its own window is chosen", async () => {
    const { events, updated, removed } = loadExtension({
        storage: { options: ["keepPinnedTabs", "closeOtherTabs"] },
        windows: twoWindows,
        tabs: [{ id: 99 }, { id: 1 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.message(
        { type: "replace-all-in-tabs:choose-window", bookmarkId: "folder", windowId: 1 },
        { tab: { id: 99, windowId: 1 } }
    );
    assert.deepEqual(updated, [{ id: 1, url: "https://a.example/" }]);
    assert.deepEqual(removed, [99]);
});

test("malformed choose-window messages are ignored", async () => {
    const { events, updated, created } = loadExtension({
        windows: twoWindows,
        tabs: [{ id: 1 }],
        children: { folder: [{ url: "https://a.example/" }] }
    });
    await events.message({ type: "replace-all-in-tabs:choose-window", bookmarkId: "folder" }, {});
    await events.message(
        { type: "replace-all-in-tabs:choose-window", bookmarkId: "bookmark", windowId: 2 },
        { tab: { id: 99, windowId: 1 } }
    );
    await events.message({ type: "something-else", bookmarkId: "folder", windowId: 2 }, {});
    assert.deepEqual(updated, []);
    assert.deepEqual(created, []);
});
