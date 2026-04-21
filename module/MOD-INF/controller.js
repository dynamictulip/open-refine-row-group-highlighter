var html = "text/html";
var encoding = "UTF-8";
var ClientSideResourceManager = Packages.com.google.refine.ClientSideResourceManager;

function init() {
  ClientSideResourceManager.addPaths(
    "project/scripts",
    module,
    [
      "scripts/row-group-highlighter.js"
    ]
  );
}
