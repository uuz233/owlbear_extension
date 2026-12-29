chrome.action.onClicked.addListener((tab) =>
  chrome.tabs.create({
    url: chrome.runtime.getURL("desk.html") + "?tab=" + tab.id,
  }),
);
