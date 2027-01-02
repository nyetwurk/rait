const bookmarkId = new URLSearchParams(location.search).get("bookmarkId");
const windowsElement = document.getElementById("windows");
const statusElement = document.getElementById("status");

function describeWindow(win, index) {
    const tabs = win.tabs ?? [];
    const active = tabs.find(tab => tab.active);
    const summary = document.createElement("span");
    summary.className = "summary";
    summary.textContent =
        `Window ${index + 1} — ${tabs.length} tab${tabs.length === 1 ? "" : "s"}` +
        (win.focused ? " (currently focused)" : "") +
        (active?.title ? `: ${active.title}` : "");

    const titles = document.createElement("span");
    titles.className = "tabs";
    // Tab titles are page-controlled text; keep them as text, never markup.
    titles.textContent = tabs.slice(0, 5).map(tab => tab.title || tab.url || "").join("\n");

    const button = document.createElement("button");
    button.type = "button";
    button.className = "window-choice";
    button.append(summary, titles);
    button.addEventListener("click", async () => {
        for (const choice of windowsElement.querySelectorAll("button")) {
            choice.disabled = true;
        }
        statusElement.textContent = "Replacing tabs…";
        await browser.runtime.sendMessage({
            type: "replace-all-in-tabs:choose-window",
            bookmarkId,
            windowId: win.id
        });
    });
    return button;
}

async function init() {
    if (!bookmarkId) {
        statusElement.textContent = "No bookmark folder was given.";
        return;
    }
    const [node] = await browser.bookmarks.get(bookmarkId).catch(() => []);
    if (node?.title) {
        document.getElementById("heading").textContent =
            `Replace tabs with “${node.title}” in which window?`;
    }
    const windows = await browser.windows.getAll({ populate: true, windowTypes: ["normal"] });
    windows.forEach((win, index) => windowsElement.append(describeWindow(win, index)));
}

document.getElementById("cancel").addEventListener("click", async () => {
    const tab = await browser.tabs.getCurrent().catch(() => null);
    if (tab?.id != null) await browser.tabs.remove(tab.id);
});

init().catch(e => {
    statusElement.textContent = `Could not list windows: ${e.message}`;
});
