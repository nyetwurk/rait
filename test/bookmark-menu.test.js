import assert from "node:assert/strict";
import test from "node:test";
import { loadExtension } from "./load-extension.js";

async function loaded(opts) {
    const ext = loadExtension(opts);
    await ext.ready;
    return ext;
}

test("the bookmark context menu item is created hidden", async () => {
    const { menu } = await loaded();
    assert.equal(menu.id, "replace-all-in-tabs");
    assert.equal(menu.contexts.length, 1);
    assert.equal(menu.contexts[0], "bookmark");
    assert.equal(menu.visible, false);
});

test("a folder menu shows Replace All in Tabs", async () => {
    const { menu, events } = await loaded();
    for (const bookmarkId of ["folder", "nested"]) {
        menu.refreshed = undefined;
        events.show({ bookmarkId });
        assert.equal(menu.visible, true);
        assert.equal(menu.refreshed, true);
        events.hide();
        assert.equal(menu.visible, false);
    }
});

test("a bookmark or separator menu leaves Replace All in Tabs hidden", async () => {
    const { menu, events } = await loaded();
    for (const bookmarkId of ["bookmark", "separator", undefined]) {
        menu.refreshed = undefined;
        events.show({ bookmarkId });
        assert.equal(menu.visible, false);
        assert.equal(menu.refreshed, undefined);
        events.hide();
        assert.equal(menu.visible, false);
    }
});

test("a missing bookmark leaves Replace All in Tabs hidden", async () => {
    const { menu, events } = await loaded();
    events.show({ bookmarkId: "deleted" });
    assert.equal(menu.visible, false);
    assert.equal(menu.refreshed, undefined);
});

test("the menu item is created after the folder cache is ready", async () => {
    const ext = loadExtension({ deferTree: true });
    assert.equal(ext.menu.id, undefined);
    assert.equal(ext.events.show, undefined);
    ext.releaseTree();
    await ext.ready;
    assert.equal(ext.menu.visible, false);
    ext.events.show({ bookmarkId: "folder" });
    assert.equal(ext.menu.visible, true);
});

test("a newly created folder is shown on the next menu", async () => {
    const { menu, events, nodes } = await loaded();
    nodes.fresh = { id: "fresh", type: "folder" };
    events.created("fresh", nodes.fresh);
    events.show({ bookmarkId: "fresh" });
    assert.equal(menu.visible, true);
    assert.equal(menu.refreshed, true);
});

test("a removed folder is not shown on the next menu", async () => {
    const { menu, events, nodes } = await loaded();
    events.removed("folder", { node: nodes.folder });
    events.show({ bookmarkId: "folder" });
    assert.equal(menu.visible, false);
    assert.equal(menu.refreshed, undefined);
});

test("clicking a bookmark or separator does not replace tabs", async () => {
    const { menu, events, updated, created, removed, children } = await loaded();
    children.folder = [{ url: "https://example.org/" }];
    for (const bookmarkId of ["bookmark", "separator"]) {
        await events.click({ menuItemId: menu.id, bookmarkId });
    }
    assert.deepEqual(updated, []);
    assert.deepEqual(created, []);
    assert.deepEqual(removed, []);
});

test("clicking a folder still runs replace-all", async () => {
    const { menu, events, updated, removed, children } = await loaded();
    children.folder = [{ url: "https://example.org/" }];
    await events.click({ menuItemId: menu.id, bookmarkId: "folder" });
    assert.equal(updated[0].url, "https://example.org/");
    assert.deepEqual(removed, [2]);
});

test("closeOtherTabs only runs when there is something to open", async () => {
    const { menu, events, children, removed } = await loaded();
    await events.click({ menuItemId: menu.id, bookmarkId: "empty" });
    assert.deepEqual(removed, []);
    children.folder = [{ url: "https://example.org/" }];
    await events.click({ menuItemId: menu.id, bookmarkId: "folder" });
    assert.deepEqual(removed, [2]);
});
